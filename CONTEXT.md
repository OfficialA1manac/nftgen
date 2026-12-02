# CONTEXT — NaAnime nftgen

## Architecture
- `packages/core` — generation. `art/rig.js` (full-body skeleton, 2-bone IK, costumes, secondary cloth/hair), `art/actions.js` (12 looping action clips, IK-target keyframes), `art/fx.js` (joint-anchored effects), `art/scene.js` (frame composition), portrait art (`face.js`, `hair.js`, `outfit.js` headwear/eyewear) mounted on the neck at `HEAD_K`.
- `render/animate.js` — GIF (rgb565 global palette, 8-sample quantise), APNG; stills use `stillPhase()` = action key pose.
- `vault/` — content-addressed hosting. setId = sha256(sorted `rel:hash\n`). `publishGit` is append-only (fetch published branch, layer export, refuse deletions, never force).
- `contracts` — `ship.js` pipeline: hosting → preflight → pin → **public-URI guard** → publish → deploy → verify → uris → mint → freeze → check (fetches tokenURI JSON **and image**).

## Key decisions
- Every token has an Action (trait "Action"); animated = full loop, static = key pose.
- Wallet `image` = animated GIF (broadest wallet support), `animation_url` = same GIF, `still_image` = key-pose PNG.
- Host on GitHub Pages (correct MIME, CDN) or IPFS/Pinata — not raw.githubusercontent.

## State (2026-11-30)
- Vault source restored (was gitignored). Rig + actions + fx shipped. 37/37 tests.
- Flare genesis (0x7B2e…05c3, 2 tokens): metadata `image` points at `MagicWebb/naanime-vault` → 404. Needs restore of that path or setBaseURI to fixed metadata.
- Coston2 genesis resolves on `nftgen/vault`.
- NaaNime-FlareResolve (22 tokens = 11 scenes x 2 editions): `art/stick.js`, `art/sceneRender.js`, `art/scenes.js`, `scripts/flare-resolve.js` (`npm run flare-resolve [-- --preview]`). Output `output/naanime-flareresolve/`. image=GIF, animation_url=MP4 (H.264 High, yuv420p, faststart), still_image=PNG. Symbol default NAAFR.
- Characters are original (user's refs were licensed anime + Alan Becker crew; built original equivalents).
- Waiting on: review notes, recipient address.

## HD pipeline (Dec 2026)
1. `python3 scripts/upscale.py anime6b.pth art.png art_x4.png` — Real-ESRGAN x4plus_anime_6B, pure NumPy (weights: github.com/xinntao/Real-ESRGAN releases v0.2.2.4).
2. `python3 scripts/animate-art.py art_x4.png OUT --matte original.jpg --coord-height <orig h> --work-height 2600 --size 2160 --fps 60 --seconds 4 --eyes x,y x,y --hue H --gif-size 800 --gif-fps 15`
   -> anim.mp4 (H.264 High@5.2, yuv420p, faststart = animation_url), anim.gif (wallet `image`), still.png.
   Coordinates (eyes, coat band...) are given in original-art pixels; all effects scale with resolution.

## Interactive tap-to-power NFT (Dec 2026)
`python3 scripts/export-interactive.py art_x4.png out.html --matte original.jpg --coord-height <orig h> --eyes x,y x,y --hue H [--idle 0.2]`
-> one self-contained HTML (~0.4 MB, WebGL; CSS drop-shadow fallback). Idle = light glow; tap = surge (flash, shake,
push-in, full aura) and holds; tap again = power down. `?p=1` starts powered. Same motion model as animate-art.py
(shared cut-out in scripts/artcut.py). Template: scripts/web/power-player.html.
Metadata plan: animation_url = .html (text/html), image = idle->surge GIF, properties.files keeps the MP4.
Marketplaces that don't run HTML fall back to the GIF/MP4 (no tap).

## NaaNime publishing (Dec 2026)
- Token name = nickname + edition: "The Fool (1/3)", "The Wonderer (1/3)". Character name lives in `Character` trait, description, lore, site.
- Founder/creator/royalty receiver: 0x78993B71051de91C2D2595BC3475F07748927dc0. Royalty 700 bps. Launch page blocks deploy from any other wallet.
- Hosting: GitHub Pages from orphan branch `gh-pages` → https://officiala1manac.github.io/nftgen/ (metadata/<id>.json, collection.json, media/, characters/, launch/). Free, CORS *, Range, indexed (sitemap.xml).
- Build: `naanime-release.py OUT --creator <founder> --media <media> --media-base <site>media/ --external-url <site> --copy-media` then `naanime-site.py OUT --site <site>`; test with `verify-nft.mjs --production --map <site>=http://127.0.0.1:8080/`.
- After deploy: set `collection.contract {chainId,address,explorer}` in release.json and rebuild the site so pages link the contract.
