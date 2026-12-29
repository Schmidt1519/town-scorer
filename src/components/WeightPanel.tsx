import { weightPercents } from '../lib/explain.ts'
import { DEFAULT_WEIGHTS, FACTOR_KEYS, FACTORS, type Weights } from '../lib/scoring.ts'

interface Props {
  weights: Weights
  onChange: (weights: Weights) => void
}

export function WeightPanel({ weights, onChange }: Props) {
  const percents = weightPercents(weights)
  const isDefault = FACTOR_KEYS.every((key) => weights[key] === DEFAULT_WEIGHTS[key])

  return (
    <details className="weight-panel">
      <summary>Adjust weights{isDefault ? '' : ' (changed)'}</summary>
      <p className="hint">
        How much each factor counts. The percentages always add to 100, so moving one changes the
        others.
      </p>
      {FACTOR_KEYS.map((key) => {
        const shown = percents ? `${percents[key]}%` : 'none'
        return (
          <div key={key} className="slider">
            <label htmlFor={`weight-${key}`}>
              {FACTORS[key].label} <strong>{shown}</strong>
            </label>
            <input
              id={`weight-${key}`}
              type="range"
              min={0}
              max={100}
              step={5}
              value={weights[key]}
              aria-valuetext={shown}
              onChange={(event) => onChange({ ...weights, [key]: event.target.valueAsNumber })}
            />
          </div>
        )
      })}
      <button type="button" className="small-button" disabled={isDefault} onClick={() => onChange(DEFAULT_WEIGHTS)}>
        Reset weights
      </button>
    </details>
  )
}
