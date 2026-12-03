import { findStoredBirthCity } from "./birth-city-catalog";
import rawCentres from "./birth-city-centres.json";

// GeoNames cities15000 (CC BY 4.0). See birth-cities-source.txt. These are
// city reference points for a temporary estimate, never birth coordinates.
const centres: Record<string, readonly number[]> = rawCentres;

export function findBirthCityCentre(label: string, timeZone: string): { latitude: number; longitude: number } | null {
  const city = findStoredBirthCity(label, timeZone);
  if (!city) return null;
  const pair = centres[city.cityId];
  const latitude = pair?.[0], longitude = pair?.[1];
  return latitude === undefined || longitude === undefined ? null : { latitude, longitude };
}
