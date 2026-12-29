import type { CandidateTown } from './schemas.ts'

/**
 * Cost and score. The ranges, weights and cost rates are one person's judgment, not industry
 * standards, and the cost is a rough estimate. The app has to say both wherever they appear.
 */

/** IdeaTek's public Hugoton figures: $3M for nearly 1,900 homes and businesses. */
const IN_TOWN_COST_PER_HOME = 3_000_000 / 1_900
/** National median for underground fiber, Fiber Broadband Association, January 2026. */
const LINE_COST_PER_FOOT = 18
const FEET_PER_MILE = 5_280

/**
 * Each factor runs in a straight line from 0 points to 100. The ends are fixed, not based on
 * the other towns, so a town's score never moves because a filter changed.
 * Cost runs backward (cheaper is better), which the same formula handles.
 */
export const FACTORS = {
  homes: { label: 'Homes', zeroAt: 300, fullAt: 1_500 },
  cost: { label: 'Estimated cost per home', zeroAt: 6_000, fullAt: 2_000 },
  unwired: { label: 'Homes without a wired internet subscription', zeroAt: 0.1, fullAt: 0.5 },
  income: { label: 'Median household income', zeroAt: 40_000, fullAt: 90_000 },
} as const

export type FactorKey = keyof typeof FACTORS
export const FACTOR_KEYS: readonly FactorKey[] = ['homes', 'cost', 'unwired', 'income']

/** One raw value per factor. null means unknown. */
export type FactorValues = Record<FactorKey, number | null>
/** Slider positions. They need not add to 100: scoreTown uses their proportions. */
export type Weights = Record<FactorKey, number>

export const DEFAULT_WEIGHTS: Weights = { homes: 35, cost: 35, unwired: 20, income: 10 }

export interface FactorScore {
  key: FactorKey
  value: number | null
  /** 0 to 100, or null when the value is unknown. */
  points: number | null
  /** The share of the total this factor carried, 0 to 1. Zero when it was left out. */
  weight: number
  /** points x weight. These add up to the total. */
  contribution: number | null
}

export interface Score {
  /** 0 to 100, or null when no weighted factor is known. */
  total: number | null
  factors: FactorScore[]
}

/** Per home: wiring the town, and a share of the straight line needed to reach it. */
export function costParts(
  milesToCoverage: number | null,
  homes: number,
): { inTown: number; reachingTown: number } | null {
  if (milesToCoverage === null || homes <= 0) return null
  return {
    inTown: IN_TOWN_COST_PER_HOME,
    reachingTown: (milesToCoverage * FEET_PER_MILE * LINE_COST_PER_FOOT) / homes,
  }
}

export function costPerHome(milesToCoverage: number | null, homes: number): number | null {
  const parts = costParts(milesToCoverage, homes)
  return parts && parts.inTown + parts.reachingTown
}

export function unwiredShare(households: number | null, wired: number | null): number | null {
  if (households === null || wired === null || households <= 0) return null
  return 1 - wired / households
}

export function factorPoints(key: FactorKey, value: number): number {
  const { zeroAt, fullAt } = FACTORS[key]
  const points = ((value - zeroAt) / (fullAt - zeroAt)) * 100
  return Math.min(100, Math.max(0, points))
}

type ScoredFacts = Pick<
  CandidateTown,
  'homes' | 'milesToCoverage' | 'households' | 'wiredHouseholds' | 'medianIncome'
>

export function factorValues(town: ScoredFacts): FactorValues {
  return {
    homes: town.homes,
    cost: costPerHome(town.milesToCoverage, town.homes),
    unwired: unwiredShare(town.households, town.wiredHouseholds),
    income: town.medianIncome,
  }
}

/** Returns the whole calculation, not just the total, so the screen can explain every score. */
export function scoreTown(values: FactorValues, weights: Weights = DEFAULT_WEIGHTS): Score {
  // Dividing by the weight of the *known* factors does two jobs: it normalizes the sliders to
  // 100%, and it spreads an unknown factor's weight over the rest instead of scoring it zero.
  const knownWeight = FACTOR_KEYS.reduce(
    (sum, key) => (values[key] === null ? sum : sum + weights[key]),
    0,
  )

  const factors = FACTOR_KEYS.map((key): FactorScore => {
    const value = values[key]
    if (value === null) return { key, value, points: null, weight: 0, contribution: null }
    const points = factorPoints(key, value)
    const weight = knownWeight > 0 ? weights[key] / knownWeight : 0
    return { key, value, points, weight, contribution: points * weight }
  })

  const total =
    knownWeight > 0 ? factors.reduce((sum, factor) => sum + (factor.contribution ?? 0), 0) : null
  return { total, factors }
}
