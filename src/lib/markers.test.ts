import { describe, expect, it } from 'vitest'
import { markerRadius, scoreBand, spreadOverlaps } from './markers.ts'

describe('scoreBand', () => {
  it.each([
    [0, '0 to 24'],
    [24, '0 to 24'],
    [25, '25 to 49'],
    [50, '50 to 74'],
    [75, '75 to 100'],
    [100, '75 to 100'],
  ])('puts a score of %i in the band %s', (score, label) => {
    expect(scoreBand(score).label).toBe(label)
  })

  it('uses the rounded score people see, so 49.6 (shown as 50) is in the 50s band', () => {
    expect(scoreBand(49.6).label).toBe('50 to 74')
  })
})

it('draws higher scores larger, and unknown scores smallest', () => {
  expect(markerRadius(80)).toBeGreaterThan(markerRadius(20))
  expect(markerRadius(null)).toBe(markerRadius(0))
})

describe('spreadOverlaps', () => {
  const gapBetween = (a: { x: number; y: number; r: number }, b: typeof a) =>
    Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r

  it('leaves markers alone when they do not touch', () => {
    const circles = [{ x: 0, y: 0, r: 10 }, { x: 100, y: 0, r: 10 }]
    expect(spreadOverlaps(circles)).toEqual(circles)
  })

  it('separates two overlapping markers, keeping them in the same direction', () => {
    const [top, bottom] = spreadOverlaps([{ x: 0, y: 0, r: 14 }, { x: 0, y: 15, r: 12 }])
    expect(gapBetween(top, bottom)).toBeGreaterThanOrEqual(0)
    expect(top.y).toBeLessThan(bottom.y)
  })

  it('separates markers at exactly the same point', () => {
    const [a, b] = spreadOverlaps([{ x: 5, y: 5, r: 10 }, { x: 5, y: 5, r: 10 }])
    expect(gapBetween(a, b)).toBeGreaterThanOrEqual(0)
  })

  it('separates a cluster of three', () => {
    const [a, b, c] = spreadOverlaps([
      { x: 0, y: 0, r: 10 },
      { x: 5, y: 0, r: 10 },
      { x: 10, y: 0, r: 10 },
    ])
    expect(Math.min(gapBetween(a, b), gapBetween(b, c), gapBetween(a, c))).toBeGreaterThan(-0.5)
  })
})
