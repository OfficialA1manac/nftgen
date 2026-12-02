# TODO

- [x] Restore missing `packages/core/src/vault/*` (gitignore matched it); anchor ignores to root
- [x] Full-body rig with IK + 12 action clips + effects; key-pose stills
- [x] GIF banding fix (rgb565); thumbnails = key pose
- [x] Ship: block private/placeholder URIs before deploy; post-mint image fetch check
- [x] Append-only vault publishing
- [x] NaaNime-FlareResolve: stick-fight scene engine + 11 original scenes x 2 editions (22 tokens)
- [x] Review build (1080p MP4 / 768 GIF) sent to user
- [ ] Apply user's review notes
- [ ] Final build: 2160 MP4, 1024 GIF, 4096 still (~80 min on 2 cores)
- [ ] Recipient address from user
- [ ] Host (GitHub Pages / Pinata), Coston2 dry run → verify in wallet → Flare
- [ ] Decide fix for Flare genesis broken images

## Review
- Root cause of "not visible in wallet": published metadata pointing at localhost (Coston2 genesis v1) and at a force-overwritten branch (Flare genesis).

## HD upgrade — Kurogane Rai v2
- [x] scripts/upscale.py: NumPy Real-ESRGAN anime_6B x4 (848x1264 -> 3392x5056)
- [x] animate-art.py: resolution-independent, precomputed distance field, padded canvas, multiprocess, H.264 level auto
- [x] Render 2160x2160 @ 60fps, 4s loop; wallet GIF 800px @ 15fps; 4096 still
- [ ] Apply the same pipeline to the remaining fighters once their art is provided

## Tap-to-power interactive
- [x] scripts/export-interactive.py + scripts/web/power-player.html (WebGL, self-contained)
- [x] Verified headless Chrome: idle glow -> tap surge -> holds -> tap -> idle; no console errors
- [x] animate-art.py --idle so GIF/MP4/still share the light resting glow
- [ ] flare-resolve.js: switch animation_url to the HTML once all characters use the art pipeline (keep MP4 in properties.files)

## Kurogane Rai v3 (NaaNime #001)
- [x] Navy cloud bandana + knot + fluttering tails (art-edits/kurogane_v3_bandana.py), flutter map in renderer + WebGL player
- [x] v3 interactive HTML, 4K60 MP4, wallet GIF, 4096 still
- [x] Metadata draft: collections/naanime/characters/001-kurogane-rai.json
- [ ] Creator answers: wallet, editions/rarity, contract, royalties, links -> finalize metadata + contractURI
- [ ] Deploy (creator-signed), pin to IPFS, mint, verify live on explorer + marketplace
- [x] Bandana tied under the hair (locks fall over it); black star pupils repainted at x4 (kurogane_v3_eyes.py)
- [x] Quality: ring eye-glow (stars stay visible), 2-octave flame noise, sharpen pass, closer framing (--frame-scale 1.6), crf 14, GIF 900px@24
- [x] apps/launch: wallet-connect launch page (deploy / release / live check / owner tools), self-contained build
- [x] scripts/naanime-release.py: metadata + collection.json builder
- [x] E2E on local chain (chain 114): connect -> deploy -> release #001 -> live check all green

## Visibility backtest (Dec 2026)
- [x] Final data: Rai (GateKeeper) + Sora (Wonderer) metadata, Sora lore, release.json with both releases
- [x] Release media: html, 4K mp4, 1080p mp4 (level 4.1), wallet GIF, 2048 + 4096 stills, banner
- [x] Local chain deploy through the launch page; #001 + #002 released (tokens 1-6)
- [x] scripts/verify-nft.mjs: 160/160 pass (chain standards, metadata, hosting, wallet thumbnails, sandboxed iframe + real taps, video playback, no-WebGL fallback)
- [x] Token titles = nicknames: "The Fool (n/3)", "The Wonderer (n/3)"; real names kept in Character trait, description, lore
- [x] Founder wallet 0x78993B71051de91C2D2595BC3475F07748927dc0; royalty 7% (700 bps); launch page refuses any other deployer
- [x] Free public hosting: GitHub Pages (gh-pages branch) + searchable site (index, character pages, sitemap, robots, OpenGraph, JSON-LD)
- [x] verify-nft --production --map (exact publish tree served locally): 160/160 pass, founder owner, 7% royalty
- [ ] Confirm Pages is live at https://officiala1manac.github.io/nftgen/ (Settings > Pages > gh-pages / root if not auto-enabled)
- [ ] Coston2 deploy from founder wallet via /launch/ -> verify-nft --production against live -> Flare mainnet -> add contract to release.json + site
