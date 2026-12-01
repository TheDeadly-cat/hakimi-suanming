import { preflightCivilMinute } from "@hakimi/time-core";
import type { NormalizedTimeCalibration } from "@hakimi/contracts";

const beijingClockZones = new Set(["Asia/Shanghai", "Asia/Chongqing", "Asia/Chungking", "Asia/Harbin", "PRC"]);
const activeText = "出生地当时实行夏令时，比平时快一小时。照出生证明或家里当时看到的钟表填，系统会按当天的时区换算，不用自己减一小时。";

export function mainlandDaylightNote(zone: string, date?: string, preview?: NormalizedTimeCalibration | null, dateOnly = false) {
  // The PRC summer-time programme used Beijing standard time (UTC+8).
  // tzdb's resolved offsets decide the day and minute, including both changes
  // of the clocks. Xinjiang local time has a separate history.
  // Source: PRC rules at https://data.iana.org/time-zones/tzdb/asia
  if (!beijingClockZones.has(zone) || !date || date < "1986-01-01" || date > "1991-12-31") return null;
  if (preview && preview.timeZone === zone && preview.calendarResolution.resolvedGregorianDate === date) {
    const resolution = preview.timeZoneResolution;
    if (resolution.kind === "gap") return "出生地这天开始用夏令时，钟从两点直接拨到了三点。你填的钟点在当地被跳过了，请核对原始记录。";
    if (resolution.kind === "overlap") return "出生地这天结束夏令时，凌晨一点到两点之间的钟点出现了两次。请按原始记录确认是拨钟前还是拨钟后。";
    return resolution.selectedCandidate?.utcOffsetMinutes === 540 ? activeText : null;
  }
  if (!dateOnly) return null;
  const offsetAt = (time: string) => preflightCivilMinute({ timeZone: zone, localDateTime: date + "T" + time }).candidates[0]?.utcOffsetMinutes;
  const start = offsetAt("00:00"), end = offsetAt("23:59");
  if (start !== end) return "出生地这天调过钟。当天一部分时间用夏令时，只有知道出生钟点，才能确认用哪一个。";
  return start === 540 ? "出生地这天实行夏令时。以后补出生时间时，照当时的钟表填，不用自己减一小时。" : null;
}

export function BirthDaylightNote({ zone, date, preview, dateOnly, locationConfirmed }: {
  zone: string; date?: string; preview?: NormalizedTimeCalibration | null; dateOnly: boolean; locationConfirmed: boolean;
}) {
  const note = mainlandDaylightNote(zone, date, preview, dateOnly);
  if (!note) return null;
  return <p className="birth-daylight-note" role="status">{locationConfirmed ? note :
    "当前按北京时间填写。" + note.replace(/^出生地/, "使用北京时间的地区")}</p>;
}
