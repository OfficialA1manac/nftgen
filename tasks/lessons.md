# Lessons

1. **Unanchored .gitignore dirs match source dirs.** `vault/` ignored `packages/core/src/vault/`. Anchor build-output ignores with a leading `/`. Check `git ls-files` for every import target after adding ignores.
2. **Never trust "image loads" without fetching the image.** tokenURI JSON can resolve while `image` 404s or points at localhost. Validate image URLs are public before deploy and fetch them after mint.
3. **Never force-push a published asset branch.** Live tokens point at it. Publishing must be append-only.
4. **Joint objects vs points.** `prev.x` on a joint map is undefined → NaN silently kills skirts/hair. Scan rendered SVG for `NaN|undefined` in tests.
5. **`css()` takes colour objects, not hex strings.**
6. **Judge motion at output size.** 18 units of travel in a 1000-unit canvas is ~9px in a 512 GIF — reads as still. Tests assert >25 units of joint travel per action.
7. **resvg 2.6 aborts the process (not a catchable error)** on empty filtered/opacity groups and off-canvas leaves with `opacity`. Always rasterise through `sanitizeSvg`; stress-test every frame of every scene before long renders.
8. **Never key a still on a flash frame.** Thumbnails at impact/flash moments read washed out — pick the beat just before.
9. **Names can leak IP even when the guard passes** (surnames, technique titles like "Upper Moon"). Review generated names by hand.

- Raster animation at 4K: never recompute distance transforms per frame at full res; precompute the silhouette distance field once (half res) and warp it with the same displacement as the art. Pad the cut-out canvas or the aura gets clipped flat at the art's border.
- No torch available: Real-ESRGAN anime_6B runs in pure NumPy (scripts/upscale.py, im2col + BLAS, tiled) ~20 min for 848x1264 -> x4 on 2 cores.
- Interactivity (tap/toggle) can't live in a video; use an HTML animation_url rendered live (WebGL) and keep GIF/MP4 as the image/fallback. Self-contained data URIs avoid relative-path breakage on gateways.
- Small details (eye symbols) vanish at thumbnail size in full-body framing; frame closer and keep additive glows off the symbol (ring the iris instead of covering it).
- "Hair over accessory": paint the accessory, then re-lay hair clumps sampled from the hair just above it, with lineart + cast shadow.
- Creator credit = the wallet that signs the deploy. Never route through a key held elsewhere; give the creator a wallet-connect page.
- Hair over an accessory: reveal the ORIGINAL hair (pre-edit pixels) along a jagged hairline instead of drawing new locks; drawn locks read as teeth/icicles. Cover the accessory's own outline under the hair.
- Soft edges at 4K came from a low-res matte scaled up. Snap the matte to the high-res art's line work (refine a narrow band around the coarse edge), ~1 px AA only.
- Glow streaks from both eyes must point outward, never across the face.
- Portrait phones: fill the height in the HTML player (figure ~1.6 squares tall), trim the sides.
- After a hair recolour, check the bangs at x4 for leftover original strands (dark tips, skin-coloured tips) — inpaint strands with skin, convert strand clusters to hair; never repaint whole zones flat.
- Verify hair recolours with a leftover map: original hair mask (from the unedited art) AND current-dark, below the accessory. Only brows/lids/lineart may remain red.
- When recoloured hair keeps showing torn edges, stop patching pixels: clear the area to skin and redraw the fringe as clean vector locks (wide, overlapping, roots inside the hair mass, outline suppressed at the roots).
- Layered edits on a low-res source always show seams. Start every character from ONE coherent generated image; only allowed edit is the eye repaint (contained to the eye opening).
- White hair/shirt on a white background: never plain flood fill. make-matte.py closes outline gaps, seeds enclosed background (leg gap), cuts floor shadow; binary mattes are used as-is and edge snapping may only REMOVE pixels.
- QA before delivery: full-size crops of head, hands, coat edges, feet + phone idle/powered screenshots; count stray pixels (rim check) rather than eyeballing.
- Generated art with painted props/glow: split it (split-props.py) into character + prop sprites instead of animating the flat image; classify by colour (white, cream wash, yellow glow, prop red) and keep the component at seed points. Shaded skin can look like red-brown props: require high saturation + lower value for props.
- Videos for interactive pieces: capture the real WebGL page frame-by-frame (capture-video.mjs, ?capture=1) so the video matches the tap experience exactly.
- Headless tap tests at high DPR on CPU rendering can exceed the double-tap window; test logic at DPR 1, real devices use OS input timestamps.
- Two-pass upscale (x4 -> half -> x4) + ink-lines.py gives the cleanest result for small generated sources; check a before/after crop at the same spot.

- Never store a collection's NFT data or published site inside the generator repo. Tools take an explicit --collection path and refuse to write into their own tree; the collection has its own repo and Pages site.
- Full-body rule: every NaaNime character is shown head to feet in every state. Export with --full-body (caps the power-up punch-in and keeps head and feet in frame); never --frame-scale > 1 for collection media.
