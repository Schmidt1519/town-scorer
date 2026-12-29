import { z } from 'zod'

/** Shapes of the files `npm run data` writes. The script and the app both check against these. */

const share = z.number().min(0).max(1)
const count = z.number().int().nonnegative()
const miles = z.number().nonnegative()

export const servedTownSchema = z.object({
  geoid: z.string().length(7),
  name: z.string().min(1),
  lat: z.number(),
  lon: z.number(),
})

/** On the provider's list, but too small to be an incorporated place, so it has no Census data. */
export const servedPlaceSchema = z.object({
  name: z.string().min(1),
  lat: z.number(),
  lon: z.number(),
})

/** Raw facts only. Cost and score are worked out in the app. null always means "unknown". */
export const candidateTownSchema = servedTownSchema.extend({
  population: count.nullable(),
  homes: count,
  medianIncome: z.number().positive().nullable(),
  households: count.nullable(),
  /** Households subscribing to cable, fiber or DSL. A subscription, not availability. */
  wiredHouseholds: count.nullable(),
  /** FCC's own count of homes and businesses. Shown beside `homes`, never scored. */
  fccUnits: count.nullable(),
  /** Share of homes where any provider reports fiber at 100/20 Mbps or better. */
  fiberShare: share.nullable(),
  /** Same measure for cable. Shown, never scored. */
  cableShare: share.nullable(),
  /** To the nearest hexagon with enough reported IdeaTek locations (`minLocations`). */
  milesToCoverage: miles.nullable(),
  milesToServedTown: miles,
  nearestServedTown: z.string(),
  /** Any reported IdeaTek hexagon, however sparse, within a mile of the town center. */
  mayAlreadyServe: z.boolean(),
})

export const townsFileSchema = z.object({
  censusRelease: z.string(),
  fccAsOf: z.string(),
  minHomes: count,
  minLocations: count,
  served: z.array(servedTownSchema),
  /** Shown on the map only. Distances are measured to `served`. */
  servedUnincorporated: z.array(servedPlaceSchema),
  candidates: z.array(candidateTownSchema),
})

export const coverageFileSchema = z.object({
  type: z.literal('Feature'),
  properties: z.object({
    source: z.string(),
    asOf: z.string(),
    brand: z.string(),
    hexagons: count,
    locations: count,
  }),
  geometry: z.object({
    type: z.literal('MultiPolygon'),
    // GeoJSON order: polygons > rings > points, each point [longitude, latitude]
    coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()])))),
  }),
})

export type ServedTown = z.infer<typeof servedTownSchema>
export type ServedPlace = z.infer<typeof servedPlaceSchema>
export type CandidateTown = z.infer<typeof candidateTownSchema>
export type TownsFile = z.infer<typeof townsFileSchema>
export type CoverageFile = z.infer<typeof coverageFileSchema>
