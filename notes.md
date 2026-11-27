# Paper Snow: build notes

## The plan (world-taste, step 0)

```
WORLD:      A tiny American small town the morning after first snow, built entirely of paper:
            a tabletop papercraft diorama you walk through
TIME:       Just before sunrise, clear and still. Blue-pink dawn; the sun crests the hill
            when the snowman is finished
HERO SHOT:  Kid in the red scarf and the dog beside the finished snowman, porch houses with
            lit windows behind, paper sun over the hill, long blue shadows, paper flakes in the air
DIRECTION:  #11 Snowy village morning, paper edition (considered #10 Quiet roadside at dawn
            and #3 Misty pine valley at sunrise)
CAMERA:     ground level, third-person slightly above the kid
DIALS:      REALISM 4 (handmade papercraft, not photoreal) · DENSITY 6 · LIFE 7
```

## Technique

- No engine and no libraries. Hand-written WebGL2 (works on every phone) and Web Audio, bundled
  into one `index.html`. Size is the headline, so three.js (about 500 KB) was not worth it.
- Zero downloaded assets. Every mesh is built at load from flat "cut sheets" and folds; the paper
  grain, fibres and pale cut edges are one fragment shader; footprints live in a track map that
  the ground shader embosses; every sound is oscillators and filtered noise.
- One sun drives the key light, shadow map, sky glow, fog tint and the paper sun disc. Dawn and
  sunrise are two keyframes of the same set of numbers.

## References

25 freely licensed photos in `refs/` (not committed), sources in `refs/SOURCES.md`.
Targets taken from them before building:

1. Cut edges are a paler line, never a dark outline (`house-04`, `diorama-02`).
2. Hand-cut edges wobble; nothing is perfectly straight or symmetric (`cutout-02`).
3. A fold is a clear tone step between two flat planes, with a bright ridge (`diorama-03`).
4. Crumpled paper is flat facets with a bright and a dark side to each ridge (`paper-02`, `paper-03`).
5. Layers throw a tight, tinted shadow that hugs the upper layer's edge (`diorama-02`).
6. Paper-village snow is a thick sheet with a scalloped or drip edge over the eave (`house-02`, `cutout-04`).
7. Lit windows are the brightest, most saturated thing in frame and spill very little (`cutout-04`, `house-05`).
8. Snow shadow is blue to blue-violet, never grey (`street-01`, `street-06`).
9. Morning sky runs yellow-orange at the horizon, through peach, to pale blue (`street-03`, `street-01`).
10. Warm lights are small against a wide field of cool snow (`street-01`).

## Build log

- **Renderer, town, light.** First frame already read as a paper town. Fibres were too fine to
  see from the game camera (sub-pixel), so they were resized to about two pixels thick.
- **Kid, dog, game loop.** Cut-edge lines were far too heavy on small parts (the coat looked
  striped); edges on characters are now a third as wide.
- **Play-test bot** (`tools/play.mjs`) plays title to end card with real key/mouse events and
  real multi-touch. Both the 1280x720 desktop run and the 390x844 phone run pass.
- **Own pass against the references before any critic:** warm band at the horizon, a layered
  paper sun, darker pines, a tight shadow under every roof-snow scallop, a bluer glossier pond,
  rounder layered clouds, larger hint and end-card type.

## Critic rounds

### Round 1

Critic verdict: **7 major, 8 minor.** The full loop ran clean on desktop, phone portrait and phone
landscape; every complaint was about paper, light and feedback.

| # | Sev | What the critic saw | What changed |
|---|---|---|---|
| 1 | major | Reads as low-poly 3D with white wireframe; fibres are a diagonal hatch (`paper-01`, `house-04`) | Pale line now only on real cut edges and a third as wide; folds are just a tone step. Fibres rewritten: short, curved, three directions, plus pulp flecks and a little relief |
| 2 | major | Lit windows do not glow (`cutout-04`, `house-05`) | Amber panes with curtains, far stronger emission, a real warm light on porch and snow per house, warmer halos. Unlit panes are dusky blue |
| 3 | major | "The dawn has no dawn"; sun is a fuzzy blob off in a corner (`street-01`, `street-03`) | Blue hour is now properly blue and darker, with an orange-pink band at the horizon. Sunrise is its own keyframe. The ending camera looks along the sun's line so the paper sun comes up over the hill behind the snowman, on wide and tall screens |
| 4 | major | You cannot see the snowball you roll; thrown ball and burst too small | Camera swings over one shoulder while rolling and the ball is held further out. Thrown ball is bigger, sheds flakes in flight, bursts into 30 larger flakes |
| 5 | major | Snowflakes look like loading spinners (`cutout-02`) | New six-armed cut-paper flake with barbs, bigger, 20% more of them, kept close to the camera |
| 6 | major | Legs and boots turn solid white late in the game | Stuck snow is capped and patchy: thick at the sole, speckled higher up |
| 7 | major | Phone: empty lower half in portrait, banners eat landscape, stale hints | Camera aims above the kid on tall screens; hints are shorter, vanish the instant you do the thing, and sit at the bottom in landscape |
| 8 | minor | End card covers the snowman | Card sits in the lower part of the screen |
| 9 | minor | Title hard to read on pale sky | Darker second sheet behind the letters; subtitle on a paper strip |
| 10 | minor | Pickets grey, no snow caps (`street-06`) | Whiter, thicker pickets, each with a dab of snow |
| 11 | minor | Houses are tidy toys, thin roof snow (`house-02`) | Every house stands on a card base; roof snow is two stacked scalloped sheets |
| 12 | minor | Drift contours read as pencil lines (`diorama-02`) | Each layer has a pale lip and a tight tinted shadow underneath |
| 13 | minor | Stray strip in the hilltop tree | Rolled trunk plus three cut-outs instead of two crossed ones |
| 14 | minor | Stiff walk | Hips twist, head counters, bigger bob, wider arm swing |
| 15 | minor | Walk hint lingers | Same fix as the stale hints |

Also fixed after the play-test bot caught it: pushing the stick backwards used to drop the snowball
without saying so. Letting go is now the same button as packing ("let go" on phones).

### Round 2

Critic verdict (a fresh critic, not shown round 1): **4 major, 9 minor.** All play-throughs passed.

| # | Sev | What the critic saw | What changed |
|---|---|---|---|
| 1 | major | Pond is "glitchy static" up close and vanishes at sunrise; no cut edge | The fibre relief was feeding the reflection. The pond is now a clean blue glossy sheet tucked under a cut lip of snow that shadows the ice; crisper bank |
| 2 | major | End card covers the snowman on desktop and landscape | On wide screens the card sits bottom-left and the ending camera tilts down so the scene is above it; compact card on landscape phones |
| 3 | major | Grain is long looping pen lines and blotches, "scratched ice", not paper (`paper-01`) | Fibres rewritten again: one short straight fibre per cell at a random angle, some pale and some dark, plus fine pulp grain and rare flecks. Relief removed (it also caused the stair-stepping at distance) |
| 4 | major | Sunrise is washed out, sun is a lemon disc, no warm/cool contrast (`street-02`, `street-03`) | Hot orange key light against blue fill, deeper sky, orange-pink horizon band, orange-gold card sun on a paler disc, darker fog |
| 5 | minor | Phone ending shows no town | The ending camera watches the windows come on, then pans to the hill for the sun |
| 6 | minor | Lit windows are a flat fill | Panes are hottest in the middle and amber at the frame |
| 7 | minor | Fence reads as frosted stone | Slim posts with round snow caps, a blob of snow on every picket, warmer white |
| 8 | minor | Kid looks bald from behind | Hair round the back and sides, cut in a fringe |
| 9 | minor | Dog and boots have wood grain | Gone with the old fibre pattern |
| 10 | minor | One clip-art snowflake | Each flake is cut differently (spoke width, barbs, lacy hexagon plate, tips) and is lit as white paper |
| 11 | minor | Dark slits between clapboards | A solid sheet behind the boards, so the gap is a shadow, not a hole |
| 12 | minor | Blue-hour shadows cobalt and razor sharp | Weaker key before sunrise and a wider, nine-tap soft shadow that tightens as the sun comes up |
| 13 | minor | Burst fades instead of settling; hat goes tan; smoke faint; kid tips over when starting; pines identical; empty lower screen on phones | Flakes now land and lie on the snow for a few seconds; rim light respects the paper colour; darker, wider smoke curls; lean halved; pines vary in tiers, girth and height; portrait camera sits closer and aims higher |

Measured after this round (RTX 4060, whole frame including GPU finish): 0.7 ms at 1920x1080,
1.3 ms at 2560x1440, 0.4 ms at a phone's 780x1688. The play-test now also asserts that the audio
context is running and that the loudest sample is audible and below clipping (0.36 to 0.41).

### Round 3

Critic verdict (fresh critic again): **1 major, 10 minor.** "It reads as a handmade paper diorama
within a second."

| # | Sev | What the critic saw | What changed |
|---|---|---|---|
| 1 | major | The streetlamp gets between the camera and the snowman at the best moments | Lamp moved to the yellow house's gate, off every sight line to the snowman; and the camera now steps round any tree or post that comes between it and the kid |
| 2 | minor | Snowball burst almost invisible from the play camera | Soft flash at the hit, 40 bigger flakes, a deeper dent in the snow |
| 3 | minor | A freshly packed snowball is hidden by the kid | It is packed to one side of you, pops, and twinkles until you take it |
| 4 | minor | Pond is the least paper-like surface; ignores the warm sky | Reflects the true sky colour, has paper grain again (without the relief that caused the static), tighter shadow under the snow lip, calmer blue |
| 5 | minor | Clapboards poke through the doors | Doors, panes and frames stand further off the wall |
| 6 | minor | Trim casts nothing on the wall; grain shows square specks | Every window, door and attic light has a dark offset sheet behind it as a glued-on shadow; flecks are soft and irregular |
| 7 | minor | Lit panes are flat yellow up close | Glow is mottled like lit paper |
| 8 | minor | Every snowflake is the same stamp (`cutout-02`) | Three families (barbed spokes, snipped hexagon doily, six petals), each with arms of slightly different lengths |
| 9 | minor | Side-to-side rock depends on frame rate | Real bug: sway and head turn were fed back into themselves each frame. Now computed from the gait phase, identical at any refresh rate |
| 10 | minor | Ending: lamp behind the snowman, pines over half the sun, item strip still showing | Lamp moved, sun finishes 2 degrees higher, item strip fades out for the ending |
| 11 | minor | Stick icon looked faded once (unconfirmed) | Not reproduced; it is the 0.3 s colour fade caught mid-way by the screenshot |

### Round 4

Critic verdict (fresh critic): **1 major, 8 minor.**

| # | Sev | What the critic saw | What changed |
|---|---|---|---|
| 1 | major | The kid blocks the view every time a snowball is placed; from the other side the snowman hides the kid | Near the snowman the camera stands off to one side and aims between the two of you; when a ball goes on it swings there firmly and holds for a few seconds. Checked on all three screen sizes |
| 2 | minor | The rolled ball slips behind the kid when steering | The rolling camera follows the kid's heading and crosses to the other shoulder when a turn would hide the ball. Weaving test: ball directly behind the kid in 7 of 60 samples (the crossings), down from most of them |
| 3 | minor | "Windows light up" undersells the town waking; portrait leaves the snowman out | The ending is now two shots: first from the south with the snowman in front of three houses as their windows come on (a slow pan on tall screens), then a glide round to the sunrise over the hill |
| 4 | minor | Lit windows lemon yellow at dawn; door pane a flat sticky note | Glow is normalised against exposure so it stays amber at any time of day; door and attic panes get the hot middle too |
| 5 | minor | Near flakes are hexagon plates with small holes (`cutout-02`) | Doily flakes get deep notches between the arms, fish-tail tips and more holes |
| 6 | minor | Pond dull grey-lavender at sunrise, no sheen | It keeps its icy blue under warm light, carries more of the sky, and has a broad sun sheen |
| 7 | minor | Face parts float off the head from the side | Eyes and cheeks are tilted to lie on the curve of the face |
| 8 | minor | Tree-trunk shadow is a ruler line at dawn; far layer edges break into dashes | Shadows before sunrise are faint as well as soft; layer edges fade with distance |
| 9 | minor | Camera can back into a pine; two-line hints on landscape phones; boxy burst flash; snowman rests on a point | Camera pulls in for tree boughs as well as walls; hints shortened to one line; rounder flash; the snowman sits deeper in a darker dent |

### Round 5 (last of the loop)

Critic verdict (fresh critic): **0 major, 10 minor.** "No major issues... the final held frame is excellent."
The loop ended here. The minors worth doing were still fixed afterwards:

| Sev | What the critic saw | What changed |
|---|---|---|
| minor | Phone ending pan framed for widescreen; heroes leave the frame | First ending shot on tall screens is closer and pans less, so the snowman stays in view while the houses light |
| minor | Slits at the roof edges; porch-roof snow a messy stack | Scallops overlap the sheet they hang from; one clean sheet of snow on porch roofs |
| minor | Burst opens with a glow blob; ball in flight hard to see | Fainter flash, bigger snowball |
| minor | Near-camera flakes can be as big as the kid | Flakes shrink away as they near the lens |
| minor | Door plainer than the windows | Sunk panels, amber pane |
| minor | Tracker strip small on desktop, unfound icons nearly invisible | Larger strip, darker unfound icons |
| left | Pond the least paper-like surface; big walls perfectly flat; small ball hidden when pushed dead ahead | Left as they are: the pond is meant to read as a glossy sheet, and warping walls is beyond a realism-4 diorama |

## After the loop: additions from playtesting

Asked for after the user played it. Everything else was left as it was.

- **Mouse lock.** Clicking the game locks the mouse and it turns the camera freely; Esc releases it.
  A small tag says "click to lock mouse, Esc to release" until it is locked (and for a few seconds
  after). Dragging still works when the mouse is not locked. Phone controls are unchanged.
- **Aiming.** Hold right-click: red paper beads trace the arc from the kid's hand, and a paper ring
  lies on the snow where the snowball will land. It is recomputed every frame. Release, or
  left-click, to throw. A snowball's flight is now one closed-form arc, and the same function draws
  the preview, so they cannot differ: the play-test measures the landing 0.0 cm from the ring.
  Without aiming, left-click throws at a small crosshair in the middle of the screen. On phones a
  **throw** button does the same: hold, drag to move the ring, let go.
- **Camera.** After the camera is placed each frame, the kid's feet and hat are projected; if either
  would leave the screen the view is tipped until both fit. The camera no longer squeezes in for
  posts and the mailbox, only for walls and tree boughs. The play-test samples it throughout:
  whole on screen in every sampled frame on all three sizes. The title shot now includes the kid
  and the dog, and in the ending the kid walks to a mark beside the snowman.
- **The yellow house.** Its porch can be walked on and the front door is a real hinged door over a
  doorway cut in the wall: it swings open as you come up the steps. Through it is a paper-theatre
  room seen from where its fourth wall would be: fireplace with paper flames and flickering light,
  armchair, rug, a mug of cocoa that steams, bunting, a lamp, and the snowman's hat on a peg (the
  hat pickup moved here). The dog comes in and sits by the fire. You leave by the same door.
- **Sledding.** A paper sled waits at the top of the hill. E (or a tap on it, or the button) gets
  you on; it slides under gravity along the real slope, steers left and right, sprays flakes,
  presses two runner tracks into the snow, and the dog tears after it. When it has all but stopped
  you step off and the sled stays where it is.

Measured on the RTX 4060 with all of this in: 0.8 ms per frame at 1920x1080 (0.9 ms at sunrise
with birds), 1.6 ms at 2560x1440, 0.5 ms at a phone's 780x1688. In a visible vsynced 1080p window
over 12 s of play: 200 fps, median 5.0 ms, worst 5.2 ms, 0 of 2400 frames over the 16.7 ms budget.
(An earlier run showed stray 1000 ms frames; those were Chrome throttling the covered test window,
confirmed by turning that throttling off.)

### Critic pass on the additions

One pass by a fresh critic at desktop and phone sizes (two earlier attempts died on server overload
before reporting, so this was the third launch). Verdict: **4 major, 5 minor**, all in the new
features. All fixed, then re-tested on all three sizes.

| Sev | What the critic saw | What changed |
|---|---|---|
| major | One phone run reset to the title when "ride" was tapped; all progress lost | Found the cause: the hidden end card's "start over" button was still tappable, and on a portrait phone it lies under the action button. This had been live since the card moved to the bottom of the screen. The hidden card is now `visibility:hidden` with its buttons inert, and the play-test asserts that a tap there reaches the game |
| major | While sledding, the carried hat, sticks and carrot fly through the air ahead of you | They rode stacked on the back of the sled (later: carried things are not drawn in the world at all, see the aiming rework) |
| major | Desktop: the aim arc is squashed into a stack of dots above the hat; ring hard to see | While you hold aim the camera steps to one side, rises and pulls back, so the kid stands left of the crosshair and the arc reads as a curve; bigger beads, wider ring. (The landing was already exact) |
| major | Phone portrait: the room is badly framed, left side and hat peg cut off | The room is now a dolls' house with its front taken off: gable, lit attic window and smoking chimney above, card base and blue-hour snow around it. On tall screens the camera stands back so the whole house fits |
| minor | Free-standing door frame in the middle of the floor | The way out is a doorway in the right-hand wall, door standing open, morning light beyond |
| minor | Flat brown around the room; mug tiny | See the dolls' house above; the mug is half as big again |
| minor | Lock hint wording wrong once locked | It reads "Esc to release the mouse" for a few seconds after locking, then goes |
| minor | Crosshair sits on the kid's hat | With the mouse locked the camera looks a little past the kid's shoulder, so the crosshair is clear |
| minor | "tap the sled" hint vs "ride" button | The hint says "tap ride to get on the sled" |

Found on the way, from the critic's own screenshots: with the mouse locked the camera no longer
drifts by itself, so walking up to a wall with the camera on the far side left it inside the house.
The camera now looks for the nearest side with room and swings there. Checked by walking up to the
yellow house's door from four camera directions.

Final checks on this build, RTX 4060: all three play-tests pass (desktop 1280x720, phone 390x844,
phone 844x390), each covering mouse lock, Esc and drag fallback, crosshair throw, aimed throw
landing 0.0 cm from the ring, three snowballs, the house and the hat, both sticks, the sled, the
ending and the end card, with the kid whole on screen in every sampled frame and sound audible
and unclipped.

### Aiming rework (second playtest note)

The note: aiming was still not right, especially far away. What changed:

- **Where it lands.** The landing spot is whatever the crosshair points at: a ray from the camera is
  marched until it meets the snow, a house (walls, gable roof, porch roof), a pine, a bare trunk or
  the snowman. The throw is then solved for that point: flight time grows with distance
  (0.42 s + 0.052 s per metre), and the launch speed follows from it, so strength adjusts by itself.
- **Range.** 30 m. Past that the spot is pulled back along the same direction to 30 m and the ring
  is drawn faded.
- **Things in the way.** The arc itself is walked in small steps against the same solids and ends at
  the first one it meets, with the ring stood upright on that thing, facing the kid.
- **Exactness.** Preview and flight use one function of time. On release the game throws the arc
  object that was drawn in the last frame; it is not worked out a second time.
- **Seeing it.** Beads and ring grow with distance from the camera so they keep their size on screen.
  A far ring on flat snow is propped up towards the camera, because lying flat it shrank to a sliver.
  On phones the camera turns to look along the throw while the thumb aims, and lifts for far spots,
  so the ring stays on screen.
- **Camera while aiming.** With the mouse locked the camera no longer swings round trees or away from
  walls by itself while you aim: that was dragging the crosshair off the target.
- **Carried things.** Carrot, sticks and hat are no longer drawn in the world once picked up; they
  show in the top bar and fly out of the kid's hands onto the snowman at the end.

Tested with `tools/aim.mjs` (real mouse and touch events, RTX 4060): short (2.5 m), medium (9.4 m),
long (23.3 m), beyond range (ring stops at 29.9 m, faded), at the blue house, at a pine, at the
snowman, and at open snow with a pine in the way, on desktop 1280x720 and phone 390x844. 16 of 16:
the arc ends where the case says it should, the ring is on screen, and the snowball lands 0.0 cm
from the end of the arc. Screenshots: `.check/aim-<size>-<case>.png`. The three full play-throughs
(desktop, phone, phone landscape) pass on the same build; frame cost 0.9 to 1.1 ms at 1080p.
