/**
 * Score colors: one orange, darker for higher scores. Checked for color blindness and for
 * contrast with the number printed on top. The rank number means color is never the only signal.
 */
export const SCORE_BANDS = [
  { from: 0, label: '0 to 24', fill: '#f0a07c', text: '#1f1300' },
  { from: 25, label: '25 to 49', fill: '#dd6a35', text: '#1f1300' },
  { from: 50, label: '50 to 74', fill: '#b34a1a', text: '#ffffff' },
  { from: 75, label: '75 to 100', fill: '#7c2f0c', text: '#ffffff' },
] as const

export type ScoreBand = (typeof SCORE_BANDS)[number]

export function scoreBand(score: number): ScoreBand {
  const shown = Math.round(score)
  return SCORE_BANDS.findLast((band) => shown >= band.from) ?? SCORE_BANDS[0]
}

/** Radius in pixels: 12 at a score of 0, 20 at 100. */
export const markerRadius = (score: number | null) => 12 + (score ?? 0) * 0.08

/**
 * Loosening the filters can rank over a hundred towns, and their names would cover the map.
 * Past the top ten, a town shows only its number until it is hovered or selected.
 */
export const showsName = (rank: number | null, selected: boolean) =>
  selected || (rank !== null && rank <= 10)

interface Circle {
  x: number
  y: number
  r: number
}

const MAX_NUDGE = 10

/**
 * Nudges overlapping circles apart, each by half the overlap, along the line between them.
 * Perry and Lecompton are about 2 miles apart, so without this one hides the other's number.
 * The nudge is in screen pixels and disappears as you zoom in and the towns separate.
 * It is capped, because in a crowd the pushes add up and could move a town into another state.
 * Past the cap markers overlap, which is honest: they really are that close at that zoom.
 */
export function spreadOverlaps(circles: readonly Circle[]): Circle[] {
  const moved = circles.map((circle) => ({ ...circle }))
  // Fixing one pair can disturb another, so repeat. The cap guarantees it stops.
  for (let pass = 0; pass < 50; pass++) {
    let anyOverlap = false
    for (let i = 0; i < moved.length; i++) {
      for (let j = i + 1; j < moved.length; j++) {
        const [a, b] = [moved[i], moved[j]]
        const distance = Math.hypot(b.x - a.x, b.y - a.y)
        const overlap = a.r + b.r - distance
        if (overlap <= 0.01) continue
        anyOverlap = true
        // At the same point there is no line between them, so split vertically.
        const [ux, uy] = distance > 0 ? [(b.x - a.x) / distance, (b.y - a.y) / distance] : [0, 1]
        const push = overlap / 2 + 0.01
        a.x -= ux * push
        a.y -= uy * push
        b.x += ux * push
        b.y += uy * push
      }
    }
    if (!anyOverlap) break
  }
  return moved.map((circle, i) => {
    const [dx, dy] = [circle.x - circles[i].x, circle.y - circles[i].y]
    const scale = Math.min(1, MAX_NUDGE / Math.hypot(dx, dy))
    return scale < 1 ? { ...circle, x: circles[i].x + dx * scale, y: circles[i].y + dy * scale } : circle
  })
}
