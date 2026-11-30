// ERC-721 token metadata.
//
// Shape follows the ERC-721 Metadata JSON Schema plus the OpenSea extensions
// that every EVM marketplace (including the Flare-network ones) reads:
//
//   name, description, image, external_url, animation_url, background_color,
//   attributes[{ trait_type, value, display_type? }]
//
// Anything the user adds through the UI is merged in without being allowed to
// clobber the generated fields - see `mergeExtras`.

import { ELEMENTS } from '../traits/elements.js';
import { hex } from '../util/color.js';
import { elementPhrase } from '../traits/roll.js';

/** Layer id -> the trait_type shown on marketplaces. */
const TRAIT_LABELS = {
  background: 'Background',
  lighting: 'Lighting',
  hairStyle: 'Hair Style',
  hairFinish: 'Hair Finish',
  eyeStyle: 'Eye Style',
  eyeTrait: 'Eye Trait',
  expression: 'Expression',
  outfit: 'Outfit',
  headwear: 'Headwear',
  eyewear: 'Eyewear',
  marking: 'Face Marking',
  aura: 'Aura',
  companion: 'Companion',
  frame: 'Frame',
  weapon: 'Weapon',
  motion: 'Action',
};

/** Order attributes appear in - marketplaces render them in array order. */
const TRAIT_ORDER = [
  'background', 'lighting', 'outfit', 'hairStyle', 'hairFinish',
  'eyeStyle', 'eyeTrait', 'expression', 'marking', 'headwear',
  'eyewear', 'weapon', 'aura', 'companion', 'frame', 'motion',
];

/**
 * Reserved top-level keys. User-supplied extras may not overwrite these,
 * because a marketplace reading a mangled `image` shows a broken token
 * forever - the JSON is immutable once pinned.
 */
const RESERVED = new Set([
  'name', 'description', 'image', 'animation_url', 'external_url',
  'attributes', 'background_color', 'tokenId', 'dna',
]);

function describe(token) {
  const { character, traits, animated } = token;
  const el = ELEMENTS[character.element] ?? ELEMENTS.spirit;
  const scene = traits.background?.name ?? 'the city';
  const outfit = traits.outfit?.name ?? 'street clothes';
  const motion = traits.motion ? ` ${animated ? 'Captured mid-action' : 'Frozen in the moment'}: ${traits.motion.name}.` : '';
  const aura = traits.aura && traits.aura.id !== 'none'
    ? ` Their ${el.name} aura reads ${traits.aura.name.toLowerCase()}.`
    : '';

  return [
    `${character.name} - ${character.title}.`,
    character.lore,
    `Seen at ${scene} in ${outfit.toLowerCase()}, where ${elementPhrase(character).toLowerCase()}.${aura}${motion}`,
    'Part of NaAnime, a generative anime collection native to the Flare networks.',
  ].join(' ');
}

/** Fold user extras in, dropping anything that would overwrite a reserved key. */
function mergeExtras(meta, extras = {}) {
  const rejected = [];
  for (const [k, v] of Object.entries(extras)) {
    if (RESERVED.has(k)) { rejected.push(k); continue; }
    meta[k] = v;
  }
  return rejected;
}

/**
 * Build the metadata document for one token.
 *
 * @param {object} token          scored token from the generator
 * @param {object} cfg
 * @param {string} cfg.collectionName
 * @param {string} cfg.symbol
 * @param {string} cfg.externalUrl
 * @param {string} cfg.imageUri    fully-qualified image URI (ipfs://, https://, …)
 * @param {string} [cfg.animationUri]
 * @param {string} [cfg.stillUri]  still frame for an animated token
 * @param {object} [cfg.extraFields]      user top-level fields
 * @param {Array}  [cfg.extraAttributes]  user attributes [{trait_type,value,display_type?}]
 * @param {number} [cfg.generation]
 */
export function buildTokenMetadata(token, cfg) {
  const { character, traits, animated } = token;
  const tokenId = cfg.tokenId ?? token.index + 1;
  const el = ELEMENTS[character.element] ?? ELEMENTS.spirit;

  const attributes = [
    { trait_type: 'Character', value: character.name },
    { trait_type: 'Title', value: character.title },
    { trait_type: 'Element', value: el.name },
    { trait_type: 'Build', value: capitalise(character.build) },
    { trait_type: 'Animated', value: animated ? 'Yes' : 'No' },
  ];

  for (const layerId of TRAIT_ORDER) {
    const opt = traits[layerId];
    if (!opt) continue;
    attributes.push({ trait_type: TRAIT_LABELS[layerId] ?? layerId, value: opt.name });
  }

  if (token.rarityTier) attributes.push({ trait_type: 'Rarity Tier', value: token.rarityTier });
  if (token.rarityRank) {
    attributes.push({ display_type: 'number', trait_type: 'Rarity Rank', value: token.rarityRank });
  }
  if (token.rarityScore) {
    attributes.push({ display_type: 'number', trait_type: 'Rarity Score', value: token.rarityScore });
  }
  attributes.push({ display_type: 'number', trait_type: 'Generation', value: cfg.generation ?? 1 });

  const meta = {
    name: `${cfg.collectionName} #${tokenId} - ${character.name}`,
    description: describe(token),
    image: cfg.imageUri,
    external_url: cfg.externalUrl
      ? `${cfg.externalUrl.replace(/\/$/, '')}/token/${tokenId}`
      : undefined,
    background_color: hex(bgColorOf(token)).slice(1).toUpperCase(),
    attributes,
  };

  if (animated) {
    meta.animation_url = cfg.animationUri ?? cfg.imageUri;
    if (cfg.stillUri) meta.still_image = cfg.stillUri;
  }

  // Provenance / reproducibility block. Not consumed by marketplaces, but it is
  // what lets anyone re-derive this exact token from the published seed.
  meta.naanime = {
    tokenId,
    edition: tokenId,
    dna: token.dna,
    dnaHash: token.dnaHash,
    characterId: character.id,
    characterSource: character.source,
    element: character.element,
    animated,
    action: traits.motion?.id,
    ...(animated ? { motion: traits.motion?.id, frames: traits.motion?.frames, fps: traits.motion?.fps } : {}),
    quality: cfg.quality ?? 'standard',
    imageSha256: cfg.imageSha256,   // verify what any host serves against this
    imageSize: cfg.imageSize,
    animationSize: animated ? cfg.animationSize : undefined,
    edition_of: cfg.count,   // collection size; 1-of-1 art within a globally unique DNA registry
    generator: 'naanime-nftgen@1.0.0',
  };

  const rejected = mergeExtras(meta, cfg.extraFields);

  if (Array.isArray(cfg.extraAttributes)) {
    for (const a of cfg.extraAttributes) {
      if (!a || !a.trait_type) continue;
      meta.attributes.push(
        a.display_type
          ? { display_type: a.display_type, trait_type: String(a.trait_type), value: a.value }
          : { trait_type: String(a.trait_type), value: a.value },
      );
    }
  }

  // Strip undefined so the pinned JSON stays clean.
  for (const k of Object.keys(meta)) if (meta[k] === undefined) delete meta[k];

  return { metadata: meta, rejectedFields: rejected };
}

function bgColorOf(token) {
  // Reuse the scene's darkest ramp stop so wallets that paint background_color
  // behind a transparent image match the art.
  const el = ELEMENTS[token.character.element] ?? ELEMENTS.spirit;
  return { h: el.hue, s: 40, l: 14 };
}

function capitalise(s) {
  return String(s ?? '').replace(/^./, (c) => c.toUpperCase());
}

/**
 * Validate a metadata document against the parts of ERC-721 that actually
 * break marketplaces when wrong. Returns a list of problems (empty = valid).
 */
/**
 * URIs a wallet or marketplace can never load: localhost / private networks,
 * file paths, and unreplaced placeholders. Run on metadata before it goes
 * on-chain - this is exactly how a token ends up blank in every wallet.
 */
export function publicUriProblems(meta) {
  const out = [];
  const bad = /^(https?:\/\/(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])|file:)/i;
  for (const key of ['image', 'animation_url', 'still_image', 'image_data_url']) {
    const v = meta?.[key];
    if (typeof v !== 'string') continue;
    if (bad.test(v)) out.push(`${key} points at a private/local address: ${v}`);
    if (/REPLACE_WITH/.test(v)) out.push(`${key} still has a placeholder: ${v}`);
  }
  return out;
}

export function validateTokenMetadata(meta) {
  const errors = [];
  if (typeof meta.name !== 'string' || !meta.name.trim()) errors.push('name must be a non-empty string');
  if (typeof meta.description !== 'string') errors.push('description must be a string');
  if (typeof meta.image !== 'string' || !meta.image.trim()) errors.push('image must be a non-empty URI');
  else if (!/^(ipfs|ar|https?|data):/.test(meta.image)) errors.push(`image URI scheme not recognised: ${meta.image}`);

  if (meta.animation_url !== undefined && !/^(ipfs|ar|https?|data):/.test(meta.animation_url)) {
    errors.push(`animation_url URI scheme not recognised: ${meta.animation_url}`);
  }
  if (meta.external_url !== undefined && !/^https?:/.test(meta.external_url)) {
    errors.push('external_url must be http(s)');
  }
  if (meta.background_color !== undefined && !/^[0-9A-Fa-f]{6}$/.test(meta.background_color)) {
    errors.push('background_color must be a bare 6-digit hex string (no #)');
  }
  if (!Array.isArray(meta.attributes)) {
    errors.push('attributes must be an array');
  } else {
    meta.attributes.forEach((a, i) => {
      if (!a || typeof a !== 'object') { errors.push(`attributes[${i}] must be an object`); return; }
      if (typeof a.trait_type !== 'string' || !a.trait_type) errors.push(`attributes[${i}].trait_type missing`);
      if (a.value === undefined || a.value === null || a.value === '') errors.push(`attributes[${i}].value missing`);
      if (a.display_type && !['number', 'boost_number', 'boost_percentage', 'date'].includes(a.display_type)) {
        errors.push(`attributes[${i}].display_type invalid: ${a.display_type}`);
      }
      if (a.display_type && typeof a.value !== 'number') {
        errors.push(`attributes[${i}] has display_type ${a.display_type} but a non-numeric value`);
      }
    });
  }
  return errors;
}
