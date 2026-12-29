import type { BriefLookup } from '../lib/briefs.ts'
import { caveatsFor, MIN_LOCATIONS, roundToSum } from '../lib/explain.ts'
import { dollars, percent, whole } from '../lib/format.ts'
import type { FilterReason } from '../lib/ranking.ts'
import type { CandidateTown } from '../lib/schemas.ts'
import { costParts, FACTORS, type FactorKey, type Score } from '../lib/scoring.ts'

interface Props {
  town: CandidateTown
  score: Score
  rank: number | null
  rankedCount: number
  /** Why the town isn't ranked. Empty when it is. */
  reasons: FilterReason[]
  brief: BriefLookup
  onClose: () => void
}

const FORMAT: Record<FactorKey, (value: number | null) => string> = {
  homes: whole,
  cost: dollars,
  unwired: percent,
  income: dollars,
}

export function DetailPanel({ town, score, rank, rankedCount, reasons, brief, onClose }: Props) {
  // Rounded together so the column adds to the total printed under it.
  const contributions = roundToSum(score.factors.map((f) => f.contribution ?? 0), 1)
  const total = contributions.reduce((sum, part) => sum + part, 0)
  const cost = costParts(town.milesToCoverage, town.homes)

  return (
    <section className="detail-panel" aria-labelledby="detail-heading">
      <div className="section-heading">
        <h2 id="detail-heading">{town.name}</h2>
        <button type="button" className="small-button" onClick={onClose}>
          Close
        </button>
      </div>

      {reasons.length > 0 ? (
        <div className="not-ranked">
          <strong>Not ranked</strong>
          <ul>
            {reasons.map(({ kind, text }) => (
              <li key={kind}>{text}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p>
          {rank === null ? 'No rank' : `Rank ${rank} of ${rankedCount}`}, score {whole(score.total)}{' '}
          {score.total !== null && 'of 100'}
        </p>
      )}

      <h3>How the score adds up</h3>
      <table className="score-table">
        <thead>
          <tr>
            <th scope="col">Factor</th>
            <th scope="col">Points</th>
            <th scope="col">Weight</th>
            <th scope="col">Adds</th>
          </tr>
        </thead>
        <tbody>
          {score.factors.map(({ key, value, points, weight }, i) => {
            const { label, zeroAt, fullAt } = FACTORS[key]
            const format = FORMAT[key]
            return (
              <tr key={key}>
                <th scope="row">
                  {label}: <strong>{format(value)}</strong>
                  <span className="range">
                    {format(zeroAt)} = 0 points, {format(fullAt)} = 100
                  </span>
                </th>
                {points === null ? (
                  <td colSpan={3}>Unknown, so left out</td>
                ) : (
                  <>
                    <td>{points.toFixed(1)}</td>
                    <td>{(weight * 100).toFixed(1).replace(/\.0$/, '')}%</td>
                    <td>{contributions[i].toFixed(1)}</td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              {reasons.length > 0 ? 'Score, if it were ranked' : 'Score'}
              <span className="range">Parts are rounded to add up to this total</span>
            </th>
            <td>{score.total === null ? 'unknown' : total.toFixed(1)}</td>
          </tr>
        </tfoot>
      </table>

      <h3>Cost per home: {dollars(cost && cost.inTown + cost.reachingTown)} (rough estimate)</h3>
      <dl className="facts">
        <dt>Wiring the town</dt>
        <dd>{dollars(cost && cost.inTown)}</dd>
        <dt>Reaching it: {town.milesToCoverage ?? 'unknown'} straight-line miles</dt>
        <dd>{dollars(cost && cost.reachingTown)}</dd>
      </dl>

      <h3>Not part of the score</h3>
      <dl className="facts">
        <dt>Population</dt>
        <dd>{whole(town.population)}</dd>
        <dt>Homes with fiber available</dt>
        <dd>{percent(town.fiberShare)}</dd>
        <dt>Homes with cable internet available</dt>
        <dd>{percent(town.cableShare)}</dd>
        <dt>Homes and businesses, FCC count</dt>
        <dd>{whole(town.fccUnits)}</dd>
      </dl>

      {brief.status === 'current' && (
        <>
          <h3>The case for and against</h3>
          <div className="brief">
            <p>
              <strong>For:</strong> {brief.brief.caseFor}
            </p>
            <p>
              <strong>Against:</strong> {brief.brief.caseAgainst}
            </p>
            <p>
              <strong>Check on the ground:</strong> {brief.brief.question}
            </p>
            <p className="hint">
              Drafted by Claude from the data shown,{' '}
              {brief.brief.reviewed ? 'reviewed by Leighton' : 'not yet reviewed'}
            </p>
          </div>
        </>
      )}
      {brief.status === 'outOfDate' && (
        <>
          <h3>The case for and against</h3>
          <p>This town&rsquo;s brief is out of date, because its data has changed since.</p>
        </>
      )}

      <h3>Keep in mind</h3>
      <ul className="caveats">
        {caveatsFor(town).map((caveat) => (
          <li key={caveat}>{caveat}</li>
        ))}
        <li>
          Distance runs to the nearest area where IdeaTek reports fiber at {MIN_LOCATIONS} or more
          locations. Smaller areas on the map may be closer.
        </li>
        <li>The point ranges and weights are one person&rsquo;s judgment, not industry standards.</li>
      </ul>
    </section>
  )
}
