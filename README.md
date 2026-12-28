# Magic Maze Timer

An unofficial, mobile-first virtual three-minute hourglass for use alongside the
physical Magic Maze board game. No dependencies, network services, or analytics.

**Play:** https://n9199.github.io/magic-maze-timer/

Start the game and tap **Flip timer** whenever an in-game action permits flipping
the hourglass. Like real sand, time after flipping is the full duration minus
the time remaining; flipping early can reduce your remaining time. Once the
timer reaches zero, the game ends. Pause/resume is provided for setup or
interruptions; reset requires confirmation during play.

The app requests a screen wake lock while running where available. Android and
iOS support varies; keep the page visible for the alarm to work reliably.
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
