import { describe, expect, it } from 'vitest'
import briefsJson from '../data/briefs.json'
import townsJson from '../data/towns.json'
import {
  briefFor,
  briefInput,
  briefProblems,
  briefsFileSchema,
  type BriefInput,
  type BriefText,
  type SavedBrief,
} from './briefs.ts'
import { townsFileSchema } from './schemas.ts'

const { candidates, minLocations } = townsFileSchema.parse(townsJson)
const townNamed = (name: string) => {
  const town = candidates.find((t) => t.name === name)
  if (!town) throw new Error(`No town named ${name}`)
  return town
}
const silverLake = townNamed('Silver Lake')
const factOf = (input: BriefInput, start: string) =>
  input.facts.find((fact) => fact.label.startsWith(start))?.value

describe('briefInput', () => {
  it('sends the same figures the detail panel shows', () => {
    const input = briefInput(silverLake)
    expect(input.town).toBe('Silver Lake')
    expect(factOf(input, 'Homes (Census')).toBe('772')
    expect(factOf(input, 'Estimated cost per home')).toBe('$2,712')
    expect(factOf(input, 'Homes with cable')).toBe('94%')
    expect(factOf(input, 'Straight-line miles')).toBe('9.2')
  })

  it('says "unknown" for a missing value, never zero', () => {
    const input = briefInput({ ...silverLake, medianIncome: null, milesToCoverage: null })
    expect(factOf(input, 'Median household income')).toBe('unknown')
    expect(factOf(input, 'Straight-line miles')).toBe('unknown')
    expect(factOf(input, 'Estimated cost per home')).toBe('unknown')
  })

  it('says which areas the distance counts, because smaller ones can be closer', () => {
    // Peabody is 3.0 miles from an area with 2 reported locations, but 8.8 by our rule.
    const label = briefInput(silverLake).facts.find((f) => f.label.startsWith('Straight-line'))?.label
    expect(label).toContain(`at ${minLocations} or more locations`)
  })

  it('leaves out rank and score, which change with the sliders', () => {
    expect(JSON.stringify(briefInput(silverLake))).not.toMatch(/\b(rank|score)/i)
  })

  it('includes the county grant only where it applies', () => {
    expect(briefInput(silverLake).caveats.join(' ')).toContain('336')
    expect(briefInput(townNamed('Peabody')).caveats.join(' ')).not.toContain('336')
  })
})

describe('briefProblems', () => {
  const input: BriefInput = {
    town: 'Testville',
    facts: [
      { label: 'Homes', value: '1,234' },
      { label: 'Estimated cost per home', value: '$2,712' },
      { label: 'Unwired', value: '34%' },
      { label: 'Straight-line miles', value: '9.2' },
    ],
    caveats: ['Coverage is as of June 30, 2026.'],
  }
  const filler = Array.from({ length: 80 }, () => 'word').join(' ')
  const brief = (text: string): BriefText => ({
    caseFor: `${text} ${filler}`,
    caseAgainst: 'Actual fiber routes are not public.',
    question: 'Is there a usable route into town?',
  })
  const problems = (text: string) => briefProblems(brief(text), input)

  it('accepts numbers from the input, however they are punctuated', () => {
    expect(problems('It has 1,234 homes, 1234 in all, at $2,712 each.')).toEqual([])
    expect(problems('About 34 percent are unwired, 9.2-mile line, as of June 30, 2026.')).toEqual([])
  })

  it('catches an invented number', () => {
    expect(problems('It has 1,300 homes.')).toEqual(['"1,300" is not in the data sent'])
  })

  it('catches a rounded number', () => {
    expect(problems('The line is about 9 miles.')).toEqual(['"9" is not in the data sent'])
  })

  it('catches a real number given the wrong unit', () => {
    expect(problems('Only 34 homes are unwired.')).toEqual(['"34" is not in the data sent'])
    expect(problems('It costs 2,712 per home.')).toEqual(['"2,712" is not in the data sent'])
  })

  it('catches numbers spelled out in words', () => {
    expect(problems('Nearly half of homes are unwired.')).toEqual(['"half" is a number in words'])
    expect(problems('About a third are unwired.')).toEqual(['"third" is a number in words'])
  })

  it('checks every part of the brief', () => {
    const text = { ...brief('Fine.'), caseAgainst: 'It is 55 miles away.', question: 'Are 77 left?' }
    expect(briefProblems(text, input)).toEqual([
      '"55" is not in the data sent',
      '"77" is not in the data sent',
    ])
  })

  it('catches a mention of rank or score', () => {
    expect(problems('It ranks well.')).toEqual(['mentions rank or score'])
    expect(problems('It has a high score.')).toEqual(['mentions rank or score'])
  })

  it('catches a brief that is far too short or too long', () => {
    const short = { ...brief(''), caseFor: 'Good town.' }
    expect(briefProblems(short, input)).toEqual([expect.stringContaining('words long')])
    expect(problems(filler)).toEqual([expect.stringContaining('words long')])
  })

  it('holds briefs close to the 120 words asked for', () => {
    const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ')
    const ofLength = (count: number) => ({ ...brief(''), caseFor: words(count - 13) })
    expect(briefProblems(ofLength(135), input)).toEqual([])
    expect(briefProblems(ofLength(136), input)).toEqual([expect.stringContaining('136 words')])
  })

  it('needs exactly one question at the end', () => {
    const none = { ...brief('Fine.'), question: 'Check the route.' }
    const two = { ...brief('Fine.'), question: 'Is it open? Who owns it?' }
    const expected = ['does not end with exactly one question']
    expect(briefProblems(none, input)).toEqual(expected)
    expect(briefProblems(two, input)).toEqual(expected)
  })
})

describe('briefFor', () => {
  const saved: SavedBrief = {
    geoid: silverLake.geoid,
    model: 'test',
    writtenOn: '2026-12-29',
    reviewed: true,
    input: briefInput(silverLake),
    caseFor: 'For.',
    caseAgainst: 'Against.',
    question: 'Why?',
  }

  it('finds a brief whose data has not changed', () => {
    expect(briefFor(silverLake, [saved])).toEqual({ status: 'current', brief: saved })
  })

  it('marks a brief out of date when a figure it was given changes', () => {
    expect(briefFor({ ...silverLake, homes: 773 }, [saved])).toEqual({ status: 'outOfDate' })
  })

  it('reports none for a town without one', () => {
    expect(briefFor(townNamed('Peabody'), [saved])).toEqual({ status: 'none' })
  })
})

describe('the saved briefs', () => {
  const { briefs } = briefsFileSchema.parse(briefsJson)

  it('hold no number that was not in their input', () => {
    const failing = briefs
      .map((brief) => ({ town: brief.input.town, problems: briefProblems(brief, brief.input) }))
      .filter(({ problems }) => problems.length > 0)
    expect(failing).toEqual([])
  })

  it('have all been read by a person before being committed', () => {
    expect(briefs.filter((b) => !b.reviewed).map((b) => b.input.town)).toEqual([])
  })
})
