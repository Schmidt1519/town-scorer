import type { CandidateTown } from './schemas.ts'
import { FACTOR_KEYS, type Weights } from './scoring.ts'

/** Helpers for showing a score's working, so the numbers on screen add up when checked by hand. */

/**
 * Rounds parts so they add to the rounded total. Rounding each on its own can show weights that
 * add to 99%. This rounds everything down, then gives the spare units to the parts that lost most.
 */
export function roundToSum(parts: readonly number[], decimals: number): number[] {
  const unit = 10 ** decimals
  const scaled = parts.map((part) => part * unit)
  const rounded = scaled.map(Math.floor)
  const target = Math.round(scaled.reduce((sum, part) => sum + part, 0))
  const spare = target - rounded.reduce((sum, part) => sum + part, 0)

  const byAmountLost = scaled
    .map((part, index) => ({ index, lost: part - rounded[index] }))
    .toSorted((a, b) => b.lost - a.lost)
  for (const { index } of byAmountLost.slice(0, spare)) rounded[index] += 1

  return rounded.map((part) => part / unit)
}

/** Slider positions as whole percentages that add to 100, or null when every slider is at zero. */
export function weightPercents(weights: Weights): Weights | null {
  const total = FACTOR_KEYS.reduce((sum, key) => sum + weights[key], 0)
  if (total <= 0) return null
  const [homes, cost, unwired, income] = roundToSum(
    FACTOR_KEYS.map((key) => (weights[key] / total) * 100),
    0,
  )
  return { homes, cost, unwired, income }
}

/**
 * Distance counts only areas (hexagons) with this many reported locations. Over half of IdeaTek's
 * have fewer, and a few scattered addresses are weak evidence of a network to extend.
 */
export const MIN_LOCATIONS = 5

const GENERAL_CAVEATS = [
  'Coverage is what the provider reported to the FCC as of June 30, 2026. Newer builds won’t appear.',
  'Real cost depends on actual fiber routes, which aren’t public.',
  'Census figures for small towns have wide margins of error.',
]

// Rossville is in the same county, but every home there already has fiber available.
const SHAWNEE_COUNTY_TOWNS = new Set(['2065600', '2003250']) // Silver Lake, Auburn
const SHAWNEE_GRANT =
  'This town is in Shawnee County, where a state grant to IdeaTek already funds 336 locations. The announcement doesn’t name towns, so some of those locations may be here.'

export const caveatsFor = (town: Pick<CandidateTown, 'geoid'>): string[] =>
  SHAWNEE_COUNTY_TOWNS.has(town.geoid) ? [SHAWNEE_GRANT, ...GENERAL_CAVEATS] : GENERAL_CAVEATS
