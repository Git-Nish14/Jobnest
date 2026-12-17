import unittest
from unittest.mock import Mock

from pr_check_results import passed_checks


class PassedChecksTests(unittest.TestCase):
    def setUp(self):
        self.test_sha = "a" * 40
        self.early = "2026-12-17T12:00:00Z"
        self.merge_time = "2026-12-17T12:05:00Z"
        self.late = "2026-12-17T12:10:00Z"
        self.responses = {
            "pulls": [{"number": 401, "head": {"sha": "head"},
                       "merge_commit_sha": "after", "merged_at": self.merge_time}],
            f"git/commits/{self.test_sha}": self.commit("before", "head"),
            "git/commits/after": self.commit("before", "head"),
        }
        self.workflow_run = {
            "id": 42, "run_number": 1, "head_sha": "head", "created_at": self.early,
            "display_title": f"PR #401 test merge {self.test_sha}",
        }
        self.api = Mock(side_effect=lambda path, **query: self.responses[path])

    @staticmethod
    def commit(*parents):
        return {"parents": [{"sha": parent} for parent in parents], "tree": {"sha": "tree"}}

    def job(self, job_id, name, conclusion="success", completed_at=None, attempt=1):
        return {
            "id": job_id, "name": name, "conclusion": conclusion,
            "completed_at": completed_at or self.early, "run_attempt": attempt,
        }

    def verify(self, *jobs, workflow="ci.yml"):
        self.responses.setdefault(f"actions/workflows/{workflow}/runs", {"workflow_runs": [self.workflow_run]})
        self.responses["actions/runs/42/jobs"] = {"total_count": len(jobs), "jobs": jobs}
        return passed_checks(self.api, workflow, "before", "after")

    def test_direct_push_does_not_reuse_pr_checks(self):
        self.responses["pulls"][0]["merge_commit_sha"] = "other"
        self.assertEqual(self.verify(), [])
        self.assertEqual(self.api.call_count, 1)

    def test_unmerged_pr_does_not_count(self):
        self.responses["pulls"][0]["merged_at"] = None
        self.assertEqual(self.verify(), [])

    def test_matching_merge_reuses_only_checks_that_passed_before_merge(self):
        self.assertEqual(self.verify(
            self.job(1, "TypeScript"),
            self.job(2, "ESLint", "failure"),
            self.job(3, "Next.js Build", completed_at=self.late),
            self.job(4, "Playwright E2E", "skipped"),
            self.job(5, "Coverage Gate", None),
        ), ["TypeScript"])

    def test_pending_rerun_supersedes_previous_success(self):
        self.assertEqual(self.verify(
            self.job(2, "ESLint", None, attempt=2),
            self.job(1, "ESLint"),
        ), [])

    def test_same_head_in_a_different_pr_does_not_count(self):
        self.workflow_run["display_title"] = f"PR #402 test merge {self.test_sha}"
        self.assertEqual(self.verify(self.job(1, "ESLint")), [])

    def test_different_tree_or_test_base_requires_full_ci(self):
        self.responses["git/commits/after"]["tree"]["sha"] = "other"
        self.assertEqual(self.verify(self.job(1, "ESLint")), [])
        self.responses["git/commits/after"] = self.commit("before", "head")
        self.responses[f"git/commits/{self.test_sha}"] = self.commit("previous", "head")
        self.assertEqual(self.verify(self.job(1, "ESLint")), [])

    def test_squash_can_reuse_scan_but_rewritten_history_requires_scan(self):
        scan = self.job(1, "TruffleHog")
        self.responses["git/commits/after"] = self.commit("before")
        self.assertEqual(self.verify(scan, workflow="secrets-scan.yml"), ["TruffleHog"])
        self.responses["git/commits/after"] = self.commit("rebased-parent")
        self.assertEqual(self.verify(scan, workflow="secrets-scan.yml"), [])
