# Magic Maze Timer

An unofficial, mobile-first virtual three-minute hourglass for use alongside the
physical Magic Maze board game. No dependencies, network services, or analytics.

**Play:** https://n9199.github.io/magic-maze-timer/

Tap anywhere on the screen except the settings button to start. Tap again to flip and pause
it, and tap once more to resume. While paused, the screen turns blue. The settings menu contains sound, manual
pause/resume, and new game controls.
Like real sand, time after flipping is the full duration minus the time remaining;
flipping early can reduce your remaining time. The displayed times always sum
to three minutes, while the timer internally keeps millisecond precision.
Once the timer reaches zero, the game ends. Manual pause is available for
interruptions; reset requires confirmation during play.

The app requests a screen wake lock during the game where available. Use
**Test** to check the alarm; on compatible iPhones the app requests media
playback so that the alarm is audible even with the silent switch on. Android
and iOS support varies; keep the page visible and media volume turned up.
Timer state and alarm preference are stored locally. Offline use is available
after the first successful visit; add it to your home screen from your browser.

## Development

```sh
node --test
node scripts/build.mjs
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000/. The Pages workflow runs tests and publishes the
built contents of `dist/` on pushes to `main`.

This is an independent companion, not an official app.

## Renderer and benchmark

The production CSS-only clock animates a registered custom property and derives
sand height and both complementary numbers from CSS math and counters. It
requires no periodic JavaScript digit updates; JavaScript is still needed for
precise flips, alarms, persistence, wake lock and state reconciliation.
The benchmark’s hybrid renderer uses two browser-native transform animations for the sand,
with digit updates scheduled only at the relevant second boundary (about 1 Hz).

The live timer requires a modern browser supporting registered custom properties
and CSS math. Both renderers are retained on the benchmark page only, with no
hybrid code or runtime selection in the main app. The benchmark is at
https://n9199.github.io/magic-maze-timer/benchmark.html; it does not change the
saved game. Run the CSS correctness check and then the rendering benchmark.

Initial browser run (two repetitions of each combination, Chrome in a remote
browser; December 28, 2026):

| Metric | CSS | Hybrid |
|---|---:|---:|
| Digit callbacks in 2.35-second single-timer trial (mean) | 0 | 2.5 |
| 16-timer forced style-readback, mean | 2.25 ms | 1.025 ms |
| 16-timer forced style-readback, p95 (mean of trial p95s) | 3.25 ms | 1.60 ms |

The remote browser had severe frame throttling (~600 ms frame intervals in the
stress tests); frame-rate data was not useful for deciding between approaches.
The forced-readback probe is a stress test, not a measurement of device CPU,
energy consumption or smoothness. CSS was selected as the default at the owner’s request to eliminate periodic
JavaScript, despite the small additional measured style-readback cost. The hybrid
renderer remains benchmark-only. Test on an actual phone
for device-specific results.

The build inlines both CSS files and the JS modules, content-hashes media and
the service worker, and precaches only the app and its media, not the benchmark.
The Pages workflow builds `dist/` from the readable `site/` source.
