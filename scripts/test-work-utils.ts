import assert from "node:assert/strict";
import * as u from "../src/lib/work-utils";
// day keys / tz
assert.equal(u.dayKeyOf(Date.UTC(2026,11,12,19,0), "Asia/Kolkata"), "2026-12-13"); // 00:30 IST next day
assert.equal(u.dayKeyOf(Date.UTC(2026,11,12,18,29), "Asia/Kolkata"), "2026-12-12");
assert.equal(u.addDays("2026-12-31", 1), "2027-01-01");
assert.equal(u.addDays("2026-03-01", -1), "2026-02-28");
assert.equal(u.dayStartMs("2026-12-12","Asia/Kolkata"), Date.UTC(2026,11,11,18,30));
assert.equal(u.dayStartMs("2026-07-01","America/New_York"), Date.UTC(2026,6,1,4,0)); // EDT
assert.equal(u.dayStartMs("2026-12-12","America/New_York"), Date.UTC(2026,11,12,5,0)); // EST
assert.equal(u.dayStartMs("2026-03-08","America/New_York"), Date.UTC(2026,2,8,5,0)); // DST-change day
// tracking
const T0 = Date.UTC(2026,11,12,4,0);
const segs = [
  { startedAt: new Date(T0), endedAt: new Date(T0 + 20*60e3), taskId: "a" },
  { startedAt: new Date(T0 + 60*60e3), endedAt: null, taskId: "a" }, // after 40 min pause, still running
];
const now = T0 + 80*60e3; // running for 20 more min
assert.equal(u.trackedSec(segs, T0, now, now), 40*60);
assert.equal(u.unloggedSec(segs, T0, now), 2400);
assert.equal(u.isCheckInDue(1799), false);
assert.equal(u.isCheckInDue(1800), true);       // paused 40 min does not count: 40 tracked >= 30 -> due
assert.equal(u.isCheckInDue(u.unloggedSec(segs, T0, T0 + 69*60e3)), false); // 20+9 = 29 min -> not due
assert.equal(u.isCheckInDue(u.unloggedSec(segs, T0, T0 + 70*60e3)), true);  // 20+10 = 30 min -> due
assert.equal(u.estimateVerdict(60, 90*60), "OVER");
assert.equal(u.estimateVerdict(60, 60*60), "ON");
assert.equal(u.estimateVerdict(60, 30*60), "UNDER");
assert.equal(u.estimateVerdict(null, 30*60), "NONE");
assert.equal(u.fmtDuration(3900), "1h 05m");
assert.equal(u.fmtClock(3725), "01:02:05");
assert.equal(u.taskActualSec(segs, "a", now), 2400);
console.log("all ok");
