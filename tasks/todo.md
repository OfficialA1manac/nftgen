# TODO

- [x] Restore missing `packages/core/src/vault/*` (gitignore matched it); anchor ignores to root
- [x] Full-body rig with IK + 12 action clips + effects; key-pose stills
- [x] GIF banding fix (rgb565); thumbnails = key pose
- [x] Ship: block private/placeholder URIs before deploy; post-mint image fetch check
- [x] Append-only vault publishing
- [ ] Custom cast from user's character context (names, looks, elements, count)
- [ ] Generate collection, visual QA every token, rarity report
- [ ] Host (GitHub Pages / Pinata), Coston2 dry run → verify in wallet → Flare
- [ ] Decide fix for Flare genesis broken images

## Review
- Root cause of "not visible in wallet": published metadata pointing at localhost (Coston2 genesis v1) and at a force-overwritten branch (Flare genesis).
