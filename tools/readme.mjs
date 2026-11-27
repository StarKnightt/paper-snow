// Writes README.md with the real size of the built game and the original prompt, so the numbers never go stale.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'));
const kb = (n) => (n / 1024).toFixed(n < 102400 ? 1 : 0);
const raw = kb(html.length), gz = kb(zlib.gzipSync(html, { level: 9 }).length);
const prompt = fs.readFileSync(path.join(ROOT, 'PROMPT.md'), 'utf8').trim();
const LINK = 'https://starknightt.github.io/paper-snow/';

fs.writeFileSync(path.join(ROOT, 'README.md'), `# Paper Snow

**[Play it here](${LINK})**. It runs in the browser on a computer or a phone, with nothing to install.

[![Paper Snow: a paper kid, a paper dog and their snowman at sunrise](thumbnail.png)](${LINK})

The morning after the first snow, in a little town made entirely of paper. You are a paper kid in a
red scarf. Walk around and leave footprints, roll three snowballs into a snowman, find him a carrot,
two sticks and a hat, and throw snowballs for the paper dog to chase. When the snowman is finished,
the town wakes up: windows light, paper birds fly, and the sun comes over the hill.

The whole game is **one HTML file of ${raw} KB** (${gz} KB over the wire). It downloads no images,
models, fonts or sound files. Every house, tree, snowflake and footprint is built in code when the
page opens, and every sound, from the crunch of the snow to the music box, is synthesised live.

## Controls

| | Computer | Phone |
|---|---|---|
| Walk | \`W\` \`A\` \`S\` \`D\` or the arrow keys | left thumb, anywhere on the left of the screen |
| Look around | drag the mouse | drag anywhere else |
| Throw a snowball | click where you want it | tap where you want it |
| Pack a snowball / let go of it | \`E\` or \`Space\` | the round button |
| Zoom | mouse wheel | |
| Sound on or off | \`M\` | the speaker button |

Walk into a snowball to take hold of it, then keep walking: it grows as it rolls. When it is big
enough, roll it to the ring of confetti in the middle of town.

For recording: add \`?hud=0\` to hide everything on screen, \`?cam=hero\` for a fixed beauty shot,
and \`?at=end\` to jump to the finished town at sunrise.

## How it is made

- No game engine and no libraries: hand-written WebGL2 and Web Audio, bundled into a single file.
- Everything is modelled from flat cut sheets and folds. One shader gives them paper fibres, pulp
  grain and the pale core that shows along a cut edge.
- Footprints, paw prints and snowball trails are pressed into a map of the whole town that the
  ground embosses, so they stay where you made them.
- One sun drives the light, the shadows, the sky and the fog, from the blue hour to sunrise.
- The music box plays a few notes at first and fills in as the snowman is built.

\`\`\`
pnpm install
pnpm build        # writes index.html, the whole game
pnpm serve        # http://localhost:8080
\`\`\`

\`notes.md\` is the build log, including every round of the critic loop. The reference photos used
for comparison are not in this repository; their sources and licences are in \`refs/SOURCES.md\`.

## The prompt

This game was built by Claude from the prompt below.

\`\`\`
${prompt}
\`\`\`
`);
console.log(`[readme] index.html is ${raw} KB (${gz} KB gzip)`);
