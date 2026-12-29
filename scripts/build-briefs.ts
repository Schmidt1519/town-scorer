/**
 * Writes src/data/briefs.json by asking Claude for a short case for and against each town.
 *
 *   npm run briefs                 writes only briefs that are missing or out of date
 *   npm run briefs -- Auburn       rewrites the named towns
 *
 * Every new brief is saved as not reviewed, and a test fails until a person has read it and
 * changed that. This is the only code that uses the API key. The site ships the saved text.
 */
import { readFile, writeFile } from 'node:fs/promises'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import {
  briefFor,
  briefInput,
  briefProblems,
  briefsFileSchema,
  briefTextSchema,
  type BriefInput,
  type SavedBrief,
} from '../src/lib/briefs.ts'
import { DEFAULT_FILTERS, rankTowns } from '../src/lib/ranking.ts'
import { townsFileSchema, type CandidateTown } from '../src/lib/schemas.ts'
import { DEFAULT_WEIGHTS } from '../src/lib/scoring.ts'

const MODEL = 'claude-opus-5-6'
const ATTEMPTS = 2
// Outside the default 15 miles, but near the top of the list once the distance limit is raised.
const EXTRA_TOWNS = ['Herington', 'Coffeyville', 'Tonganoxie']

const data = (name: string) => new URL(`../src/data/${name}`, import.meta.url)
const readJson = async (url: URL): Promise<unknown> => JSON.parse(await readFile(url, 'utf8'))

const INSTRUCTIONS = `You write short briefs for people at a fiber internet provider who are deciding which Kansas towns to look at next. Each brief gives the case for and the case against one town.

The user message holds every figure and caveat available for the town. Use nothing else: no outside knowledge of the town, its geography, its competitors or the provider.

Write three parts. Together they must stay under 130 words:
- caseFor, about 40 words: the strongest reasons to look at this town.
- caseAgainst, about 55 words: the strongest reasons for caution, including what is unknown. Mention any caveat specific to this town. The general caveats are shown beside the brief, so use one only where it matters most.
- question, about 25 words: one question that someone could answer by checking on the ground, chosen because the answer would change the decision for this town.

Numbers are checked by a program, so:
- Copy each number exactly as given, with its $ or % sign. Don't round, combine, compare by arithmetic, or work out new numbers.
- Write every number in digits. Don't use words such as "half", "a third", "two" or "double".
- You don't need every figure. Choose the ones that matter most.

Things that are easy to get wrong:
- The distance isn't to the nearest reported fiber. It runs to the nearest area with enough reported locations to count, and smaller areas may be closer. Keep that meaning when you use it.
- Cost is a rough estimate based on a straight line. Say so when you use it.
- A household without a wired subscription may still have service available, so don't call it unserved.
- Don't say how the town compares with other towns, and don't mention any rank or score. You haven't been shown any.

Write plain, complete sentences for a busy reader. No headings, lists or sales language.`

class BriefRejected extends Error {}

async function writeBrief(client: Anthropic, input: BriefInput) {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16_000,
    system: INSTRUCTIONS,
    messages: [{ role: 'user', content: JSON.stringify(input, null, 2) }],
    // The API holds the reply to our schema, so there is no free text to pick apart.
    output_config: { effort: 'medium', format: betaZodOutputFormat(briefTextSchema) },
    // If a safety filter wrongly declines a request, the API retries it on another Claude model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  })
  // Anything else means the reply was cut off or declined, so it can't be trusted to be whole.
  if (response.stop_reason !== 'end_turn') {
    throw new BriefRejected(`stopped early (${response.stop_reason})`)
  }

  const json = response.content.map((block) => (block.type === 'text' ? block.text : '')).join('')
  const text = briefTextSchema.parse(JSON.parse(json))
  const problems = briefProblems(text, input)
  if (problems.length > 0) throw new BriefRejected(problems.join('; '))

  // The model that answered, which differs from MODEL if a fallback was used.
  return { text, model: response.model }
}

/** Tries again only when the reply itself was bad. The SDK already retries network errors. */
async function writeBriefWithRetry(client: Anthropic, input: BriefInput) {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      return await writeBrief(client, input)
    } catch (error) {
      if (!(error instanceof BriefRejected)) throw error
      console.log(`  ${input.town}, attempt ${attempt}: ${error.message}`)
    }
  }
  return null
}

function townsToCover(candidates: CandidateTown[]): CandidateTown[] {
  const ranked = rankTowns(candidates, DEFAULT_WEIGHTS, DEFAULT_FILTERS).ranked.map((r) => r.town)
  const extra = EXTRA_TOWNS.map((name) => {
    const town = candidates.find((t) => t.name === name)
    if (!town) throw new Error(`${name} is not in towns.json`)
    return town
  })
  return [...new Set([...ranked, ...extra])]
}

async function main() {
  const { candidates } = townsFileSchema.parse(await readJson(data('towns.json')))
  let { briefs } = briefsFileSchema.parse(await readJson(data('briefs.json')))

  const towns = townsToCover(candidates)
  const named = process.argv.slice(2)
  const unknown = named.filter((name) => !towns.some((t) => t.name === name))
  if (unknown.length > 0) {
    throw new Error(`No brief is planned for: ${unknown.join(', ')}. Use quotes around "Silver Lake".`)
  }
  const todo = towns.filter((town) =>
    named.length > 0 ? named.includes(town.name) : briefFor(town, briefs).status !== 'current',
  )
  if (todo.length === 0) {
    console.log('Every brief is up to date. Name a town to rewrite its brief.')
    return
  }

  const client = new Anthropic()
  const failed: string[] = []
  for (const town of todo) {
    console.log(`Writing ${town.name}`)
    const input = briefInput(town)
    const written = await writeBriefWithRetry(client, input)
    if (!written) {
      failed.push(town.name)
      continue
    }
    const brief: SavedBrief = {
      geoid: town.geoid,
      model: written.model,
      writtenOn: new Date().toLocaleDateString('en-CA'), // YYYY-MM-DD, local time
      reviewed: false,
      ...written.text,
      input,
    }
    briefs = [...briefs.filter((b) => b.geoid !== town.geoid), brief]
    // Saved after each town, so an error partway through doesn't lose paid-for work.
    await writeFile(data('briefs.json'), `${JSON.stringify({ briefs }, null, 2)}\n`)
  }

  console.log(`\nWrote ${todo.length - failed.length} of ${todo.length}. Read each one in`)
  console.log('src/data/briefs.json, then change its "reviewed" to true.')
  if (failed.length > 0) {
    console.error(`Not saved, because they failed the checks: ${failed.join(', ')}`)
    process.exitCode = 1
  }
}

try {
  await main()
} catch (error) {
  process.exitCode = 1
  if (error instanceof Anthropic.AuthenticationError) {
    console.error('The API key was not accepted. Check ANTHROPIC_API_KEY.')
  } else if (error instanceof Anthropic.RateLimitError) {
    console.error('Rate or spending limit reached. Briefs written so far are saved; try again later.')
  } else if (error instanceof Anthropic.APIConnectionError) {
    console.error('Could not reach the API. Briefs written so far are saved.')
  } else if (error instanceof Anthropic.APIError) {
    console.error(`API error ${error.status}: ${error.message}`)
  } else if (error instanceof Anthropic.AnthropicError) {
    console.error(`${error.message}\n\nIf no key is set up yet, add ANTHROPIC_API_KEY to the local env file.`)
  } else {
    console.error(error instanceof Error ? error.message : error)
  }
}
