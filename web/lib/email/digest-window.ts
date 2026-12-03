export const DIGEST_DELIVERY_TIMEZONE = "America/New_York";

function partsAt(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    weekday: "long", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  return (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? "";
}

function midnightUtc(date: string, timezone: string) {
  const wallTime = Date.parse(`${date}T00:00:00Z`);
  let instant = wallTime;
  const formatter = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, timeZoneName: "longOffset" });
  for (let attempt = 0; attempt < 3; attempt++) {
    const offset = formatter.formatToParts(new Date(instant)).find(part => part.type === "timeZoneName")!.value;
    const match = offset.match(/^GMT([+-])(\d{2}):(\d{2})$/);
    const minutes = match ? (Number(match[2]) * 60 + Number(match[3])) * (match[1] === "+" ? 1 : -1) : 0;
    const next = wallTime - minutes * 60000;
    if (next === instant) break;
    instant = next;
  }
  return new Date(instant).toISOString();
}

export function digestWindow(now: Date, timezone: string) {
  try {
    // Two once-weekly Hobby jobs cover both UTC offsets. Only the job in the
    // New York 10 AM hour sends; the other returns without claiming delivery.
    const delivery = partsAt(now, DIGEST_DELIVERY_TIMEZONE);
    if (delivery("weekday") !== "Monday" || delivery("hour") !== "10") return null;
    const local = partsAt(now, timezone);
    const today = new Date(Date.UTC(Number(local("year")), Number(local("month")) - 1, Number(local("day"))));
    const end = new Date(today);
    end.setUTCDate(end.getUTCDate() - ((end.getUTCDay() + 6) % 7));
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 7);
    const thursday = new Date(start);
    thursday.setUTCDate(thursday.getUTCDate() + 3);
    const week = Math.ceil(((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
    const startDate = start.toISOString().slice(0, 10);
    const endDate = end.toISOString().slice(0, 10);
    return {
      week: `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`,
      startDate, endDate, timezone,
      startAt: midnightUtc(startDate, timezone), endAt: midnightUtc(endDate, timezone),
    };
  } catch { return null; }
}
