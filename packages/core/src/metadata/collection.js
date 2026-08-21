// Collection-level artefacts: contract metadata, provenance record and the
// rarity report.
//
// Provenance is the piece that makes a mint auditable. We publish, before
// reveal, a single hash committing to the exact bytes of every image in order.
// Anyone can later re-hash the revealed files and confirm nothing was swapped.

import { createHash } from 'node:crypto';
import { rarityTable } from '../traits/rarity.js';

export function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

/**
 * OpenSea-style contract-level metadata, served at `contractURI()`.
 * Flare marketplaces read the same shape.
 */
export function buildContractMetadata(cfg) {
  return {
    name: cfg.collectionName,
    description: cfg.description,
    image: cfg.collectionImageUri,
    banner_image_url: cfg.bannerUri,
    featured_image: cfg.collectionImageUri,
    external_link: cfg.externalUrl,
    // Basis points out of 10000 - 500 = 5%.
    seller_fee_basis_points: cfg.royaltyBps ?? 500,
    fee_recipient: cfg.royaltyRecipient,
    collaborators: cfg.collaborators ?? [],
  };
}

/**
 * Provenance record.
 *
 * `concatenatedHash` is sha256 over the concatenation of every per-token image
 * hash in token order - the standard scheme, and independently verifiable.
 */
export function buildProvenance({ tokens, imageHashes, seedBase, config }) {
  const entries = tokens.map((t, i) => ({
    tokenId: i + 1,
    dna: t.dna,
    dnaHash: t.dnaHash,
    imageSha256: imageHashes[i],
  }));

  const concatenated = entries.map((e) => e.imageSha256).join('');
  const concatenatedHash = sha256(Buffer.from(concatenated, 'utf8'));

  return {
    collection: config.collectionName,
    generator: 'naanime-nftgen@1.0.0',
    generatedAt: new Date().toISOString(),
    tokenCount: tokens.length,
    // Publishing the seed is what makes the whole run reproducible.
    seed: seedBase,
    startingIndex: 0,
    concatenatedHash,
    algorithm: 'sha256(concat(sha256(image_i) for i in token order))',
    entries,
  };
}

/** Human- and machine-readable rarity report for the whole collection. */
export function buildRarityReport(tokens) {
  const table = rarityTable(tokens);
  const ranked = [...tokens]
    .sort((a, b) => a.rarityRank - b.rarityRank)
    .map((t) => ({
      tokenId: t.index + 1,
      character: t.character.name,
      rank: t.rarityRank,
      score: t.rarityScore,
      tier: t.rarityTier,
      animated: t.animated,
    }));

  const tierCounts = {};
  for (const t of tokens) tierCounts[t.rarityTier] = (tierCounts[t.rarityTier] ?? 0) + 1;

  return { total: table.total, tierCounts, traits: table.layers, ranking: ranked };
}

/**
 * The mint manifest: everything a deploy script needs, and everything a buyer
 * would want in order to check the drop.
 */
export function buildManifest({ config, tokens, provenance, uris }) {
  return {
    collection: {
      name: config.collectionName,
      symbol: config.symbol,
      description: config.description,
      externalUrl: config.externalUrl,
      royaltyBps: config.royaltyBps,
      royaltyRecipient: config.royaltyRecipient,
      maxSupply: tokens.length,
    },
    generation: {
      seed: config.seed,
      cast: [...new Set(tokens.map((t) => t.character.name))],
      animatedCount: tokens.filter((t) => t.animated).length,
      staticCount: tokens.filter((t) => !t.animated).length,
      imageSize: config.imageSize,
      animationSize: config.animationSize,
    },
    uris: {
      baseTokenURI: uris.baseTokenURI ?? null,
      imagesCid: uris.imagesCid ?? null,
      metadataCid: uris.metadataCid ?? null,
      contractURI: uris.contractURI ?? null,
    },
    provenanceHash: provenance.concatenatedHash,
    tokens: tokens.map((t, i) => ({
      tokenId: i + 1,
      character: t.character.name,
      animated: t.animated,
      rarityRank: t.rarityRank,
      rarityTier: t.rarityTier,
      dnaHash: t.dnaHash,
    })),
  };
}
