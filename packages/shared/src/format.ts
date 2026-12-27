/* The only place dates are turned into words. Everything is stored in UTC and shown in the business's time zone. */

export const TIME_ZONE = "Africa/Lagos";
const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, ...o });
const dayKey = part({ year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const longDay = part({ day: "numeric", month: "short", year: "numeric" });

export const showTime = (iso: string) => clock.format(new Date(iso)).replace(/\s/g, " ");

export const showDateTime = (iso: string) => `${longDay.format(new Date(iso))}, ${showTime(iso)} WAT`;

/** "5 PM", or "5:30 PM" when there are minutes to say. */
const shortTime = (iso: string) => showTime(iso).replace(":00", "");
const weekday = part({ weekday: "long" });
const shortDay = part({ weekday: "short", day: "numeric", month: "short" });

/** The way people say it: "Tomorrow, 5 PM", "Tuesday, 5 PM", "Tue 5 Jan, 5 PM". Records that must be exact use showDateTime. */
export function showWhen(iso: string, now: Date) {
  const day = dayKey.format(new Date(iso));
  const near: [number, string][] = [
    [0, "Today"],
    [1, "Tomorrow"],
    [-1, "Yesterday"],
  ];
  for (const [n, word] of near)
    if (dayKey.format(new Date(now.getTime() + n * 86_400_000)) === day) return `${word}, ${shortTime(iso)}`;
  const ahead = Date.parse(iso) - now.getTime();
  // Five days, so a weekday can never mean two different dates.
  if (ahead > 0 && ahead < 5 * 86_400_000) return `${weekday.format(new Date(iso))}, ${shortTime(iso)}`;
  const sameYear = day.slice(-4) === dayKey.format(now).slice(-4);
  return `${(sameYear ? shortDay : longDay).format(new Date(iso)).replace(",", "")}, ${shortTime(iso)}`;
}

export function showTimeLeft(iso: string, now: Date) {
  const minutes = Math.floor((Date.parse(iso) - now.getTime()) / 60_000);
  if (minutes <= 0) return "Time to reply has ended";
  if (minutes < 60) return `${minutes} min left to reply`;
  const hours = Math.floor(minutes / 60);
  return `${hours} ${hours === 1 ? "hour" : "hours"} left to reply`;
}

export const showPosts = (n: number) => (n === 1 ? "1 post" : `${n} posts`);

/** Days of the week as 0 (Sunday) to 6: "Mon to Fri", "Every day", or "Mon, Wed and Fri". */
export function showDays(days: readonly number[]) {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const at = days.map((d) => (d + 6) % 7).sort((a, b) => a - b);
  if (at.length === 7) return "Every day";
  const [first = 0] = at;
  const last = at.at(-1) ?? first;
  if (at.length > 2 && last - first === at.length - 1) return `${names[first]} to ${names[last]}`;
  const words = at.map((d) => names[d]);
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");
}

/** 09:00 becomes 9 AM, and 09:30 becomes 9:30 AM. */
export function showClock(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}
