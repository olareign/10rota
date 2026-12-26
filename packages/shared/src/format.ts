/* The only place dates are turned into words. Everything is stored in UTC and shown in the business's time zone. */

export const TIME_ZONE = "Africa/Lagos";
const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, ...o });
const dayKey = part({ year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const longDay = part({ day: "numeric", month: "short", year: "numeric" });

export const showTime = (iso: string) => clock.format(new Date(iso)).replace(/\s/g, " ");

export const showDateTime = (iso: string) => `${longDay.format(new Date(iso))}, ${showTime(iso)} WAT`;

/** "Today, 5:00 PM" when that is clearer, otherwise the full date. */
export function showWhen(iso: string, now: Date) {
  const day = dayKey.format(new Date(iso));
  const near: [number, string][] = [
    [0, "Today"],
    [1, "Tomorrow"],
    [-1, "Yesterday"],
  ];
  for (const [n, word] of near)
    if (dayKey.format(new Date(now.getTime() + n * 86_400_000)) === day) return `${word}, ${showTime(iso)}`;
  return showDateTime(iso);
}

export function showTimeLeft(iso: string, now: Date) {
  const minutes = Math.floor((Date.parse(iso) - now.getTime()) / 60_000);
  if (minutes <= 0) return "Time to reply has ended";
  if (minutes < 60) return `${minutes} min left to reply`;
  return `${Math.floor(minutes / 60)} h left to reply`;
}

export const showPosts = (n: number) => (n === 1 ? "1 post" : `${n} posts`);

/** 09:00 becomes 9:00 AM. */
export function showClock(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
