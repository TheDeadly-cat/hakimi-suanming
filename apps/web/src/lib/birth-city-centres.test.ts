import { describe, expect, it } from "vitest";
import { birthCities } from "./birth-city-catalog";
import { findBirthCityCentre } from "./birth-city-centres";
import rawCentres from "./birth-city-centres.json";

describe("市区位置", () => {
  it("所列每座城市都有一组有效的原源坐标", () => {
    const points: Record<string, number[]> = rawCentres;
    const ids = Object.values(birthCities).flat().map(row => row[0]!);
    expect(Object.keys(points).sort()).toEqual(ids.sort());
    for (const pair of Object.values(points)) {
      expect(pair).toHaveLength(2);
      expect(Math.abs(pair[0]!)).toBeLessThanOrEqual(90);
      expect(Math.abs(pair[1]!)).toBeLessThanOrEqual(180);
    }
  });
  it("只接受名字与历史时区唯一指向现有城市的匹配", () => {
    const beijing = { latitude: 39.9075, longitude: 116.39723 };
    expect(findBirthCityCentre("北京", "Asia/Shanghai")).toEqual(beijing);
    expect(findBirthCityCentre("Beijing", "Asia/Shanghai")).toEqual(beijing);
    expect(findBirthCityCentre("北京", "Asia/Urumqi")).toBeNull();
    expect(findBirthCityCentre("Suzhou", "Asia/Shanghai")).toBeNull();
    expect(findBirthCityCentre("北京东城区某医院", "Asia/Shanghai")).toBeNull();
    expect(findBirthCityCentre("", "Asia/Shanghai")).toBeNull();
  });
});
