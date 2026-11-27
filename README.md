# Paper Snow

**[Play it here](https://starknightt.github.io/paper-snow/)**. It runs in the browser on a computer or a phone, with nothing to install.

[![Paper Snow: a paper kid, a paper dog and their snowman at sunrise](thumbnail.png)](https://starknightt.github.io/paper-snow/)

The morning after the first snow, in a little town made entirely of paper. You are a paper kid in a
red scarf. Walk around and leave footprints, roll three snowballs into a snowman, find him a carrot,
two sticks and a hat, throw snowballs for the paper dog to chase, warm up by the fire at home
and ride the sled down the hill. When the snowman is finished,
the town wakes up: windows light, paper birds fly, and the sun comes over the hill.

The whole game is **one HTML file of 98.3 KB** (42.0 KB over the wire). It downloads no images,
models, fonts or sound files. Every house, tree, snowflake and footprint is built in code when the
page opens, and every sound, from the crunch of the snow to the music box, is synthesised live.

## Controls

| | Computer | Phone |
|---|---|---|
| Walk | `W` `A` `S` `D` or the arrow keys | left thumb, anywhere on the left of the screen |
| Look around | click the game to lock the mouse, then just move it (`Esc` releases it). Dragging also works | drag anywhere else |
| Throw a snowball | left-click: it goes to the small crosshair in the middle | tap where you want it |
| Aim a throw | hold right-click: a dotted arc runs from the kid's hand to a paper ring where the crosshair points, near or far. Let go, or left-click, to throw | hold the **throw** button, drag to move the ring, let go |
| Pack a snowball / let go of it | `E` or `Space` | the round **pack** button |
| Ride the sled | `E` next to it, `A` / `D` to steer, `E` to hop off | tap the sled (or the button), steer with the left thumb |
| Zoom | mouse wheel | |
| Sound on or off | `M` | the speaker button |

The snowball flies along exactly the arc you saw. It reaches about 30 metres: aim further and the ring stops there and fades. Aim at a house, a tree or the snowman and the arc ends on it. Things you have found (carrot, sticks, hat) show in the bar at the top until you bring them to the snowman.

Walk into a snowball to take hold of it, then keep walking: it grows as it rolls. When it is big
enough, roll it to the ring of confetti in the middle of town.

Things to find: a carrot, two sticks, and the hat, which is hanging on its peg inside the yellow
house. Walk up to its front door and it opens; walk back out the same way. There is also a sled at
the top of the little hill.

For recording: add `?hud=0` to hide everything on screen, `?cam=hero` for a fixed beauty shot,
and `?at=end` to jump to the finished town at sunrise.

## How it is made

- No game engine and no libraries: hand-written WebGL2 and Web Audio, bundled into a single file.
- Everything is modelled from flat cut sheets and folds. One shader gives them paper fibres, pulp
  grain and the pale core that shows along a cut edge.
- Footprints, paw prints and snowball trails are pressed into a map of the whole town that the
  ground embosses, so they stay where you made them.
- One sun drives the light, the shadows, the sky and the fog, from the blue hour to sunrise.
- The music box plays a few notes at first and fills in as the snowman is built.

```
pnpm install
pnpm build        # writes index.html, the whole game
pnpm serve        # http://localhost:8080
```

`notes.md` is the build log, including every round of the critic loop. The reference photos used
for comparison are not in this repository; their sources and licences are in `refs/SOURCES.md`.

## The prompt

This game was built by Claude from the prompt below.

```
use the world-taste skill first.

build a cozy browser game called Paper Snow. full freedom on framework and technique, but ZERO downloaded assets: every model, texture and sound is generated in code. keep it as small as you can and tell me the final total size, because the caption will lead with it.

THE FEELING
the morning after the first snow in a small american town, made entirely of paper. like a handmade papercraft diorama come to life: folded paper houses, cut-paper trees, paper snowflakes drifting down, visible paper fibers, soft folds and slightly uneven hand-cut edges. soft blue-pink winter morning light, warm yellow lit windows, chimney smoke made of curled paper. calm, cute, low-stress. the kind of thing a non-tech person sends to a friend.

THE GAME
- a small paper kid in a red scarf, third-person with a gentle camera slightly above, in a tiny paper town: a few houses with porches, a picket fence, a little hill, pine trees, a frozen pond, a mailbox, a streetlamp.
- walk around and leave footprints in the snow. snow sticks to the kid's boots and scarf.
- roll snowballs that grow as you push them, and stack 3 to build a snowman. add a carrot nose, stick arms and a hat found around town.
- throw snowballs that burst into paper flakes. a paper dog follows you and chases them.
- when the snowman is finished, the town wakes up: windows light up, paper birds fly, the sun comes over the hill and everything glows. that's the ending, with a soft end card.
- controls: WASD + mouse on desktop, joystick + tap on phone. must work perfectly on both.
- sound generated in code: soft crunchy footsteps, quiet wind, a gentle music-box melody that grows as the snowman is built.

REFERENCES
before building, find and save 15-25 real reference photos into refs/: papercraft dioramas, paper cut-out winter scenes, folded paper houses, snowy small-town american streets in morning light. use only freely licensed images and list sources in refs/SOURCES.md.

CRITIC LOOP
after each build round, a separate critic agent plays it on desktop and phone sizes, takes screenshots and compares them side by side with the refs/ photos. it lists what looks fake, flat, cheap or not like real paper. fix the biggest issues first. max 5 critic rounds. log every round in notes.md.

SHIP
- thumbnail.png: the most beautiful frame, with the title "Paper Snow".
- no trailer needed, i'll record gameplay myself.
- github repo StarKnightt/paper-snow with github pages. README: play link, short description and the full prompt. no support or sponsor buttons.
- 60fps on my rtx 4060, smooth on phones.
```
