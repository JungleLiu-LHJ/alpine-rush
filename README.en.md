# Alpine Rush · 雪道狂飙

**[⛷ Play in your browser](https://alpine-rush-exr.pages.dev/)** · [简体中文](README.md) | English

**[Free for noncommercial use](LICENSE)** · Commercial use requires a signed revenue-sharing agreement with the author in advance. [Request a commercial license](https://github.com/JungleLiu-LHJ/alpine-rush/issues/new)

We made Alpine Rush to make up for the one thing you can’t do on a real ski slope — slide-tackle the skier ahead of you. Press ↓ to sweep them off their feet, then hit a ramp and land on the next rider to keep your combo going.

Play on desktop or mobile in a browser with WebGL 2. The game follows your browser’s preferred languages and defaults to English if none match. Choosing English, Chinese or Japanese before a run or while paused overrides this setting. Your language, best score, longest run and mute preference stay in that browser.

![A downhill run past the lodge, with a skier in red ahead and a blue ramp on the right](docs/media/downhill.jpg)

| Land a triple off the ramp | Slide into a fourth takedown |
| :---: | :---: |
| ![The skier launches off a blue ramp and lands on another rider](docs/media/ramp.gif) | ![A high-speed slide sends the next skier tumbling](docs/media/slide.gif) |

## Your first run

1. Select **开始滑行** (Start Run) and go straight. Wait for **现在下铲！** (Slide now!) as you catch the skier in red. Press ↓ or tap **下铲**. Sliding too early slows you down. A head-on collision ends the run.
2. To try the first ramp, steer right for about a second from the start, then line up with the blue arrows. The lip launches you automatically. Hold a direction for a 360, then press Slide in midair to slide on landing.
3. At the fork, steer around the trees. The groomed snow on the left grips better. Start turning earlier on the ice to the right.

| Action | Desktop | Mobile |
| --- | --- | --- |
| Steer | ← / →, A / D or drag | Tilt, tap the arrows or drag |
| Speed up | Straighten out, then hold ↑ or W for extra speed | Level the phone, then swipe up on the snow |
| Brake | S | Drag down |
| Slide tackle | ↓ | 下铲 |
| Jump | Space | 跳跃 |
| Spin 360° | Hold ← or → (or A or D) after takeoff | Keep the phone tilted to one side or hold an arrow after takeoff |
| Slide on landing | Press ↓ in midair | Tap Slide in midair |
| Pause or resume | Esc or P | Pause button at the top right |

For tilt steering, allow motion access if prompted. In portrait and landscape, keep the left and right edges level to go straight. Any initial tilt counts immediately. Steering arrows hide when motion data arrives and return when you disable tilt. They stay visible if permission is denied or no data arrives. Tap the phone icon to switch modes.

## Speed and turning

Straightening your skis brings you to full acceleration in about 1.8 seconds. Steeper slopes build speed faster. Ice is fastest, followed by corduroy, packed snow and churned-up snow.

On gentle slopes (about 11° or less), hold a tight turn to skid sideways to a stop. This also works at low speed on steeper slopes. Release the brake and center your steering to get going again. Fast turns on steeper slopes can catch an edge, especially on ice. Ease out of the turn when the orange warning appears.

Above 55 km/h, sliding throws up a wall of snow on either side. The spray reaches full strength at 70 km/h. Outside a rush, sliding costs speed and hitting a rider slows you further. The side nets bounce you back onto the slope with a small speed penalty.

Each run shuffles the other riders’ positions, speeds, moves and outfits. The first practice target and ramp stay in place.

## Scoring

| Takedown | Base points |
| --- | ---: |
| Slide tackle | 100 |
| Midair hit | 200 |
| Land on a rider | 300 |
| Land on a rider off a ramp | 500 |

Commit to a spin early in the jump. Once the spin starts, you can steer the other way to correct your line. Hits during a spin jump earn 100 extra points before the combo multiplier.

Chain hits within five seconds to build a multiplier up to 5×. At five hits, the top-left counter shows your progress toward a rush. Each hit restarts the five-second timer. When time runs out, the counter disappears and the combo resets. A ten-hit combo starts a **four-second invincible rush** at up to about 126 km/h. Hit rivals head-on to send them flying without losing speed. The timer above the slope counts down even as you score more hits. Children pass through without contact or points.

Riders who fall on their own earn you no points. All languages use bundled English callouts synthesized in advance with eSpeak NG. Web Audio generates the skiing and impact sounds.

Outside a rush, slide into low carvers anywhere from their board to the glove touching the snow. A direct collision ends your run. If a snowboarder suddenly cuts across your path, dodge or jump over them. A slide won’t protect you from a cut-in. Watch for sudden stops ahead. Hitting the divider or landing sideways can also end your run.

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
