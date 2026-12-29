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
python3 -m http.server 8000 --directory site
```

Open http://localhost:8000/. The Pages workflow runs tests and publishes the
contents of `site/` on pushes to `main`.

This is an independent companion, not an official app.
