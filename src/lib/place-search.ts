export interface FoundPlace {
  name: string;
  detail: string;
  lat: number;
  lng: number;
}

interface PhotonFeature {
  properties: { name?: string; city?: string; state?: string; country?: string };
  geometry: { coordinates: [number, number] };
}

const MAX_RESULTS = 5;
const TIMEOUT_MILLISECONDS = 8000;

// Photon is a free OpenStreetMap search by Komoot that allows searching as people type.
// It asks for fair use and promises no uptime: https://photon.komoot.io
export const searchPlaces = async (query: string, signal: AbortSignal): Promise<FoundPlace[]> => {
  // Ask for more than we show, because one place often comes back several times.
  const params = new URLSearchParams({ q: query, limit: "10", lang: "en" });
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error("Place search timed out")), TIMEOUT_MILLISECONDS);
  });
  const response = await Promise.race([fetch(`https://photon.komoot.io/api/?${params}`, { signal }), timeout]);
  if (!response.ok) throw new Error(`Place search returned ${response.status}`);
  const { features }: { features: PhotonFeature[] } = await response.json();

  const found = new Map<string, FoundPlace>();
  for (const { properties, geometry } of features) {
    const { name, city, state, country } = properties;
    if (!name) continue;
    const detail = [...new Set([city, state, country])].filter((part) => part && part !== name).join(", ");
    const [lng, lat] = geometry.coordinates;
    const key = `${name}|${detail}`;
    if (!found.has(key)) found.set(key, { name, detail, lat, lng });
  }
  return [...found.values()].slice(0, MAX_RESULTS);
};
