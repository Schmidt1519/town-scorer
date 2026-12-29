export interface LatLon {
  lat: number
  lon: number
}

const EARTH_RADIUS_MILES = 3958.8
const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/**
 * Straight-line miles over the Earth's surface (haversine formula).
 * Plain Pythagoras on degrees would be wrong: at Kansas latitudes a degree of
 * longitude covers only about 80% of the ground a degree of latitude does.
 */
export function milesBetween(a: LatLon, b: LatLon): number {
  const halfLat = toRadians(b.lat - a.lat) / 2
  const halfLon = toRadians(b.lon - a.lon) / 2
  const h =
    Math.sin(halfLat) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(halfLon) ** 2
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h))
}

/** Closest of `points` to `from`, or null when there are none (unknown is never zero). */
export function nearest<T extends LatLon>(
  from: LatLon,
  points: readonly T[],
): { point: T; miles: number } | null {
  let best: { point: T; miles: number } | null = null
  for (const point of points) {
    const miles = milesBetween(from, point)
    if (best === null || miles < best.miles) best = { point, miles }
  }
  return best
}
