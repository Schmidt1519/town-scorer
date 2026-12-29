# Assumptions

One line each: the question, the choice, and why.

## Scoring
- **Fixed or relative ranges?** Fixed, so a town's score doesn't move when a filter changes.
- **Is distance scored?** No. It already drives cost, so scoring both would count it twice. It is also a filter (15 miles by default), which hides some high-scoring towns, so the app shows why each town was filtered out.
- **How does income count?** As a small plus, for ability to pay. It could also signal less need, so its weight is low.
- **Distance to what?** Reported coverage, not the nearest town on the service list. Closer to the truth, but still not a real cable route.
- **Where do the ranges and weights come from?** My judgment, not industry standards. The app says so.

## Data
- **Which hexagons count for distance?** Those with 5 or more reported locations. Over half (2,604 of 4,786) have fewer, and a few scattered addresses are weak evidence of a network to extend. It matters most for Peabody: 3.0 miles by any hexagon, 8.8 by this rule. The cutoff of 5 is a judgment call. The map shows every hexagon. The detail panel states this rule, because a smaller area on the map can be closer.
- **Which hexagons count for "may already serve this town"?** Any of them, because even one reported address near the center is worth a question.
- **Which companies count as IdeaTek?** Only rows with the brand "IdeaTek", under provider IDs 190410 and 130460. Wave Wireless files separately, so it is left out. Including it would bring Coffeyville from 25.9 to 10.7 miles.
- **How precise are distances?** One decimal, the same as shown on screen, so the filter always agrees with the number displayed.
- **What is a town?** An incorporated place with 300 or more housing units. Census-designated places are left out.
- **Which home count is scored?** Census housing units. The FCC's own unit count is stored to show beside it, because the two can differ widely in small towns.
- **What does "unwired" mean?** Households without a cable, fiber or DSL subscription. It doesn't mean service is unavailable. The FCC cable share is stored for context and isn't scored.
- **Are business-only rows included in coverage?** Yes. The layer shows where any fiber service is reported.

## Filters and ranking
- **What if a town's fiber share or distance is unknown?** It is hidden, with "unknown" as the reason. We can't show that it passes, and counting it as zero would claim it has no fiber. No town in the current data is affected.
- **How is the fiber limit compared?** On the whole percent shown on screen, so a town shown as 50% is always treated as 50%.
- **What if every slider is at zero?** Scores and ranks are unknown, not zero.
- **How are ties broken?** By town name.

## Map
- **Does the map move when a filter changes?** No, so it doesn't jump around during a drag. "Where to look next" zooms to fit the current ranking.
- **What about markers that overlap?** They are nudged apart by up to 10 screen pixels. Beyond that they overlap, with the better rank on top, because a bigger nudge would put a town in the wrong place.
- **Which ranked towns show a name?** The top ten and the selected one. Others show their number until hovered.

## Detail panel and weights
- **How are the parts of a score rounded?** Together, so the column always adds to the total shown. A part can differ by 0.1 from multiplying the rounded points and weight by hand.
- **How do the weight sliders reach 100%?** Each percentage is that slider's share of all four, so moving one changes the others.
- **Which towns show the grant note?** Silver Lake and Auburn. Rossville is also in Shawnee County, but fiber is already available to all its homes.
- **Is cable coverage scored?** No. It is shown for context: cable is available to 83% to 100% of homes in the six ranked towns, while 24% to 43% of their households have no wired subscription. So unwired often means not subscribed, not unavailable.

## AI briefs
- **Which towns get one?** Nine: the six ranked by default, plus Herington, Coffeyville and Tonganoxie, which rise to the top as the distance limit is raised. Other towns show no brief section.
- **What is Claude sent?** Only that town's figures, formatted as the detail panel shows them, and its caveats. No rank or score, because those change with the sliders.
- **What does the automatic check catch?** Numbers that weren't in the input, the wrong unit (34 homes instead of 34%), numbers spelled out in words, any mention of rank or score, and a bad length or ending. It can't catch a real number attached to the wrong fact, or a poor argument, so a person reads each one.
- **How is that reading enforced?** Each new brief is saved with `"reviewed": false`, and a test fails until it is changed to true by hand. That blocks the commit.
- **What if the data changes?** Each brief keeps the figures it was written from. If any differ from the current ones, the panel says the brief is out of date instead of showing it.
