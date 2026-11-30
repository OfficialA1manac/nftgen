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
