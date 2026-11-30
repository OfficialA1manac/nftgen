// One-command free hosting: a public GitHub repo + GitHub Pages, driven by the gh CLI.
//
// GitHub Pages serves real Content-Type headers (image/gif, image/svg+xml,
// application/json) and CORS *, which wallets and marketplaces need.
// raw.githubusercontent.com does not (SVG comes back as text/plain).

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ENV_PATH } from '../util/env.js';
import { publishGit } from './index.js';

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export function ghAvailable() {
  try { execFileSync('gh', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; }
}

/** Logged-in GitHub login, or null. */
export function ghUser() {
  if (!ghAvailable()) return null;
  try { return gh('api', 'user', '--jq', '.login') || null; } catch { return null; }
}

/** Make sure <owner>/<name> exists (public). Returns { owner, name, url, created }. */
export function ensureRepo(name, owner = ghUser()) {
  if (!owner) throw new Error('gh is not logged in. Run: gh auth login');
  try {
    const url = gh('repo', 'view', `${owner}/${name}`, '--json', 'url', '--jq', '.url');
    return { owner, name, url, created: false };
  } catch {
    gh('repo', 'create', `${owner}/${name}`, '--public', '--description', 'NaAnime Vault - content-addressed NFT assets');
    return { owner, name, url: `https://github.com/${owner}/${name}`, created: true };
  }
}

/** Enable Pages on <branch> (root). Returns the Pages html_url. */
export function ensurePages(owner, name, branch = 'gh-pages') {
  try {
    return gh('api', `repos/${owner}/${name}/pages`, '--jq', '.html_url');
  } catch {
    gh('api', '-X', 'POST', `repos/${owner}/${name}/pages`, '-f', `source[branch]=${branch}`, '-f', 'source[path]=/');
    try { return gh('api', `repos/${owner}/${name}/pages`, '--jq', '.html_url'); } catch { return `https://${owner.toLowerCase()}.github.io/${name}/`; }
  }
}

/** Set KEY=VALUE pairs in .env (adds or replaces lines) and in process.env. */
export function writeEnv(updates, path = ENV_PATH) {
  let text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  for (const [k, v] of Object.entries(updates)) {
    const line = `${k}=${v}`;
    const re = new RegExp(`^${k}=.*$`, 'm');
    text = re.test(text) ? text.replace(re, line) : `${text.replace(/\n?$/, '\n')}${line}\n`;
    process.env[k] = String(v);
  }
  writeFileSync(path, text);
  return path;
}

/**
 * Create (or reuse) a GitHub Pages host for the vault, push the site, enable
 * Pages and record VAULT_PUBLIC_URL / VAULT_GIT_REMOTE / PINNER in .env.
 */
export async function setupGitHubPages(vault, { name = process.env.VAULT_GIT_REPO || 'naanime-vault', branch = 'gh-pages', onEvent = () => {} } = {}) {
  const owner = ghUser();
  if (!owner) throw new Error('gh is not logged in. Run once: gh auth login (free GitHub account), then retry.');
  try { gh('auth', 'setup-git'); } catch { /* git may already be authenticated */ }

  const repo = ensureRepo(name, owner);
  onEvent({ phase: repo.created ? 'repo-created' : 'repo', url: repo.url });

  const remote = `https://github.com/${owner}/${name}.git`;
  const publicUrl = `https://${owner.toLowerCase()}.github.io/${name}`;
  vault.publicUrl = publicUrl;
  await vault.save();

  const pushed = await publishGit(vault, { remote, branch });
  onEvent({ phase: 'pushed', remote, committed: pushed.committed });

  const pagesUrl = ensurePages(owner, name, branch);
  onEvent({ phase: 'pages', url: pagesUrl, publicUrl });

  writeEnv({ VAULT_PUBLIC_URL: publicUrl, VAULT_GIT_REMOTE: remote, VAULT_GIT_BRANCH: branch, PINNER: 'vault' });
  onEvent({ phase: 'env', publicUrl });
  return { owner, repo: name, url: repo.url, remote, branch, publicUrl, pagesUrl };
}
