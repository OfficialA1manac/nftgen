# NaAnime — generative anime NFTs for Flare, Songbird & Coston2

Animated and static 1-of-1 anime characters, rendered procedurally from a seed,
with ERC-721 + OpenSea-compatible metadata, ERC-2981 royalties, on-chain
provenance, a one-way metadata freeze, and a local ledger that guarantees no two
tokens anywhere share a DNA or an image hash.

Zero build step. Node ≥ 22.5 (uses the built-in `node:sqlite`). Tested on Node 26.

```
packages/core     art + traits + metadata + render + registry + vault   (@naanime/core)
contracts         NaAnime.sol + deploy / mint / verify / ship   (@naanime/chain)
apps/server       localhost studio: REST + SSE API and the UI   (@naanime/server)
scripts           prepare-sets.js, registry.js
output/           generated collections (gitignored)
data/naanime.db   the token ledger (gitignored)
vault/            content-addressed asset store + static site export (gitignored)
```

## Quick start

```bash
npm install
npm run dev                 # studio at http://127.0.0.1:4600  (auto-reloads on edits)
npm test                    # 29 tests, ~6s
```

## The studio UI

| Tab | What it does |
|---|---|
| **Forge** | Pick how many NFTs, which characters (any name, or the 14-character signature roster), static / animated / mixed, sizes and formats (**Max quality** = 2048px stills, 1024px animation, GIF + APNG + SVG), collection identity, royalties, and **extra metadata** (free key/value fields + extra attributes). Live preview, then generate with a progress stream. |
| **Collections** | Browse everything under `output/`: gallery, provenance, rarity. |
| **Chain** | Pick a network, see the deployer wallet + **funding checklist**, then either **Ship everything** in one click (pin → deploy → verify → URIs → airdrop → freeze → tokenURI check, resumable) or drive the six steps by hand (pin, deploy, verify, base URI, mint — single address or a recipients list — and freeze). |
| **Ledger** | Every token ever generated, with its chain/contract/tx once minted. CSV / JSON export. |

### Licensed names

Typing a trademarked character name (e.g. `Itachi`) flags the chip with ⚠ and
offers an original **homage name** (`Itaru Kurogane`). Generation refuses licensed
names unless you tick *accept the risk* (`--allow-licensed` on the CLI). The art
is always original geometry; the guard is about the *name* on a public chain.

## Funding checklist (the only manual step)

A deployer wallet was generated into `.env` (`PRIVATE_KEY`, never commit it).
One address is used on all three chains:

```bash
npm run wallet:status       # balance vs. what the pipeline needs, per network
```

| Network | Token | Where to get it |
|---|---|---|
| Coston2 (chain 114) | C2FLR | https://faucet.flare.network/coston2 (free) |
| Songbird (chain 19) | SGB | send from your wallet / exchange |
| Flare (chain 14) | FLR | send from your wallet / exchange |

The "recommended" amount is the live estimate × 1.5. Flare gas is ~650 gwei effective at the
time of writing, so a full pipeline (deploy + URIs + 2 mints + freeze) is roughly **2–3 FLR/SGB/C2FLR** per network.

### Hosting: the Vault (free, original, no account needed)

Token URIs must resolve, but nothing says they must resolve on IPFS or through a
paid pinning service. The **Vault** is an original content-addressed store built
into this repo:

* every file is stored under its own SHA-256 (`objects/<sha256>.<ext>`);
* a published folder is a **set** whose id is the SHA-256 of its sorted `path:hash`
  list (`sets/<setId>/1.json`) — change one byte anywhere and the id changes;
* `vault/site/` is a plain static export (plus `index.html` listings and `vault.json`);
* each token's metadata carries `naanime.imageSha256`, and the collection's provenance
  hash is on-chain — so anyone can re-hash what any URL serves and prove it is the original.

Hosting the export is free: **GitHub Pages** (public repo + `git push`, no card, no
subscription), or any other free static host, or your own machine via
`npm run vault -- serve`. The studio also serves the vault at `/sets/...` for local testing.

```bash
npm run vault -- host output/naanime-flare-genesis   # store images + metadata, rewrite URIs (works for ANY collection)
npm run vault -- list | verify | export
npm run vault -- publish --remote https://github.com/<you>/<repo>.git    # pushes vault/site to gh-pages
# then enable Pages on that branch and put in .env:
#   VAULT_PUBLIC_URL=https://<you>.github.io/<repo>
#   VAULT_GIT_REMOTE=https://github.com/<you>/<repo>.git
npm run vault -- check <url> <sha256>                # prove a public URL serves the exact bytes
```

`ship` uses the vault by default. Before it spends any gas it pushes the site (if
`VAULT_GIT_REMOTE` is set) and **fetches `tokenURI(1)` from the public URL and compares
the hash** — it refuses to deploy while the host serves anything else, and refuses
localhost URLs unless `--allow-local`.

Any ERC-721/1155 collection can use it: `vault host <dir>` expects `images/` and
`metadata/` (names configurable), rewrites `image`, `animation_url`, nested
`properties.files[].uri`, gateway/ipfs links — whatever points at a file in the set.

IPFS stays optional (`PINNER=pinata|kubo`, `PINATA_JWT` / `KUBO_API`), never required.

## Ship the Genesis sets

The three collections are already generated (`output/naanime-{coston2,songbird,flare}-genesis`),
two animated max-quality tokens each — *Itaru Kurogane* and *Madoka Rensei* — and recorded in the ledger
(6 tokens, 6 unique DNA, 6 unique images). Recipient for all of them:
`0x78993B71051de91C2D2595BC3475F07748927dc0`.

```bash
npm run ship -- --network coston2 --dry-run     # plan + gas estimate, nothing sent
npm run ship:all                                # coston2 (auto-frozen) → songbird → flare
npm run ship -- --network flare --freeze        # freeze a mainnet later, once you're happy
```

Every step is recorded in `contracts/deployments/<network>.ship.json`; re-running
after a failure skips what already succeeded, so a verification timeout or gas
spike never deploys a second contract. Mainnet runs ask you to type the network
name (`--yes` skips). The final step reads `tokenURI(1)` back from the contract,
fetches it through a public gateway and validates the JSON.

Regenerate the sets (drops their unminted ledger rows): `npm run prepare-sets -- --force`.

## CLI reference

```bash
npm run generate -- --count 20 --cast "Itaru Kurogane,Madoka Rensei" --animated mixed --max-quality
npm run wallet:new | wallet:status
npm run registry -- stats | list | deployments | events | export --out ledger.csv | forget <slug>
npm run vault -- add <dir> | host <collectionDir> | list | verify | check <url> <sha256> | export | publish | serve
npm run contracts:compile
npm run contracts:deploy -- coston2 [--dry-run]
npm run contracts:verify -- coston2
npm run contracts:mint   -- coston2 --to 0x… --quantity 2     # or --recipients contracts/recipients/coston2.txt
npm run contracts:admin  -- coston2 status | base-uri | contract-uri | freeze | sale | royalty | withdraw | owner
```

## What makes a token "valid"

* **ERC-721** with `IERC721Metadata`, `IERC165`, **ERC-2981** royalties (`supportsInterface` for all four).
* Metadata JSON: `name`, `description`, `image`, `animation_url` (animated), `external_url`, `background_color`,
  OpenSea-style `attributes` (with `display_type: number` where numeric), plus a `naanime` provenance block
  (DNA, DNA hash, seed-derived character, quality, generator). `collection.json` is OpenSea contract-level metadata
  and is served at `<baseURI>collection.json` via `contractURI()`.
* **Provenance hash** (`sha256` chain over every image hash) is an immutable constructor argument, so the art
  that was generated is provably the art that was minted.
* **Freeze**: `freezeMetadata()` is one-way; after it the base URI can never change.
* **Source verification** on the Flare Blockscout explorers via standard-JSON input (`solc 0.8.28`, `paris`, optimizer 200).
* **Global 1-of-1**: `data/naanime.db` has `UNIQUE` constraints on DNA, DNA hash and image SHA-256 across all collections;
  new collections exclude every known DNA when rolling.

## Environment

See `.env.example`. `.env` is loaded by every entry point (shell variables win).

| Var | Purpose |
|---|---|
| `PRIVATE_KEY` | deployer key (created by `npm run wallet:new`) |
| `ROYALTY_RECIPIENT` / `RECIPIENT` | default royalty + airdrop address |
| `VAULT_PUBLIC_URL`, `VAULT_GIT_REMOTE`, `VAULT_GIT_BRANCH` | where the vault is published (GitHub Pages etc.) |
| `PINNER` | `vault` (default) / `pinata` / `kubo` / `none` |
| `PINATA_JWT` or `KUBO_API` | optional IPFS pinning |
| `NETWORK` | default network for CLIs (`coston2`) |
| `PORT`, `HOST` | studio server (`4600`, `127.0.0.1`) |
| `NAANIME_REGISTRY=off` | disable ledger writes from chain actions |

## Safety notes

* The studio binds to localhost only; it can sign transactions.
* CLIs default to **coston2**; mainnet actions require typing the network name.
* `.env`, `output/`, `data/` are gitignored. Back up `data/naanime.db` — it is the ledger.
