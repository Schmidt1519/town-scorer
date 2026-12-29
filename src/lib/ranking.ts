import type { CandidateTown } from './schemas.ts'
import { factorValues, scoreTown, type Score, type Weights } from './scoring.ts'

export interface Filters {
  /** Hide towns where fiber already reaches this percent of homes or more. */
  maxFiberPercent: number
  /** Hide towns farther than this from reported coverage. */
  maxMiles: number
}

export const DEFAULT_FILTERS: Filters = { maxFiberPercent: 50, maxMiles: 15 }

export interface FilterReason {
  kind: 'mayAlreadyServe' | 'fiber' | 'fiberUnknown' | 'distance' | 'distanceUnknown'
  text: string
}

export interface RankedTown {
  town: CandidateTown
  /** null when there is no score to rank by. */
  rank: number | null
  score: Score
}

export interface FilteredTown {
  town: CandidateTown
  score: Score
  reasons: FilterReason[]
}

/** Every reason a town is left out of the ranking. An empty list means it passes. */
export function filterReasons(town: CandidateTown, filters: Filters): FilterReason[] {
  const reasons: FilterReason[] = []

  if (town.mayAlreadyServe) {
    reasons.push({ kind: 'mayAlreadyServe', text: 'IdeaTek may already serve this town' })
  }

  // An unknown value hides the town: we can't show that it passes, and treating it as zero
  // would claim the town has no fiber.
  if (town.fiberShare === null) {
    reasons.push({ kind: 'fiberUnknown', text: 'Share of homes with fiber is unknown' })
  } else {
    // Compare the whole percent shown on screen, so the filter never contradicts the number.
    const percent = Math.round(town.fiberShare * 100)
    if (percent >= filters.maxFiberPercent) {
      reasons.push({
        kind: 'fiber',
        text: `Already has fiber: reported at ${percent}% of homes (limit: under ${filters.maxFiberPercent}%)`,
      })
    }
  }

  if (town.milesToCoverage === null) {
    reasons.push({ kind: 'distanceUnknown', text: 'Distance to reported coverage is unknown' })
  } else if (town.milesToCoverage > filters.maxMiles) {
    reasons.push({
      kind: 'distance',
      text: `Too far: ${town.milesToCoverage} miles from reported coverage (limit: ${filters.maxMiles})`,
    })
  }

  return reasons
}

/** Highest score first, unknown scores last, ties by name. */
function byScore(a: { town: CandidateTown; score: Score }, b: { town: CandidateTown; score: Score }) {
  const difference = (b.score.total ?? -1) - (a.score.total ?? -1)
  return difference || a.town.name.localeCompare(b.town.name)
}

/**
 * Filters first, then ranks what is left. Existing fiber is a gate, not a weighted factor:
 * otherwise a large town that already has fiber could still come out on top.
 * The list and the map both use this one result, so they can't disagree.
 */
export function rankTowns(
  towns: readonly CandidateTown[],
  weights: Weights,
  filters: Filters,
): { ranked: RankedTown[]; filteredOut: FilteredTown[] } {
  const scored = towns
    .map((town) => ({
      town,
      score: scoreTown(factorValues(town), weights),
      reasons: filterReasons(town, filters),
    }))
    .sort(byScore)

  return {
    ranked: scored
      .filter(({ reasons }) => reasons.length === 0)
      .map(({ town, score }, index) => ({ town, score, rank: score.total === null ? null : index + 1 })),
    filteredOut: scored.filter(({ reasons }) => reasons.length > 0),
  }
}
