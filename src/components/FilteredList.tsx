import type { FilteredTown } from '../lib/ranking.ts'

interface Props {
  filteredOut: FilteredTown[]
  selectedGeoid: string | null
  onSelect: (geoid: string) => void
}

export function FilteredList({ filteredOut, selectedGeoid, onSelect }: Props) {
  // The ranking orders by score, but nobody looks up a hidden town by a score they can't see.
  const byName = filteredOut.toSorted((a, b) => a.town.name.localeCompare(b.town.name))

  return (
    <details className="filtered-list">
      <summary>
        {filteredOut.length} {filteredOut.length === 1 ? 'town' : 'towns'} filtered out, and why
      </summary>
      <ul>
        {byName.map(({ town, reasons }) => (
          <li key={town.geoid}>
            <button
              type="button"
              aria-pressed={town.geoid === selectedGeoid}
              onClick={() => onSelect(town.geoid)}
            >
              {town.name}
            </button>
            {reasons.map(({ kind, text }) => (
              <div key={kind} className="reason">
                {text}
              </div>
            ))}
          </li>
        ))}
      </ul>
    </details>
  )
}
