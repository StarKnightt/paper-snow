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

