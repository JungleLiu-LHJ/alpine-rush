# Alpine Rush · 雪道狂飙

**[⛷ Play in your browser](https://alpine-rush-exr.pages.dev/)** · [简体中文](README.md) | English

**[Free for noncommercial use](LICENSE)** · Commercial use requires a signed revenue-sharing agreement with the author in advance. [Request a commercial license](https://github.com/JungleLiu-LHJ/alpine-rush/issues/new)

We made Alpine Rush to make up for the one thing you can’t do on a real ski slope — slide-tackle the skier ahead of you. Press ↓ to sweep them off their feet, then hit a ramp and land on the next rider to keep your combo going.

Play on desktop or mobile in a browser with WebGL 2. Choose English, Chinese or Japanese before a run or while paused. Your language, best score, longest run and mute preference stay in that browser.

![A downhill run past the lodge, with a skier in red ahead and a blue ramp on the right](docs/media/downhill.jpg)

| Land a triple off the ramp | Slide into a fourth takedown |
| :---: | :---: |
| ![The skier launches off a blue ramp and lands on another rider](docs/media/ramp.gif) | ![A high-speed slide sends the next skier tumbling](docs/media/slide.gif) |

## Your first run

1. Select **开始滑行** (Start Run) and go straight. Wait for **现在下铲！** (Slide now!) as you catch the skier in red. Press ↓ or tap **下铲**. Sliding too early slows you down. A head-on collision ends the run.
2. To try the first ramp, steer right for about a second from the start, then line up with the blue arrows. The lip launches you automatically. Straighten your skis before landing.
3. At the fork, steer around the trees. The groomed snow on the left grips better. Start turning earlier on the ice to the right.

| Action | Desktop | Mobile |
| --- | --- | --- |
| Steer | ← / →, A / D or drag | Tilt, tap the arrows or drag |
| Speed up | Straighten out, then hold ↑ or W for extra speed | Level the phone, then swipe up on the snow |
| Brake | S | Drag down |
| Slide tackle | ↓ | 下铲 |
| Jump | Space | 跳跃 |
| Pause or resume | Esc or P | Pause button at the top right |

For tilt steering, hold the phone steady when starting and allow motion access if prompted. Steering arrows hide after calibration and return when you disable tilt. They stay visible if permission is denied or calibration fails. Tap the phone icon to switch modes. Rotating the screen recalibrates steering.

## Speed and turning

Straightening your skis brings you to full acceleration in about 1.8 seconds. Steeper slopes build speed faster. Ice is fastest, followed by corduroy, packed snow and churned-up snow.

On gentle slopes (about 11° or less), hold a tight turn to skid sideways to a stop. This also works at low speed on steeper slopes. Release the brake and center your steering to get going again. Fast turns on steeper slopes can catch an edge, especially on ice. Ease out of the turn when the orange warning appears. Sliding costs speed even while accelerating, and hitting a rider slows you further.

Each run shuffles the other riders’ positions, speeds, moves and outfits. The first practice target and ramp stay in place.

## Scoring

| Takedown | Base points |
| --- | ---: |
| Slide tackle | 100 |
| Midair hit | 200 |
| Land on a rider | 300 |
| Land on a rider off a ramp | 500 |

Chain hits within five seconds to build a multiplier up to 5×. Riders who fall on their own earn you no points. All languages use bundled English callouts synthesized in advance with eSpeak NG. Web Audio generates the skiing and impact sounds.

When a snowboarder carves low, a slide can knock them down anywhere from their board to the glove touching the snow. A direct collision still ends your run. If a snowboarder suddenly cuts across your path, dodge or jump over them. A slide won’t protect you from a cut-in. Watch for sudden stops ahead. Hitting the divider, leaving the course or landing sideways can also end your run.

## Run locally

Use Node.js 22.12 or a newer compatible version.

```sh
npm ci
npm run dev
```

The development server prints local and network URLs. For tilt controls on a phone, use HTTPS.

```sh
npm test
npm run build
npm run test:browser
```

The build produces a static site in `dist/` and a standalone `Alpine-Rush.html` for offline desktop play. Use `npm run preview` to preview the site. Browser tests use Google Chrome by default. Set `BROWSER_CHANNEL` to choose a different Playwright channel. Test screenshots go to `test-results/`.

## Inside the game

- [Game simulation](src/game.ts) runs at 120 steps per second and handles movement, collisions, balance and scoring.
- [Route](src/route.ts), [mountains](src/range.ts) and [snow](src/snow.ts) define the slope. [Course](src/course.ts) recycles sections while [terrain](src/terrain.ts) refines the snow surface ahead.
- [Riding styles](src/disciplines.ts) cover ten snowboard and five ski techniques. [Mistakes](src/mistakes.ts) depend on timing and snow conditions.
- [Models](src/models.ts) and [wardrobe](src/wardrobe.ts) build riders and gear from geometry. See the [outfit references](WARDROBE.md) and [art notes](ART.md) in Chinese.
- [Tumble physics](src/tumble.ts) uses simplified joints, distance constraints and snow friction to animate limbs, skis and poles after impact.
