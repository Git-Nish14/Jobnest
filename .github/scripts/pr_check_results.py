import json
import os
from pathlib import Path
import re
import subprocess
from urllib.parse import urlencode


def read_api(path, **query):
    endpoint = f"repos/{os.environ['GITHUB_REPOSITORY']}/{path}"
    if query:
        endpoint += "?" + urlencode(query)
    response = subprocess.run(
        ["gh", "api", endpoint], check=True, capture_output=True, encoding="utf-8", timeout=15
    )
    return json.loads(response.stdout)


def passed_checks(api, workflow, before, after):
    # The associated-PR endpoint can be empty just after a merge. Match the
    # exact SHA against recent closed PRs and require that GitHub merged it.
    recent = api(
        "pulls", state="closed", base="main", sort="updated", direction="desc", per_page=100
    )
    matches = [pr for pr in recent if pr["merge_commit_sha"] == after and pr["merged_at"]]
    if len(matches) != 1:
        return []

    pr = matches[0]
    head = pr["head"]["sha"]
    merged_at = pr["merged_at"]
    title = re.compile(rf"PR #{pr['number']} test merge ([0-9a-f]{{40}})")
    runs = api(
        f"actions/workflows/{workflow}/runs", event="pull_request", head_sha=head, per_page=100
    )["workflow_runs"]
    for run in sorted(runs, key=lambda run: run["run_number"], reverse=True):
        match = title.fullmatch(run["display_title"])
        if match and run["head_sha"] == head and run["created_at"] <= merged_at:
            break
    else:
        return []

    tested = api(f"git/commits/{match[1]}")
    merged = api(f"git/commits/{after}")
    if [parent["sha"] for parent in tested["parents"]] != [before, head]:
        return []
    if tested["tree"]["sha"] != merged["tree"]["sha"]:
        return []
    if workflow == "secrets-scan.yml":
        # A rebase can rewrite intermediate commits even when the final tree
        # matches. Reuse a history scan only for a merge or single squash commit.
        parents = [parent["sha"] for parent in merged["parents"]]
        if parents not in ([before, head], [before]):
            return []

    result = api(f"actions/runs/{run['id']}/jobs", filter="all", per_page=100)
    if result["total_count"] != len(result["jobs"]):
        return []
    # Partial workflow reruns report older and newer instances of a job.
    latest = {}
    for job in sorted(result["jobs"], key=lambda job: (job["run_attempt"], job["id"])):
        latest[job["name"]] = job
    return sorted(
        name for name, job in latest.items()
        if job["conclusion"] == "success" and job["completed_at"] and job["completed_at"] <= merged_at
    )


if __name__ == "__main__":
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
    try:
        passed = passed_checks(read_api, os.environ["CHECK_WORKFLOW"], event["before"], event["after"])
    except (subprocess.SubprocessError, KeyError, TypeError, ValueError):
        print("::warning::Could not verify PR results. Running the normal push checks.")
        passed = []
    with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
        print(f"passed={json.dumps(passed)}", file=output)
    print(f"Reusing {len(passed)} passed PR checks.")
