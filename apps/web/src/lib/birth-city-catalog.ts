import rows from "./birth-cities.json";

export const birthCities: Record<string, string[][]> = rows;

export function findStoredBirthCity(label: string, timeZone: string) {
  const text = label.trim();
  if (!text || !timeZone) return undefined;
  let match: { region: string; cityId: string } | undefined;
  for (const [region, cities] of Object.entries(birthCities)) {
    for (const [id, name, local, zone] of cities) {
      if (!id || zone !== timeZone || (text !== name && text !== local)) continue;
      if (match) return undefined;
      match = { region, cityId: id };
    }
  }
  return match;
}
