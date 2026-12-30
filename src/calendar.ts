import type { PlanEvent } from "./model.ts";
export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const DAY = 86400000;
export const iso = (year: number, m: number, d: number) =>
  String(year).padStart(4, "0") +
  "-" +
  String(m + 1).padStart(2, "0") +
  "-" +
  String(d).padStart(2, "0");
export function localToday() {
  const d = new Date();
  return iso(d.getFullYear(), d.getMonth(), d.getDate());
}
export const ordinal = (s: string) => Date.parse(s + "T00:00:00Z") / DAY;
export const shift = (s: string, n: number) =>
  new Date((ordinal(s) + n) * DAY).toISOString().slice(0, 10);
export const duration = (a: string, b: string) => ordinal(b) - ordinal(a) + 1;
export const weekday = (s: string) => new Date(s + "T00:00:00Z").getUTCDay();
export function monthLength(y: number, m: number) {
  return [
    31,
    y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][m];
}
export function moved(e: PlanEvent, origin: string, target: string) {
  const n = ordinal(target) - ordinal(origin);
  return { ...e, start: shift(e.start, n), end: shift(e.end, n) };
}
export function segments(events: PlanEvent[], y: number, m: number) {
  const a = iso(y, m, 1),
    b = iso(y, m, monthLength(y, m)),
    ends: number[] = [];
  return events
    .filter((e) => e.start <= b && e.end >= a)
    .sort(
      (x, y) =>
        x.start.localeCompare(y.start) ||
        y.end.localeCompare(x.end) ||
        x.id.localeCompare(y.id),
    )
    .map((e) => {
      const first = e.start < a ? 1 : Number(e.start.slice(-2)),
        last = e.end > b ? Number(b.slice(-2)) : Number(e.end.slice(-2));
      let lane = ends.findIndex((end) => end < first);
      if (lane < 0) lane = ends.length;
      ends[lane] = last;
      return { e, first, last, lane };
    });
}
const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
export const pretty = (s: string) => dateLabel.format(ordinal(s) * DAY);
