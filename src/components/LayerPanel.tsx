import type { ReactNode } from 'react'
import { SCORE_BANDS } from '../lib/markers.ts'
import type { Layers } from './TownMap.tsx'

interface Props {
  layers: Layers
  counts: { served: number; ranked: number; filteredOut: number }
  onToggle: (layer: keyof Layers) => void
}

function LayerRow(props: {
  checked: boolean
  onChange: () => void
  swatch: string
  label: string
  note?: ReactNode
}) {
  return (
    <li>
      <label>
        <input type="checkbox" checked={props.checked} onChange={props.onChange} />
        <span className={`swatch ${props.swatch}`} aria-hidden="true" />
        <span>{props.label}</span>
      </label>
      {props.note && <div className="layer-note">{props.note}</div>}
    </li>
  )
}

/** The layer switcher and the legend are one list, so each symbol is explained where it's toggled. */
export function LayerPanel({ layers, counts, onToggle }: Props) {
  return (
    <section aria-labelledby="layers-heading">
      <h2 id="layers-heading">Map layers</h2>
      <ul className="layer-list">
        <LayerRow
          checked={layers.served}
          onChange={() => onToggle('served')}
          swatch="swatch-served"
          label={`Towns on IdeaTek's public service list (${counts.served})`}
          note="Kansas only; the list also names 3 towns in other states. A listed town may not show reported coverage at its center."
        />
        <LayerRow
          checked={layers.coverage}
          onChange={() => onToggle('coverage')}
          swatch="swatch-coverage"
          label="Where IdeaTek reports fiber service (FCC, June 2026)"
          note="Reported service areas, not cable routes. Wave Wireless reports separately and is not included."
        />
        <LayerRow
          checked={layers.ranked}
          onChange={() => onToggle('ranked')}
          swatch="swatch-ranked"
          label={`Candidate towns (${counts.ranked})`}
          note={
            <>
              Numbered by rank. Darker and larger means a higher score:
              <span className="score-scale">
                {SCORE_BANDS.map(({ label, fill, text }) => (
                  <span key={label} style={{ background: fill, color: text }}>
                    {label}
                  </span>
                ))}
              </span>
            </>
          }
        />
        <LayerRow
          checked={layers.filteredOut}
          onChange={() => onToggle('filteredOut')}
          swatch="swatch-filtered"
          label={`Filtered out: already has fiber, or too far (${counts.filteredOut})`}
        />
      </ul>
    </section>
  )
}
