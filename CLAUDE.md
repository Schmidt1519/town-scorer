# Town Expansion Scorer

A map of Kansas towns a fiber provider might expand to next, and why each scored as it did.
The map is the main screen.
Spec: @docs/SPEC.md

## Stack
- Vite + React + TypeScript (strict), hosted on Vercel. No backend, no login, no live data calls.
- Data is downloaded once by scripts in `scripts/` and committed as JSON in `src/data/`.
- Vitest. Pre-approved: zod, papaparse, leaflet, react-leaflet. For scripts only: h3-js, jszip,
  @tmcw/togeojson, @xmldom/xmldom, @anthropic-ai/sdk.
  Ask before adding anything else.

## Commands
- `npm run dev` / `npm test` / `npm run lint` / `npx tsc -b` (type check) / `npm run build`
- Hooks lint each edited .ts/.tsx file and block `git commit` until lint, type check and tests pass.

## Code layout
- Business rules live in pure, tested functions in `src/lib/`. Components in `src/components/` stay thin.
- Validate all external or saved data with Zod before using it.
- Keep the UI plain, readable and keyboard accessible. Working beats pretty.

## Rules that matter here
- This is a 5-hour build, not counting hosting and the README. Follow the build order in the spec, tell me when a
  slice runs over, and don't build anything on the spec's "Later" list unless I ask.
- Existing fiber is a filter applied before scoring, never one more weighted factor.
- The FCC layer is "reported coverage", never "fiber lines" or "routes".
- The API key is used only by `scripts/`, from `.env.local`. It never reaches `src/`.
- Every score must be explainable on screen: raw value, points, weight.
- Missing data shows as "unknown". Never treat it as zero.
- Cost figures are rough estimates and are labeled that way everywhere they appear.
