import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWeeklyDigestEmail } from "@/lib/email/nodemailer";
import { digestWindow } from "@/lib/email/digest-window";

// Hobby-compatible weekly jobs deliver Monday during the New York 10 AM hour.
// Each email summarizes the complete previous local Monday-Sunday week.
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://jobnest.nishpatel.dev";
  const now = new Date();
  // Reject the inactive DST/standard-time job before querying users.
  if (!digestWindow(now, "UTC")) return NextResponse.json({ success: true, sent: 0, skipped: 0, errors: [] });
  const oneWeekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const results = { sent: 0, skipped: 0, errors: [] as string[] };

  // Fetch all users who have weekly_digest enabled.
  // We page through auth.users (max 1000 per page).
  let page = 1;
  const perPage = 1000;

  while (true) {
    const { data: usersPage, error: usersError } = await admin.auth.admin.listUsers({
      page,
      perPage,
    });

    if (usersError) {
      results.errors.push(`listUsers page ${page}: ${usersError.message}`);
      break;
    }

    const users = usersPage?.users ?? [];
    if (users.length === 0) break;

    for (const user of users) {
      try {
        // Check opt-in preference
        const weeklyDigest = user.user_metadata?.notification_prefs?.weekly_digest;
        if (!weeklyDigest) { results.skipped++; continue; }
        if (!user.email) { results.skipped++; continue; }

        const userTz = typeof user.user_metadata?.timezone === "string" ? user.user_metadata.timezone : "UTC";
        const window = digestWindow(now, userTz);
        if (!window) { results.skipped++; continue; }
        const thisWeek = window.week;

        // Key the attempt by the completed reporting week. Failed or uncertain
        // sends retain the claim so another invocation cannot send a duplicate.
        const sentStamp: string | undefined = user.user_metadata?.digest_sent_week;
        if (sentStamp === thisWeek || sentStamp === `attempted:${thisWeek}`) {
          results.skipped++; continue;
        }

        const userId = user.id;
        // Fetch data in parallel
        const [
          { count: appsThisWeek, error: appsError },
          { count: totalActive, error: activeError },
          { count: interviewsLastWeek, error: interviewsError },
          { count: overdueReminders, error: remindersError },
          { data: recentApps, error: recentAppsError },
          { data: interviews, error: upcomingError },
        ] = await Promise.all([
          admin
            .from("job_applications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .gte("applied_date", window.startDate)
            .lt("applied_date", window.endDate),
          admin
            .from("job_applications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .in("status", ["Applied", "Phone Screen", "Interview", "Offer"]),
          admin
            .from("interviews")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .neq("status", "Cancelled")
            .gte("scheduled_at", window.startAt)
            .lt("scheduled_at", window.endAt),
          admin
            .from("reminders")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .eq("is_completed", false)
            .lt("remind_at", now.toISOString()),
          admin
            .from("job_applications")
            .select("company, position, status")
            .eq("user_id", userId)
            .gte("applied_date", window.startDate)
            .lt("applied_date", window.endDate)
            .order("applied_date", { ascending: false })
            .limit(5),
          admin
            .from("interviews")
            .select("company:job_applications(company), position:job_applications(position), scheduled_at")
            .eq("user_id", userId)
            .eq("status", "Scheduled")
            .gte("scheduled_at", now.toISOString())
            .lt("scheduled_at", oneWeekAhead.toISOString())
            .order("scheduled_at", { ascending: true })
            .limit(3),
        ]);

        if (appsError || activeError || interviewsError || remindersError || recentAppsError || upcomingError) throw new Error("Could not load digest statistics.");
        if ([appsThisWeek, totalActive, interviewsLastWeek, overdueReminders].some(count => typeof count !== "number")) {
          throw new Error("Digest count query did not return a numeric count.");
        }
        const stats = {
          applicationsLastWeek: appsThisWeek ?? 0,
          totalActive: totalActive ?? 0,
          interviewsLastWeek: interviewsLastWeek ?? 0,
          overdueReminders: overdueReminders ?? 0,
        };

        const claim = await admin.from("weekly_digest_deliveries").upsert({
          user_id: userId, local_week: thisWeek, timezone: userTz,
        }, { onConflict: "user_id,local_week", ignoreDuplicates: true }).select("user_id");
        if (claim.error) throw new Error("Could not claim weekly digest delivery.");
        if (!claim.data?.length) { results.skipped++; continue; }

        const result = await sendWeeklyDigestEmail({
          email: user.email,
          displayName: user.user_metadata?.display_name ?? user.user_metadata?.full_name ?? "",
          appUrl,
          stats,
          period: { startDate: window.startDate, endDate: window.endDate, timezone: window.timezone },
          recentApplications: (recentApps ?? []) as { company: string; position: string; status: string }[],
          upcomingInterviews: (interviews ?? []).map((i: unknown) => {
            const row = i as { company: { company: string }; position: { position: string }; scheduled_at: string };
            return {
              company: row.company?.company ?? "",
              position: row.position?.position ?? "",
              scheduledAt: row.scheduled_at,
            };
          }),
        });

        if (result.success) {
          results.sent++;
          console.log(`[cron/weekly-digest] sent to ${user.email}`);
        } else {
          results.errors.push(`${user.email}: ${result.error}`);
          console.warn(`[cron/weekly-digest] failed for ${user.email}: ${result.error}`);
        }
        const delivery = await admin.from("weekly_digest_deliveries")
          .update({ status: result.success ? "sent" : "failed" }).eq("user_id", userId).eq("local_week", thisWeek);
        if (delivery.error) throw new Error("Could not record digest delivery outcome.");
        // Stamp regardless of outcome so the cron doesn't re-attempt the same address
        // in a future edge-case double-fire. "attempted:YYYY-WNN" = SMTP failed.
        await admin.auth.admin.updateUserById(user.id, {
          user_metadata: {
            digest_sent_week: result.success ? thisWeek : `attempted:${thisWeek}`,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results.errors.push(`${user.email}: ${msg}`);
      }
    }

    if (users.length < perPage) break;
    page++;
  }

  console.log("[cron/weekly-digest] done", results);
  return NextResponse.json({ success: true, ...results });
}
