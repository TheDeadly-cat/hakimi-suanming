import type { BirthInput } from "@hakimi/contracts";

export const exampleBirthInput = {
  schemaVersion: "1.0.0",
  calendarType: "gregorian",
  lunarLeapMonth: false,
  date: "1995-08-18",
  time: "08:26",
  timePrecision: "exact_minute",
  sex: "male",
  timeZone: "Asia/Shanghai",
  location: { label: "北京（演示值）", latitude: 39.9042, longitude: 116.4074, precision: "coordinates" },
  sourceNote: "用于验证本地工程计算、显式保存与精确重开闭环的固定演示值，不代表真实人物或专家结论。"
} as const satisfies BirthInput;
