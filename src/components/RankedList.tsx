import { useEffect, useRef } from 'react'
import { dollars, whole } from '../lib/format.ts'
import { scoreBand } from '../lib/markers.ts'
import type { RankedTown } from '../lib/ranking.ts'
import { costPerHome } from '../lib/scoring.ts'

interface Props {
  ranked: RankedTown[]
  selectedGeoid: string | null
  onSelect: (geoid: string) => void
}

/** Built from the same ranking the map draws, so the two always agree. */
export function RankedList({ ranked, selectedGeoid, onSelect }: Props) {
  const selectedRow = useRef<HTMLTableRowElement>(null)

  // Clicking a marker can select a row that is scrolled out of sight. On small screens the list
  // sits below the map, and scrolling to it would push the map away, so leave the page alone.
  useEffect(() => {
    if (window.matchMedia('(min-width: 761px)').matches) {
      selectedRow.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [selectedGeoid])

  if (ranked.length === 0) {
    return <p>No towns pass these filters. Try raising a limit above.</p>
  }

  return (
    <table className="ranked-list">
      <thead>
        <tr>
          <th scope="col">Rank</th>
          <th scope="col">Town</th>
          <th scope="col" className="number">
            Score
          </th>
          <th scope="col" className="number">
            Cost per home (rough)
          </th>
        </tr>
      </thead>
      <tbody>
        {ranked.map(({ town, rank, score }) => {
          const selected = town.geoid === selectedGeoid
          const band = scoreBand(score.total ?? 0)
          return (
            <tr key={town.geoid} ref={selected ? selectedRow : undefined} className={selected ? 'selected' : undefined}>
              <td>
                <span className="rank-badge" style={{ background: band.fill, color: band.text }}>
                  {rank ?? '?'}
                </span>
              </td>
              <td>
                {/* The CSS stretches this button over the whole row, so the row is one click target. */}
                <button type="button" aria-pressed={selected} onClick={() => onSelect(town.geoid)}>
                  {town.name}
                </button>
              </td>
              <td className="number">{whole(score.total)}</td>
              <td className="number">{dollars(costPerHome(town.milesToCoverage, town.homes))}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
