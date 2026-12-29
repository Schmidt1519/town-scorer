# AI notes

One entry per useful mistake: what was asked, what was wrong, how it was caught, the fix.

- **The 15-mile count (December 29).** Asked: confirm the spec's check that 25 towns sit within 15 miles of a served town. Wrong: Claude confirmed 25 in its plan, but had rounded distances to one decimal first. Caught: the data script's check found 24 with finer distances and refused to write any files. Cherryvale is 15.008 miles away. Fix: distances are stored at the one decimal the app shows, so the filter and the screen agree. The expected value was not changed.
