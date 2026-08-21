// Solidity compilation via solc-js.
//
// No Hardhat/Foundry: the project has exactly one dependency-free contract, so
// driving solc directly keeps the toolchain small and the build reproducible.
// The full standard-json input is written alongside the artefact because that
// is what Blockscout wants for verification.

import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
export const CONTRACT_DIR = join(HERE, '..', 'contracts');
export const BUILD_DIR = join(HERE, '..', 'build');
export const CONTRACT_FILE = 'NaAnime.sol';
export const CONTRACT_NAME = 'NaAnime';

/** Compiler settings. Kept here so deploy and verify agree byte-for-byte. */
export const SETTINGS = {
  optimizer: { enabled: true, runs: 200 },
  evmVersion: 'paris',       // Flare's EVM is pre-Cancun; paris is the safe target
  outputSelection: {
    '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'metadata'] },
  },
};

export async function compile({ quiet = false } = {}) {
  const solc = require('solc');
  const source = await readFile(join(CONTRACT_DIR, CONTRACT_FILE), 'utf8');

  const input = {
    language: 'Solidity',
    sources: { [CONTRACT_FILE]: { content: source } },
    settings: SETTINGS,
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));

  const errors = (output.errors ?? []).filter((e) => e.severity === 'error');
  const warnings = (output.errors ?? []).filter((e) => e.severity !== 'error');

  if (!quiet) {
    for (const w of warnings) console.warn(w.formattedMessage.trim());
  }
  if (errors.length) {
    throw new Error('Solidity compilation failed:\n' + errors.map((e) => e.formattedMessage).join('\n'));
  }

  const contract = output.contracts[CONTRACT_FILE][CONTRACT_NAME];
  const artifact = {
    contractName: CONTRACT_NAME,
    sourceName: CONTRACT_FILE,
    compilerVersion: solc.version(),
    settings: SETTINGS,
    abi: contract.abi,
    bytecode: '0x' + contract.evm.bytecode.object,
    deployedBytecode: '0x' + contract.evm.deployedBytecode.object,
    metadata: contract.metadata,
  };

  await mkdir(BUILD_DIR, { recursive: true });
  await writeFile(join(BUILD_DIR, `${CONTRACT_NAME}.json`), JSON.stringify(artifact, null, 2));
  await writeFile(join(BUILD_DIR, 'standard-input.json'), JSON.stringify(input, null, 2));

  return { artifact, warnings: warnings.length, source };
}

/**
 * Load a previously compiled artefact, compiling first if it is missing or
 * older than the source (so an edited .sol can never ship stale bytecode).
 */
export async function loadArtifact() {
  try {
    const artifactPath = join(BUILD_DIR, `${CONTRACT_NAME}.json`);
    const [src, art] = await Promise.all([stat(join(CONTRACT_DIR, CONTRACT_FILE)), stat(artifactPath)]);
    if (src.mtimeMs > art.mtimeMs) throw new Error('stale');
    return JSON.parse(await readFile(artifactPath, 'utf8'));
  } catch {
    const { artifact } = await compile({ quiet: true });
    return artifact;
  }
}
