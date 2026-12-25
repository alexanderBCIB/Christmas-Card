# Christmas Card — Designer Brief (moonlit sky and garland)

This is a technical overview for the designer who works on the top scene and the card decoration. It says how the page is built, how the motion works, and what is easy or hard to change.

## 1. The system at a glance

- The card is a plain static web page. There is no framework, no build step, and no bundler.
- Three files hold the page:
  - `public/index.html` — markup, the family photo, the photo gallery and the reply form.
  - `public/styles.css` — layout, colors, panels, reveal motion.
  - `public/card.js` — the two canvases (moonlit sky scene, card garland), the photo gallery and the reply form.
- The site runs on Railway. A push to `main` on GitHub deploys it.
- Local preview: `ADMIN_PASSWORD=localdev PORT=3000 node server.js`, then open `http://127.0.0.1:3000`.

## 2. How animation is done

There are two motion tools now:

1. **Canvas 2D drawing** in `card.js`. Every frame is a pure function of time `t` in seconds. A `requestAnimationFrame` loop redraws at about 30 frames per second.
2. **CSS `@keyframes`** for the page panels: the reveal rise, the year shine, the script glow and the card light sweep.

Not used: GIFs, video, sprite sheets, Lottie, Web Animations API, SMIL (`<animate>`), WebGL/3D.

## 3. The layering

| Layer | What it is | z-index |
| --- | --- | --- |
| body | Night gradient fallback | — |
| `#sky.sky` | Fixed full-screen canvas: sky, stars, aurora curtains, full moon, Santa team, gold dust, village and snow | 0 |
| `main` | Card, gallery, reply panel | 2 |
| `.card .garland` | Small canvas inside the top of the card: garland, lights and glass baubles | 1 (inside the card) |

The old SVG art, `.aurora`, `.village`, `#snow` and `#trail` layers are removed. The family photo frame stays at the top of the card.

## 4. Palette

- Night sky base: `#020818` to `#152a48` gradient
- Aurora emerald: `#3dffa0`, teal: `#1ec8be`, violet: `#9660f0`
- Gold: `#f7cf7c`, light `#ffe7b3`, deep `#d9a441`, rim light `#ffd68c`
- Cream: `#fff8ea`
- Silhouette: `#0b0f1f`, Santa red: `#7a1626`

## 5. The moonlit sky scene

File: `public/card.js`, the `moonlitSky` block. Canvas: `<canvas id="sky" class="sky" role="img">`.

- One 15 s loop. The team flies in a lead path from `X0` to `X1` that slows near the middle, so the team hangs over the moon as it crosses.
- Beats: 0–2 s enters from the left, 2–6 s climbs toward the moon, 6–10 s crosses the full moon, 10–12 s recedes to the right, 12–15 s rest (no team, no dust).
- Layers drawn each frame, back to front: sky gradient and 260 twinkling stars, four aurora curtains including a magenta-tinted one (low-res offscreen canvas, blurred glow pass, `screen` blend), full moon at `MX=780, MY=212, MR=118` with halo and craters, gold dust trail from the runners, silhouette team (four reindeer, golden rim, reins, sleigh, red coat, one red nose, lantern light), village, snow, paper grain.
- The aurora brightens and ripples near the team while it is visible (`wake`).
- **Village**: the static base (snowy mountains, hill, tall framing pines, houses with snow roofs and eave lights, snow ground with warm light pools) is cached once per resize in an offscreen canvas. Each frame only the windows and their warm glow are drawn. A window lights when the sleigh has passed its screen x, then fades at the end of the loop. The village layer is 1440 wide and runs from local y = -600 (mountain peaks) to +12 (below the bottom edge).

### Screen mapping (important)

- `S = max(vw / 1440, 0.42)` is the world scale. On wide screens the full 1440-wide scene is used. On phones the scene zooms in on the moon (`S = 0.42`, moon about 50 px radius) and crops the sides.
- `OX = vw * 0.542 - 780 * S` keeps the moon at 54.2% of the screen width.
- World x maps to screen x with `OX + x * S`; world y maps to screen y with `y * S`.
- The village is drawn in local coordinates (1440 wide, y = 0 at the viewport bottom, negative values up) and mapped with `x * vw / 1440` and `y * VS`, where `VS = clamp(vw / 1440, 0.5, 1.2)`. So the village always sits on the bottom edge and the two clusters sit at the left and right edges, like the concept.
- Flight bounds: `X0 = worldLeft - 100`, `X1 = worldRight + 640`, so the team enters and exits fully on every screen width.

## 6. Card garland and glass cabin ornaments

**Garland canvas:** `public/card.js`, the `garland` block. Canvas `<canvas class="garland" id="garland">` inside `.card`.

- Uses canonical card coordinates (card panel 650 wide, x 395..1045, y 450..600, matching the concept) and scales the canvas to the real card width.
- Static parts (2600 evergreen needles, snow dust specks) are cached in an offscreen canvas per resize.
- Each frame draws the needle layer and 19 warm garland lights that pulse.
- CSS sizes the canvas as `aspect-ratio: 650 / 150` across the top of the card.

**Large ornaments:** in `public/index.html`, inside `<div class="orn-row">` near the top of `.card`. Three inline SVG glass globes, each `viewBox="0 0 160 212"` with class `.orn-globe`:

- Each globe is a clear glass sphere on a wooden base with metal feet, hung on twine from the garland (`--x`, `--drop`, `--dur`, `--delay` set inline).
- Inside each globe is a detailed wooden cabin with a snowy roof, glowing mullioned windows, an open warm door, chimney smoke, a tiny pine, and small elves. Ornament A has an elf waving in the door, an elf with a gift, and an elf peeking from the window. Ornament B is a two-storey cabin with an elf at the upper window, an elf with a swinging lantern, and an elf walking with a gift. Ornament C has a side shed, a wreath, an elf in the door, an elf peeking, and an elf sweeping with a broom.
- Shared gradients live in `.orn-defs` (ids start with `og-`). Each globe has its own clip paths (`oc-a`, `oc-b`, `oc-c`) so the interior stays inside the glass.
- Each globe also has a small elf dancing on the roof (`.elf-dance`) and six twinkling fairy lights on the roof edge (`.bulb`).
- Motion inside the globes is CSS only: elves wave (`.elf-arm`), hop (`.elf-bob`), peek (`.elf-peek`), walk (`.elf-walk`), dance (`.elf-dance`), sweep a broom (`.elf-sweep`), swing a lantern (`.elf-lantern`), windows flicker (`.window-flicker`), roof lights twinkle (`.bulb`), chimney smoke rises (`.smoke-puff`), and light flecks fall (`.globe-fleck`). The globe itself swings `±2°` (`.orn-globe`).
- CSS variable `--orn-w: clamp(64px, 16vw, 104px)` on `.card` sets the ornament width. Card top padding is `calc(var(--orn-w) * 1.34 + 22px)` so the ornaments hang above the photo.

## 7. What the designer can change easily

- Swap colors or shape in the sky scene: edit the drawing functions in `card.js`.
- Retime the flight: change `FLY` and `LOOP`, or the `leadX` easing.
- Change the moon position or size: `MX`, `MY`, `MR` (screen mapping uses them).
- Change the village: the `houses` table `[x, width, height, roofHeight]` in local 1440-wide coordinates, plus the `pine` calls.
- Change ornaments: edit the three `.orn-globe` SVGs in `public/index.html`, their `--x` / `--drop` positions, and the matching keyframes in `styles.css`.
- Change the card panel: `.card` in `styles.css` (padding, border, background, blur).

## 8. Limits to know

- **Reduced motion:** when the device asks for less motion, both canvases render one still frame at `t = 6.2 s` (team across the moon) and stop their loops. CSS animations are switched off in the reduced-motion block at the bottom of `styles.css`.
- **Performance:** the sky redraws at ~30 fps. The aurora pass is the heaviest part (one column per 3 px × 3 curtains). The village base and garland needles are cached. Keep new per-frame drawing light.
- **Phones:** the scene zooms in around the moon; `main` top padding has a phone rule (`max-width: 620px`) so the card starts below the sky.
- **Text/fonts:** "Merry Christmas" stays HTML text, not canvas text, so it remains selectable and sharp. Fonts: Great Vibes and Cormorant Garamond from Google Fonts.
- **Assets:** the family photo is a fixed file, `public/images/family.jpg`; gallery photos are stored in the database and uploaded through `/admin`.

## 9. Current state

- The moonlit sky concept is incorporated. Earlier top-section work (SVG Santa, aurora ribbons, 22 s loop, 10-ornament row) is replaced.
- No new libraries or external animation tools were added.
