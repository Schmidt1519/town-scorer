# AI notes

One entry per useful mistake: what was asked, what was wrong, how it was caught, the fix.

- **The 15-mile count (December 29).** Asked: confirm the spec's check that 25 towns sit within 15 miles of a served town. Wrong: Claude confirmed 25 in its plan, but had rounded distances to one decimal first. Caught: the data script's check found 24 with finer distances and refused to write any files. Cherryvale is 15.008 miles away. Fix: distances are stored at the one decimal the app shows, so the filter and the screen agree. The expected value was not changed.

- **Towns in the wrong state (December 29).** Asked: keep overlapping map markers readable. Wrong: Claude's code pushed them apart with no limit, which looked fine with 6 towns. With 81, some moved over 100 pixels, putting Kansas towns in Missouri. Caught: by looking at a screenshot with the loosest filters; every test had passed. Fix: a 10 pixel cap, with a test for a crowd.
