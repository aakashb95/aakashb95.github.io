export type Ring = [number, number][];

export interface Shape {
  name: string;
  source: string;
  home: [number, number];
  areaKm2: number;
  rings: Ring[];
}

export interface Place {
  name: string;
  lat: number;
  lng: number;
  shape?: Shape;
}

const EARTH_RADIUS_METERS = 6371008.8;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

// Shapes are stored as metre offsets from their centre, so they can be rebuilt
// at any latitude without the map projection changing their real size.
export const ringsAt = (rings: Ring[], lat: number, lng: number): Ring[] => {
  const metersPerLngRadian = EARTH_RADIUS_METERS * Math.cos((lat * Math.PI) / 180);
  return rings.map((ring) =>
    ring.map(([east, north]) => [
      lat + toDegrees(north / EARTH_RADIUS_METERS),
      lng + toDegrees(east / metersPerLngRadian),
    ])
  );
};

const times = (ratio: number) => (ratio >= 10 ? String(Math.round(ratio)) : ratio.toFixed(1).replace(/\.0$/, ""));

export const comparisonSentence = (shape: Shape, place: Place) => {
  if (!place.shape) return `${shape.name} on top of ${place.name}.`;
  if (place.shape.name === shape.name) return `${shape.name}, where it really is.`;
  const ratio = shape.areaKm2 / place.shape.areaKm2;
  if (ratio >= 1.2) return `${shape.name} is about ${times(ratio)} times the size of ${place.shape.name}.`;
  if (ratio <= 1 / 1.2) return `${place.shape.name} is about ${times(1 / ratio)} times the size of ${shape.name}.`;
  return `${shape.name} and ${place.shape.name} are about the same size.`;
};
