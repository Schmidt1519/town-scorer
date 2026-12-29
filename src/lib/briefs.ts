import { z } from 'zod'
import { caveatsFor, MIN_LOCATIONS } from './explain.ts'
import { dollars, percent, whole } from './format.ts'
import type { CandidateTown } from './schemas.ts'
import { costParts, factorValues } from './scoring.ts'

/**
 * Briefs are written ahead of time by `npm run briefs`, checked here, then read by a person.
 * The app only ever shows saved text.
 */

/** What the model writes. */
export const briefTextSchema = z.object({
  caseFor: z.string().min(1),
  caseAgainst: z.string().min(1),
  question: z.string().min(1),
})

/** Everything the model is told about a town. */
export const briefInputSchema = z.object({
  town: z.string().min(1),
  facts: z.array(z.object({ label: z.string(), value: z.string() })),
  caveats: z.array(z.string()),
})

export const savedBriefSchema = briefTextSchema.extend({
  geoid: z.string().length(7),
  model: z.string(),
  writtenOn: z.string(),
  /** The script always writes false. A person changes it to true after reading the brief. */
  reviewed: z.boolean(),
  /** Kept so a brief can be checked against, and expire with, the figures it was written from. */
  input: briefInputSchema,
})

export const briefsFileSchema = z.object({ briefs: z.array(savedBriefSchema) })

export type BriefText = z.infer<typeof briefTextSchema>
export type BriefInput = z.infer<typeof briefInputSchema>
export type SavedBrief = z.infer<typeof savedBriefSchema>

/** Figures are formatted as the detail panel shows them, so the brief and panel always agree. */
export function briefInput(town: CandidateTown): BriefInput {
  const { homes, cost, unwired, income } = factorValues(town)
  const parts = costParts(town.milesToCoverage, town.homes)
  const miles = town.milesToCoverage === null ? 'unknown' : String(town.milesToCoverage)
  return {
    town: town.name,
    facts: [
      { label: 'Homes (Census count)', value: whole(homes) },
      { label: 'Homes and businesses (FCC count)', value: whole(town.fccUnits) },
      { label: 'Population', value: whole(town.population) },
      { label: 'Median household income', value: dollars(income) },
      {
        label:
          'Households without a wired internet subscription (they may still have service available)',
        value: percent(unwired),
      },
      { label: 'Homes with fiber available from any provider', value: percent(town.fiberShare) },
      { label: 'Homes with cable internet available', value: percent(town.cableShare) },
      {
        label: `Straight-line miles to the nearest area where IdeaTek reports fiber at ${MIN_LOCATIONS} or more locations (smaller areas may be closer)`,
        value: miles,
      },
      { label: 'Estimated cost per home (rough)', value: dollars(cost) },
      {
        label: 'Part of that cost for wiring the town, the same for every town',
        value: dollars(parts && parts.inTown),
      },
      {
        label: 'Part of that cost for the line to reach the town',
        value: dollars(parts && parts.reachingTown),
      },
    ],
    caveats: caveatsFor(town),
  }
}

// Optional $, digits with or without commas, optional decimals, optional % or "percent".
const NUMBER = /(\$?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%|\s+percent\b)?/gi
// "One" is missing on purpose: "one question" and "no one" are ordinary English.
const NUMBER_WORD =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|hundreds?|thousands?|millions?|dozens?|half|thirds?|quarters?|twice|doubled?|triple)\b/gi

/** Keeps the unit, so 34% in the data doesn't excuse "34 homes" in the text. */
const numbersIn = (text: string) =>
  [...text.matchAll(NUMBER)].map(([written, dollar, digits, decimals = '', unit]) => ({
    written,
    key: `${dollar}${Number(digits.replaceAll(',', '') + decimals)}${unit ? '%' : ''}`,
  }))

const MIN_WORDS = 80
const MAX_WORDS = 135

/**
 * Everything a script can tell is wrong with a brief. An empty list doesn't make it right: a real
 * number attached to the wrong fact passes, which is why a person reads each one.
 */
export function briefProblems(brief: BriefText, input: BriefInput): string[] {
  const text = [brief.caseFor, brief.caseAgainst, brief.question].join('\n')
  const sent = [...input.facts.flatMap((f) => [f.label, f.value]), ...input.caveats].join('\n')
  const known = new Set(numbersIn(sent).map((number) => number.key))

  const problems = numbersIn(text)
    .filter((number) => !known.has(number.key))
    .map((number) => `"${number.written}" is not in the data sent`)

  // The digit check can't see these, so they aren't allowed at all.
  for (const [word] of text.matchAll(NUMBER_WORD)) problems.push(`"${word}" is a number in words`)

  if (/\b(rank|scor)(e|ed|es|ing|s)?\b/i.test(text)) problems.push('mentions rank or score')

  const words = text.trim().split(/\s+/).length
  if (words < MIN_WORDS || words > MAX_WORDS) {
    problems.push(`${words} words long (allowed: ${MIN_WORDS} to ${MAX_WORDS})`)
  }

  const questionMarks = text.split('?').length - 1
  if (questionMarks !== 1 || !brief.question.trim().endsWith('?')) {
    problems.push('does not end with exactly one question')
  }
  return problems
}

export type BriefLookup =
  | { status: 'current'; brief: SavedBrief }
  | { status: 'outOfDate' }
  | { status: 'none' }

/** A brief counts as current only while every figure and caveat it was given is unchanged. */
export function briefFor(town: CandidateTown, briefs: readonly SavedBrief[]): BriefLookup {
  const brief = briefs.find((b) => b.geoid === town.geoid)
  if (!brief) return { status: 'none' }
  const unchanged = JSON.stringify(brief.input) === JSON.stringify(briefInput(town))
  return unchanged ? { status: 'current', brief } : { status: 'outOfDate' }
}
