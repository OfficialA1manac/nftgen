// Shared CLI plumbing for the scripts in ../scripts.

import './env.js';
import { NETWORK_KEYS } from './networks.js';

/**
 * Minimal flag parser: `--flag value`, `--flag=value`, and bare `--flag` for
 * booleans. Everything not attached to a flag becomes a positional.
 */
export function parseArgs(argv = process.argv.slice(2)) {
  const flags = {};
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { positional.push(arg); continue; }

    const eq = arg.indexOf('=');
    if (eq !== -1) { flags[arg.slice(2, eq)] = arg.slice(eq + 1); continue; }

    const name = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) flags[name] = true;
    else { flags[name] = next; i++; }
  }

  return { flags, positional };
}

/**
 * Resolve the target network from a positional, a --network flag, or the
 * NETWORK environment variable. Defaults to the testnet, so a forgotten flag
 * cannot spend real FLR.
 */
export function pickNetwork({ flags, positional }, fallback = 'coston2') {
  const candidate = String(
    flags.network ?? positional.find((p) => NETWORK_KEYS.includes(p)) ?? process.env.NETWORK ?? fallback,
  ).toLowerCase();

  if (!NETWORK_KEYS.includes(candidate)) {
    throw new Error(`Unknown network "${candidate}". Known: ${NETWORK_KEYS.join(', ')}`);
  }
  return candidate;
}

export function bool(value, fallback = false) {
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  return !/^(0|false|no|off)$/i.test(String(value));
}

/** Print an error the way a user wants to read it, and exit non-zero. */
export function fail(err) {
  console.error(`\n${err instanceof Error ? err.message : err}\n`);
  process.exit(1);
}

/** Wrap a main function so rejections print cleanly instead of stack-dumping. */
export function run(main) {
  main().catch(fail);
}

export function heading(text) {
  console.log(`\n${text}\n${'-'.repeat(text.length)}`);
}

export function row(label, value) {
  console.log(`  ${String(label).padEnd(18)} ${value}`);
}

/** Ask for confirmation on mainnet actions unless --yes was passed. */
export async function confirmMainnet(network, flags, action) {
  const isMainnet = network === 'flare' || network === 'songbird';
  if (!isMainnet || bool(flags.yes)) return;

  if (!process.stdin.isTTY) {
    throw new Error(
      `${action} targets ${network} (mainnet) and stdin is not a terminal. ` +
      'Re-run with --yes if that is intended.',
    );
  }

  process.stdout.write(`\nThis will ${action} on ${network.toUpperCase()} (real funds). Type "${network}" to continue: `);
  const answer = await new Promise((resolve) => {
    process.stdin.setEncoding('utf8');
    process.stdin.once('data', (d) => resolve(String(d).trim()));
  });
  process.stdin.pause();

  if (answer !== network) throw new Error('Cancelled.');
}
