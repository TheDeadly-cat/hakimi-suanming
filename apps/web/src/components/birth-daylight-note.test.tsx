import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { normalizeBirthTime } from "@hakimi/time-core";
import { exampleBirthInput } from "../lib/example-birth-input";
import { NewChartPage } from "../pages/new-chart-page";
import { mainlandDaylightNote } from "./birth-daylight-note";

const shanghai = "Asia/Shanghai";
function clock(date: string, time: string, zone = shanghai) {
  const preview = normalizeBirthTime({ ...exampleBirthInput, date, time, timeZone: zone }, "reject");
  return mainlandDaylightNote(zone, date, preview);
}

describe("出生地夏令时", () => {
  it("用当年当地的实际偏移判断，含首次实施前和结束后的同季日期", () => {
    expect(clock("1986-05-03", "12:00")).toBeNull();
    expect(clock("1986-05-04", "01:59")).toBeNull();
    expect(clock("1986-05-04", "02:00")).toContain("被跳过");
    expect(clock("1986-05-04", "03:00")).toContain("不用自己减一小时");
    expect(clock("1991-09-15", "01:30")).toContain("出现了两次");
    expect(clock("1991-09-15", "02:00")).toBeNull();
    expect(clock("1992-07-01", "12:00")).toBeNull();
    expect(clock("1988-07-01", "12:00", "Asia/Urumqi")).toBeNull();
    expect(clock("1988-07-01", "12:00", "Asia/Tokyo")).toBeNull();
  });

  it("仅知日期时提示换钟日的不确定性，农历按换算后的公历日判断", () => {
    expect(mainlandDaylightNote(shanghai, "1986-05-04", null, true)).toContain("一部分时间用夏令时");
    expect(mainlandDaylightNote(shanghai, "1986-05-05", null, true)).toContain("以后补出生时间");
    expect(mainlandDaylightNote(shanghai, "1986-01-03", null, true)).toBeNull();
    const lunar = normalizeBirthTime({ ...exampleBirthInput, calendarType: "lunar", date: "1986-06-01" }, "reject");
    expect(mainlandDaylightNote(shanghai, lunar.calendarResolution.resolvedGregorianDate, lunar)).toContain("实行夏令时");
  });

  it("在普通出生资料表就地提示，换日期后及时收起", () => {
    const view = render(<NewChartPage presentation="simple" />);
    fireEvent.change(screen.getByLabelText(/出生日期/), { target: { value: "1988-07-08" } });
    fireEvent.change(screen.getByLabelText(/出生时间/), { target: { value: "08:26" } });
    expect(screen.getByText(/当时实行夏令时/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/出生日期/), { target: { value: "1988-12-08" } });
    expect(screen.queryByText(/当时实行夏令时/)).toBeNull();
    view.unmount();
  });
});
