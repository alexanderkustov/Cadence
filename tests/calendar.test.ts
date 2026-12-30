import test from "node:test";
import assert from "node:assert/strict";
import {
  monthLength,
  shift,
  moved,
  segments,
  duration,
} from "../src/calendar.ts";
const trip = {
  id: "1",
  title: "Trip",
  start: "2027-12-30",
  end: "2028-01-03",
  category: "travel",
  color: null,
  notes: "",
};
test("Gregorian leap rules and inclusive lengths", () => {
  assert.equal(monthLength(2000, 1), 29);
  assert.equal(monthLength(2100, 1), 28);
  assert.equal(duration("2028-01-01", "2028-12-31"), 366);
  assert.equal(shift("2028-02-28", 2), "2028-03-01");
});
test("moving across daylight saving preserves civil duration", () => {
  const e = moved(trip, "2027-12-31", "2028-03-12");
  assert.equal(e.start, "2028-03-11");
  assert.equal(duration(e.start, e.end), 5);
  assert.equal(trip.start, "2027-12-30");
});
test("cross-year bands clip and overlapping bands use separate lanes", () => {
  const other = { ...trip, id: "2", start: "2028-01-03", end: "2028-01-04" };
  const dec = segments([trip, other], 2027, 11),
    jan = segments([trip, other], 2028, 0);
  assert.deepEqual(
    dec.map((x) => [x.first, x.last]),
    [[30, 31]],
  );
  assert.deepEqual(
    jan.map((x) => [x.first, x.last, x.lane]),
    [
      [1, 3, 0],
      [3, 4, 1],
    ],
  );
});
