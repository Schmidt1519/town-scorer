# AI notes

One entry per useful mistake: what was asked, what was wrong, how it was caught, the fix.

- **The 15-mile count (December 29).** Asked: confirm the spec's check that 25 towns sit within 15 miles of a served town. Wrong: Claude confirmed 25 in its plan, but had rounded distances to one decimal first. Caught: the data script's check found 24 with finer distances and refused to write any files. Cherryvale is 15.008 miles away. Fix: distances are stored at the one decimal the app shows, so the filter and the screen agree. The expected value was not changed.

- **Towns in the wrong state (December 29).** Asked: keep overlapping map markers readable. Wrong: Claude's code pushed them apart with no limit, which looked fine with 6 towns. With 81, some moved over 100 pixels, putting Kansas towns in Missouri. Caught: by looking at a screenshot with the loosest filters; every test had passed. Fix: a 10 pixel cap, with a test for a crowd.

- **A right number with the wrong meaning (December 29).** Asked: write briefs using only the figures supplied. Wrong: Claude Code labeled the distance "miles to the nearest reported IdeaTek fiber service", but the rule skips areas with fewer than 5 reported locations. The briefs repeated the label, so Peabody's said 8.8 miles when an area with 2 locations is 3.0 miles away. Caught: by checking each brief against the source data after the automatic check had passed; 8.8 really was in the input, so that check couldn't see it. Fix: the label states the rule, a test ties it to the data, the detail panel explains it, and all nine briefs were rewritten.
