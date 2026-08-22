// NaAnime Studio front-end.
// Vanilla modules, no build step: the server serves this file as-is.

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = {
  traits: null,
  cast: ['Itaru Kurogane', 'Madoka Rensei'],
  licensed: {},   // name -> suggestion, filled by /api/cast
  animated: 'true',
  previewIndex: 0,
  previewSeed: 'preview-1',
  job: null,
  network: 'coston2',
  collections: [],
  activeSlug: null,
  deployments: {},
};

/* ------------------------------------------------------------ utilities */

async function api(path, { method = 'GET', body, raw = false } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) {
    if (!res.ok) throw new Error(await res.text());
    return res.blob();
  }
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

function toast(message, kind = 'info', ms = 5000) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  $('#toasts').append(el);
  setTimeout(() => {
    el.style.transition = 'opacity .3s, transform .3s';
    el.style.opacity = '0';
    el.style.transform = 'translateX(12px)';
    setTimeout(() => el.remove(), 320);
  }, ms);
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

const shortAddress = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—');

/* ---------------------------------------------------------------- boot */

async function boot() {
  wireTabs();
  wireForm();
  wireChain();
  wireShip();
  wireLedger();

  try {
    state.traits = await api('/api/traits');
  } catch (err) {
    toast(`Could not load trait data: ${err.message}`, 'err', 9000);
    return;
  }

  renderRoster();
  renderCast();
  addKvRow('extra-fields');
  addKvRow('extra-attrs');
  refreshPreview();
  refreshCollections();
  refreshWallet();
}

function wireTabs() {
  $('#tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    $$('.tab').forEach((t) => t.classList.toggle('is-active', t === tab));
    $$('.view').forEach((v) => v.classList.toggle('is-active', v.dataset.view === tab.dataset.view));
    if (tab.dataset.view === 'collections') refreshCollections();
    if (tab.dataset.view === 'chain') { refreshWallet(); refreshChainStatus(); refreshFunding(); refreshHosting(); }
    if (tab.dataset.view === 'ledger') refreshLedger();
  });
}

/* ---------------------------------------------------------------- cast */

function renderRoster() {
  $('#roster-count').textContent = `(${state.traits.roster.length})`;
  $('#roster-chips').innerHTML = state.traits.roster
    .map((c) => `<span class="chip" data-name="${c.name}" title="${c.title}">${c.name}<span class="el">${c.element}</span></span>`)
    .join('');

  $('#roster-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const name = chip.dataset.name;
    if (state.cast.includes(name)) state.cast = state.cast.filter((n) => n !== name);
    else state.cast.push(name);
    renderCast();
    refreshPreview();
  });
}

function renderCast() {
  const list = $('#cast-chips');
  const roster = new Set(state.traits.roster.map((c) => c.name.toLowerCase()));

  list.innerHTML = state.cast.length
    ? state.cast.map((name, i) => {
        const suggestion = state.licensed[name.toLowerCase()];
        return `
        <span class="chip" data-derived="${!roster.has(name.toLowerCase())}" data-licensed="${Boolean(suggestion)}"
              title="${suggestion ? `"${name}" is a trademarked character name. Click ⚠ to use the original homage name "${suggestion}".` : ''}">
          ${suggestion ? `<button class="warn" data-swap="${i}" title="Use homage name ${suggestion}">⚠</button>` : ''}
          ${name}<button class="x" data-remove="${i}" title="remove">×</button>
        </span>`;
      }).join('')
    : '<span class="hint">No cast picked — the full roster will be used.</span>';

  const flagged = state.cast.filter((n) => state.licensed[n.toLowerCase()]);
  $('#licensed-note').hidden = !flagged.length;
  if (flagged.length) {
    $('#licensed-note').innerHTML = `⚠ ${flagged.map((n) => `<b>${n}</b>`).join(', ')} ${flagged.length > 1 ? 'are' : 'is a'} trademarked
      character name${flagged.length > 1 ? 's' : ''}. The art is original, but the name is not. Generation is blocked unless you
      <label><input type="checkbox" id="allow-licensed"> accept the risk</label> — or
      <button type="button" class="btn tiny" id="swap-all">use homage names</button>.`;
    $('#swap-all').addEventListener('click', () => {
      state.cast = dedupeNames(state.cast.map((n) => state.licensed[n.toLowerCase()] ?? n));
      renderCast(); refreshPreview();
    });
  }

  list.querySelectorAll('[data-swap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.swap);
      state.cast[i] = state.licensed[state.cast[i].toLowerCase()] ?? state.cast[i];
      state.cast = dedupeNames(state.cast);
      renderCast();
      refreshPreview();
    });
  });

  $$('.roster-chips .chip').forEach((chip) => {
    chip.classList.toggle('is-picked', state.cast.includes(chip.dataset.name));
  });

  list.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cast.splice(Number(btn.dataset.remove), 1);
      renderCast();
      refreshPreview();
    });
  });
}

function dedupeNames(list) {
  const seen = new Set();
  return list.filter((n) => { const k = n.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

function addCastName(raw) {
  for (const name of String(raw).split(',').map((s) => s.trim()).filter(Boolean)) {
    if (!state.cast.some((n) => n.toLowerCase() === name.toLowerCase())) state.cast.push(name);
  }
  renderCast();
  refreshPreview();
  screenCast();
}

/** Ask the server which cast names are trademarked; re-render chips with badges. */
async function screenCast() {
  if (!state.cast.length) return;
  try {
    const res = await fetch('/api/cast', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ characters: state.cast }),
    });
    const { cast } = await res.json();
    state.licensed = {};
    for (const [i, c] of cast.entries()) {
      const typed = state.cast[i];
      if (c.licensed && typed) state.licensed[typed.toLowerCase()] = c.suggestion;
    }
    renderCast();
  } catch { /* offline preview still works */ }
}

/* ---------------------------------------------------------------- form */

function wireForm() {
  $('#quality-max').addEventListener('click', applyMaxQuality);
  $('#cast-add-btn').addEventListener('click', () => {
    addCastName($('#cast-add').value);
    $('#cast-add').value = '';
  });
  $('#cast-add').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    addCastName(e.target.value);
    e.target.value = '';
  });

  $('#animated').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    state.animated = btn.dataset.value;
    $$('#animated button').forEach((b) => b.classList.toggle('is-active', b === btn));
    $('#ratio-field').hidden = state.animated !== 'mixed';
    refreshPreview();
  });

  $('#ratio').addEventListener('input', (e) => {
    $('#ratio-out').textContent = `${Math.round(e.target.value * 100)}%`;
  });

  $('#count').addEventListener('input', (e) => {
    const n = Math.max(1, Number(e.target.value) || 1);
    $('#supply-hint').textContent = `${n} token${n === 1 ? '' : 's'} · ids 1-${n}`;
  });

  $('#seed').addEventListener('input', debounce(refreshPreview, 350));

  $$('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => addKvRow(btn.dataset.add));
  });

  $('#reroll').addEventListener('click', () => {
    state.previewIndex++;
    refreshPreview();
  });
  $('#animate-preview').addEventListener('click', animatePreview);

  $('#generate').addEventListener('click', startGeneration);
  $('#save-config').addEventListener('click', saveConfig);
}

function addKvRow(listId, key = '', value = '') {
  const isAttr = listId === 'extra-attrs';
  const row = document.createElement('div');
  row.className = 'kv-row';
  row.innerHTML = `
    <input type="text" placeholder="${isAttr ? 'Trait type (e.g. Arc)' : 'Field name (e.g. lore)'}" value="${key}">
    <input type="text" placeholder="${isAttr ? 'Value (e.g. Uchiha)' : 'Value'}" value="${value}">
    <button type="button" class="x" title="remove">×</button>`;
  row.querySelector('.x').addEventListener('click', () => row.remove());
  $(`#${listId}`).append(row);
}

function readKvRows(listId) {
  return $$(`#${listId} .kv-row`)
    .map((row) => {
      const [k, v] = $$('input', row).map((i) => i.value.trim());
      return { key: k, value: v };
    })
    .filter((r) => r.key && r.value !== '');
}

/** The generator config as the form currently describes it. */
function readConfig() {
  return {
    count: Number($('#count').value) || 1,
    characters: state.cast,
    animated: state.animated,
    animatedRatio: Number($('#ratio').value),
    seed: $('#seed').value.trim(),
    collectionName: $('#collectionName').value.trim(),
    symbol: $('#symbol').value.trim(),
    description: $('#description').value,
    externalUrl: $('#externalUrl').value.trim(),
    royaltyBps: Number($('#royaltyBps').value),
    royaltyRecipient: $('#royaltyRecipient').value.trim(),
    imageSize: Number($('#imageSize').value),
    animationSize: Number($('#animationSize').value),
    formats: { gif: true, svg: $('#fmt-svg').checked, apng: $('#fmt-apng').checked },
    extraFields: readKvRows('extra-fields'),
    extraAttributes: readKvRows('extra-attrs').map(({ key, value }) => ({ trait_type: key, value })),
    allowLicensed: Boolean($('#allow-licensed')?.checked),
    quality: Number($('#imageSize').value) >= 2048 && Number($('#animationSize').value) >= 1024 ? 'max' : 'standard',
  };
}

function applyMaxQuality() {
  $('#imageSize').value = 2048;
  $('#animationSize').value = 1024;
  $('#fmt-svg').checked = true;
  $('#fmt-apng').checked = true;
  toast('Max quality: 2048px stills, 1024px animation, GIF + APNG + SVG', 'info', 4000);
}

function saveConfig() {
  const blob = new Blob([JSON.stringify(readConfig(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'naanime.config.json';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Config saved. Reuse it with --config on the CLI.', 'ok');
}

/* ------------------------------------------------------------- preview */

const refreshPreview = debounce(async () => {
  const stage = $('#stage');
  stage.classList.add('is-loading');

  const character = state.cast.length
    ? state.cast[state.previewIndex % state.cast.length]
    : state.traits.roster[state.previewIndex % state.traits.roster.length].name;

  try {
    const { svg, token } = await api('/api/preview', {
      method: 'POST',
      body: {
        character,
        seed: `${$('#seed').value.trim()}:${state.previewIndex}`,
        animated: state.animated !== 'false',
        size: 512,
      },
    });

    stage.innerHTML = svg;
    renderPreviewMeta(token);
  } catch (err) {
    stage.innerHTML = `<div class="stage-empty">preview failed: ${err.message}</div>`;
  } finally {
    stage.classList.remove('is-loading');
  }
}, 120);

function renderPreviewMeta(token) {
  const tier = String(token.rarityTier ?? '').toLowerCase();
  $('#preview-meta').innerHTML = `
    <span class="tag accent">${token.character.name}</span>
    <span class="tag">${token.character.element}</span>
    <span class="tag tier-${tier}">${token.rarityTier}</span>
    <span class="tag">score ${Number(token.rarityScore).toFixed(1)}</span>
    <span class="tag">${token.animated ? 'animated' : 'still'}</span>`;

  $('#trait-list').innerHTML = Object.entries(token.traits)
    .map(([layer, option]) => `<div class="trait"><span>${layer.replace(/-/g, ' ')}</span><b>${option.name}</b></div>`)
    .join('');
}

async function animatePreview() {
  const stage = $('#stage');
  const btn = $('#animate-preview');
  const character = state.cast.length
    ? state.cast[state.previewIndex % state.cast.length]
    : state.traits.roster[0].name;

  btn.disabled = true;
  btn.textContent = 'rendering…';
  stage.classList.add('is-loading');

  try {
    const blob = await api('/api/preview.gif', {
      method: 'POST',
      raw: true,
      body: { character, seed: `${$('#seed').value.trim()}:${state.previewIndex}`, size: 384 },
    });
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    img.onload = () => { stage.replaceChildren(img); };
  } catch (err) {
    toast(`Animated preview failed: ${err.message}`, 'err');
  } finally {
    stage.classList.remove('is-loading');
    btn.disabled = false;
    btn.textContent = 'Animate';
  }
}

/* ---------------------------------------------------------- generation */

async function startGeneration() {
  const btn = $('#generate');
  const config = readConfig();

  btn.disabled = true;
  btn.textContent = 'Starting…';

  try {
    const job = await api('/api/jobs', { method: 'POST', body: config });
    state.job = job.id;
    $('#run-panel').hidden = false;
    $('#run-log').innerHTML = '';
    $('#run-result').innerHTML = '';
    $('#run-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    followJob(job.id);
    toast(`Job ${job.id} started — ${config.count} token(s).`, 'info');
  } catch (err) {
    toast(err.message, 'err', 9000);
    btn.disabled = false;
    btn.textContent = 'Generate collection';
  }
}

function followJob(id) {
  const source = new EventSource(`/api/jobs/${id}/events`);
  const started = Date.now();

  const tick = setInterval(() => {
    $('#run-elapsed').textContent = `${((Date.now() - started) / 1000).toFixed(0)}s elapsed`;
  }, 1000);

  const finish = () => {
    clearInterval(tick);
    source.close();
    $('#generate').disabled = false;
    $('#generate').textContent = 'Generate collection';
  };

  source.onmessage = (event) => {
    const e = JSON.parse(event.data);

    if (e.type === 'progress' || e.type === 'state') {
      const pct = e.total ? (e.done / e.total) * 100 : 0;
      $('#progress-bar').style.width = `${pct}%`;
      $('#run-count').textContent = `${e.done} / ${e.total}`;
      $('#run-message').textContent = e.message ?? e.phase;

      if (e.tokenId) {
        const line = document.createElement('div');
        line.className = 'new';
        line.textContent = `#${String(e.tokenId).padStart(4, '0')}  ${e.message}${e.rarityTier ? `  [${e.rarityTier}]` : ''}`;
        const log = $('#run-log');
        log.append(line);
        log.scrollTop = log.scrollHeight;
      }
    }

    if (e.type === 'done') {
      $('#progress-bar').style.width = '100%';
      renderRunResult(e.result);
      toast(`Generated ${e.result.summary.count} tokens.`, 'ok');
      refreshCollections();
      finish();
    }

    if (e.type === 'error') {
      toast(`Generation failed: ${e.error}`, 'err', 12000);
      $('#run-message').textContent = e.error;
      finish();
    }
  };

  source.onerror = () => {
    // A completed job closes the stream from the server side; only shout if the
    // run had not reported a result yet.
    if ($('#run-result').childElementCount === 0) toast('Lost the progress stream.', 'err');
    finish();
  };
}

function renderRunResult(result) {
  const { summary, slug, warnings } = result;
  $('#run-result').innerHTML = `
    <div class="kv-readout" style="margin-top:14px">
      <div class="row"><span>collection</span><b>${slug}</b></div>
      <div class="row"><span>tokens</span><b>${summary.count} (${summary.animated} animated)</b></div>
      <div class="row"><span>cast</span><b>${summary.characters.join(', ')}</b></div>
      <div class="row"><span>provenance</span><b>${summary.provenanceHash}</b></div>
    </div>
    ${warnings.length ? `<p class="hint">${warnings.length} warning(s): ${warnings[0]}</p>` : ''}`;
  state.activeSlug = slug;
}

/* --------------------------------------------------------- collections */

async function refreshCollections() {
  try {
    const { collections } = await api('/api/collections');
    state.collections = collections;
    $('#collection-list').innerHTML = collections.length
      ? collections.map((c) => `
          <div class="collection-card" data-slug="${c.slug}">
            <h3>${c.name} <small>${c.symbol}</small></h3>
            <div class="meta">${c.supply} tokens · ${c.animated} animated</div>
            <div class="cid">${c.uris.metadataCid ? `metadata ${c.uris.metadataCid}` : 'not pinned yet'}</div>
          </div>`).join('')
      : '<p class="hint">Nothing generated yet.</p>';

    $$('.collection-card').forEach((card) => {
      card.addEventListener('click', () => openCollection(card.dataset.slug));
    });

    const select = $('#pin-slug');
    select.innerHTML = collections.map((c) => `<option value="${c.slug}">${c.name} (${c.supply})</option>`).join('');
    if (state.activeSlug) select.value = state.activeSlug;
  } catch (err) {
    toast(err.message, 'err');
  }
}

async function openCollection(slug) {
  state.activeSlug = slug;
  $$('.collection-card').forEach((c) => c.classList.toggle('is-active', c.dataset.slug === slug));

  const { manifest } = await api(`/api/collections/${slug}`);
  $('#gallery-panel').hidden = false;
  $('#gallery-title').textContent = `${manifest.collection.name} · ${manifest.tokens.length} tokens`;
  $('#gallery-provenance').textContent = manifest.provenanceHash.slice(0, 18) + '…';

  $('#gallery').innerHTML = manifest.tokens.map((t) => {
    const ext = t.animated ? 'gif' : 'png';
    return `
      <div class="card">
        <img loading="lazy" src="/api/files/${slug}/images/${t.tokenId}.${ext}" alt="${t.character} #${t.tokenId}">
        <div class="info">
          <span class="who" title="${t.character}">${t.character}</span>
          <span class="id">#${t.tokenId}${t.animated ? ' <span class="anim">MOV</span>' : ''}</span>
        </div>
      </div>`;
  }).join('');
}

/* --------------------------------------------------------------- chain */

function chainLog(message, kind = 'info') {
  const line = document.createElement('div');
  line.className = kind;
  line.textContent = `${new Date().toLocaleTimeString()}  ${message}`;
  const box = $('#chain-log');
  box.append(line);
  box.scrollTop = box.scrollHeight;
}

function wireChain() {
  $('#network').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    state.network = btn.dataset.value;
    $$('#network button').forEach((b) => b.classList.toggle('is-active', b === btn));
    refreshWallet();
    refreshChainStatus();
  });

  $('#refresh-wallet').addEventListener('click', () => { refreshWallet(); refreshChainStatus(); });
  $('#refresh-collections').addEventListener('click', refreshCollections);

  $('#do-pin').addEventListener('click', () => guard('#do-pin', async () => {
    const provider = $('#pin-provider').value;
    const token = $('#pin-token').value.trim();
    chainLog(`pinning ${$('#pin-slug').value} via ${provider}…`);
    const result = await api('/api/pin', {
      method: 'POST',
      body: {
        slug: $('#pin-slug').value,
        provider,
        token: provider === 'pinata' ? token : undefined,
        apiUrl: provider === 'kubo' ? token : undefined,
        publicUrl: provider === 'vault' ? token || undefined : undefined,
      },
    });
    chainLog(`images  ${result.images.uri ?? result.images.cid ?? '(local only)'}`, 'ok');
    chainLog(`metadata ${result.metadata.uri ?? result.metadata.cid ?? '(local only)'}`, 'ok');
    for (const i of result.images.instructions ?? []) chainLog(i, 'info');
    if (result.uris?.baseTokenURI) {
      $('#base-uri').value = result.uris.baseTokenURI;
      chainLog(`baseTokenURI ${result.uris.baseTokenURI}`, 'ok');
    }
    markStep('pin');
    refreshCollections();
  }));

  $('#do-deploy').addEventListener('click', () => guard('#do-deploy', async () => {
    const dryRun = $('#deploy-dry').checked;
    chainLog(`${dryRun ? 'estimating' : 'deploying'} on ${state.network}…`);
    const record = await api('/api/chain/deploy', {
      method: 'POST',
      body: { network: state.network, slug: $('#pin-slug').value || undefined, dryRun },
    });
    if (record.dryRun) {
      chainLog(`estimate ok — gas ${record.gasLimit}, cost ${record.cost} wei`, 'info');
      toast('Dry run succeeded. Untick "dry run" to deploy for real.', 'ok');
    } else {
      chainLog(`deployed at ${record.address}`, 'ok');
      chainLog(record.explorer, 'info');
      toast(`Deployed at ${shortAddress(record.address)}`, 'ok');
      markStep('deploy');
      refreshChainStatus();
    }
  }));

  $('#do-verify').addEventListener('click', () => guard('#do-verify', async () => {
    chainLog('submitting source to the explorer…');
    const result = await api('/api/chain/verify', { method: 'POST', body: { network: state.network } });
    chainLog(`${result.status} — ${result.url}`, 'ok');
    toast(`Source ${result.status}.`, 'ok');
    markStep('verify');
  }));

  $('#do-baseuri').addEventListener('click', () => guard('#do-baseuri', async () => {
    const baseURI = $('#base-uri').value.trim();
    const result = await api('/api/chain/base-uri', {
      method: 'POST',
      body: { network: state.network, baseURI: baseURI || undefined },
    });
    chainLog(`baseTokenURI set to ${result.uri.uri}`, 'ok');
    markStep('baseuri');
    refreshChainStatus();
  }));

  $('#do-mint').addEventListener('click', () => guard('#do-mint', async () => {
    const to = $('#mint-to').value.trim();
    const qty = $('#mint-qty').value;
    const recipients = $('#mint-recipients').value.trim();
    chainLog(recipients ? 'minting to recipients list…' : `minting ${qty || 'all remaining'} to ${to}…`);
    const result = await api('/api/chain/mint', {
      method: 'POST',
      body: {
        network: state.network,
        to,
        recipients: recipients || undefined,
        quantity: qty ? Number(qty) : undefined,
        batchSize: Number($('#mint-batch').value) || undefined,
      },
    });
    chainLog(`minted ${result.minted}, supply now ${result.totalSupply}`, 'ok');
    toast(`Minted ${result.minted} to ${shortAddress(to)}.`, 'ok');
    markStep('mint');
    refreshChainStatus();
  }));
}

async function refreshHosting() {
  const el = $('#hosting-status');
  const btn = $('#do-hosting');
  try {
    const h = await api('/api/vault/hosting');
    if (h.publicUrl) { el.innerHTML = `hosting: <a href="${h.publicUrl}" target="_blank" rel="noopener">${h.publicUrl}</a>`; btn.hidden = true; return; }
    if (h.gh) { el.textContent = `no public host yet — gh logged in as ${h.gh}; ship will create it, or click:`; btn.hidden = false; return; }
    el.textContent = h.ghInstalled
      ? 'no public host yet — run "gh auth login" once in a terminal (free GitHub account), then Ship creates it automatically'
      : 'no public host yet — install GitHub CLI (cli.github.com), run "gh auth login", then Ship creates it automatically';
    btn.hidden = true;
  } catch (err) { el.textContent = err.message; }
}

function wireShip() {
  $('#do-hosting').addEventListener('click', () => guard('#do-hosting', async () => {
    const r = await api('/api/vault/setup', { method: 'POST', body: {} });
    shipLog(`hosting ready: ${r.publicUrl} (${r.url})`, 'ok');
    toast(`Free hosting live at ${r.publicUrl}`, 'ok');
    refreshHosting();
  }));

  $('#freeze-confirm').addEventListener('change', (e) => { $('#do-freeze').disabled = !e.target.checked; });
  $('#do-freeze').addEventListener('click', () => guard('#do-freeze', async () => {
    chainLog(`freezing metadata on ${state.network}…`);
    const r = await api('/api/chain/freeze', { method: 'POST', body: { network: state.network } });
    chainLog(`frozen at ${r.baseURI} (tx ${r.hash})`, 'ok');
    toast('Metadata frozen.', 'ok');
    markStep('freeze');
    $('#freeze-confirm').checked = false;
    $('#do-freeze').disabled = true;
    refreshChainStatus();
  }));

  $('#do-ship').addEventListener('click', () => guard('#do-ship', async () => {
    const networks = $$('#ship-networks input:checked').map((i) => i.value);
    if (!networks.length) throw new Error('Pick at least one network.');
    const dryRun = $('#ship-dry').checked;
    const to = $('#ship-to').value.trim();
    if (!dryRun && networks.some((n) => n !== 'coston2')) {
      const ok = window.confirm(`This will spend real ${networks.filter((n) => n !== 'coston2').join(' and ')} funds to pin, deploy, verify and mint. Continue?`);
      if (!ok) return;
    }
    const log = $('#ship-log');
    log.innerHTML = '';
    const { id } = await api('/api/chain/ship', {
      method: 'POST',
      body: { networks, to, dryRun, freeze: $('#ship-freeze').checked ? true : undefined, publicUrl: $('#ship-public-url').value.trim() || undefined },
    });
    await followShip(id);
    refreshFunding();
    refreshChainStatus();
    refreshLedger();
  }));
}

function shipLog(text, kind = 'info') {
  const line = document.createElement('div');
  line.className = kind;
  line.textContent = text;
  const box = $('#ship-log');
  box.append(line);
  box.scrollTop = box.scrollHeight;
}

/** Follow a ship job over SSE until it ends; resolves on done, rejects on error. */
function followShip(id) {
  return new Promise((resolve, reject) => {
    const source = new EventSource(`/api/jobs/${id}/events`);
    let step = null;
    $('#ship-state').textContent = `job ${id} running…`;
    source.onmessage = (event) => {
      const e = JSON.parse(event.data);
      if (e.type === 'progress') {
        if (e.step && e.step !== step) { step = e.step; shipLog(`[${e.network}] ${e.step}`, 'step'); }
        if (e.phase === 'plan') for (const [k, v] of Object.entries(e.plan)) shipLog(`  ${k.padEnd(10)} ${Array.isArray(v) ? v.join(', ') || '-' : v}`);
        else if (e.phase === 'dry-run') shipLog(`  deploy estimate: ${e.estimate.error ? 'ERROR ' + e.estimate.error : e.estimate.gas + ' gas ~ ' + e.estimate.cost}`);
        else if (e.phase === 'pinned') shipLog(`  set ${e.cid} (${e.files} files)${e.url ? ' -> ' + e.url : ''}`, 'ok');
        else if (e.phase === 'verified') shipLog(`  host serves exact bytes: ${e.url}`, 'ok');
        else if (e.phase === 'pushed') shipLog(`  pushed to ${e.remote}`, 'ok');
        else if (e.phase === 'repo-created' || e.phase === 'repo-exists') shipLog(`  github repo ${e.url}`, 'ok');
        else if (e.phase === 'pages') shipLog(`  public url ${e.publicUrl}`, 'ok');
        else if (e.phase === 'manual') shipLog(`  ${e.hint}`);
        else if (e.phase === 'sent') shipLog(`  tx ${e.url ?? e.hash}`);
        else if (e.phase === 'mined') shipLog(`  mined ${e.label ?? e.method ?? ''} gas ${e.gasUsed}`, 'ok');
        else if (e.phase === 'skip') shipLog('  already done, skipped');
        else if (e.phase === 'failed') shipLog(`  failed: ${e.error}`, 'err');
        else if (e.phase === 'poll') shipLog(`  verify: ${e.result}`);
        else if (e.phase === 'done' && e.summary) {
          const s = e.summary;
          shipLog(`[${s.network}] SHIPPED ${s.contract}`, 'ok');
          shipLog(`  ${s.explorer}`);
          for (const t of s.tokens ?? []) shipLog(`  #${t.id} ${t.url}`);
          shipLog(`  tokenURI(1) ${s.check.tokenURI ?? '-'}  ${s.check.metadataValid ? 'metadata valid' : 'unchecked: ' + s.check.errors.join('; ')}`);
        }
      } else if (e.type === 'done') {
        $('#ship-state').textContent = 'finished';
        shipLog('finished', 'ok');
        source.close();
        resolve(e.result);
      } else if (e.type === 'error') {
        $('#ship-state').textContent = 'failed';
        shipLog(e.error, 'err');
        source.close();
        reject(new Error(e.error));
      }
    };
    source.onerror = () => { source.close(); reject(new Error('lost connection to the ship job')); };
  });
}

async function refreshFunding() {
  const tbody = $('#funding-table tbody');
  try {
    const { address, rows } = await api('/api/chain/funding');
    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td>${r.network}</td>
        <td>${r.balanceText} / ${r.recommendedText}</td>
        <td class="${r.funded ? 'ok' : 'warn'}">${r.funded ? 'funded' : `send ${r.shortfallText}`}${!r.funded && r.faucet ? ` · <a href="${r.faucet}" target="_blank" rel="noopener">faucet</a>` : ''}</td>
      </tr>`).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="3" class="hint">${err.message}</td></tr>`;
  }
}

/** Run an async handler with the button disabled and errors surfaced. */
async function guard(selector, fn) {
  const btn = $(selector);
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'working…';
  try {
    await fn();
  } catch (err) {
    chainLog(err.message, 'err');
    toast(err.message, 'err', 10000);
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

function markStep(step) {
  const li = $(`.steps li[data-step="${step}"]`);
  if (li) li.classList.add('is-done');
}

async function refreshWallet() {
  const chip = $('#wallet-chip');
  const dot = $('.dot', chip);

  try {
    const w = await api(`/api/chain/wallet?network=${state.network}`);
    if (w.error) {
      dot.dataset.state = 'error';
      $('#wallet-text').textContent = 'no PRIVATE_KEY';
      $('#wallet-address').textContent = '—';
      $('#wallet-balance').textContent = '—';
      $('#wallet-hint').textContent = w.error;
      return;
    }
    dot.dataset.state = w.funded ? 'ok' : 'warn';
    $('#wallet-text').textContent = `${shortAddress(w.address)} · ${w.balance}`;
    $('#wallet-address').textContent = w.address;
    $('#wallet-balance').textContent = w.balance;
    $('#wallet-hint').textContent = w.funded
      ? ''
      : `Not funded.${w.faucet ? ` Faucet: ${w.faucet}` : ' Send gas to this address before deploying.'}`;
  } catch (err) {
    dot.dataset.state = 'error';
    $('#wallet-text').textContent = 'wallet unavailable';
    $('#wallet-hint').textContent = err.message;
  }
}

async function refreshChainStatus() {
  const box = $('#chain-status');
  try {
    const s = await api(`/api/chain/status?network=${state.network}`);
    $('#chain-contract').textContent = shortAddress(s.address);
    box.innerHTML = `
      <div class="row"><span>contract</span><b>${s.address}</b></div>
      <div class="row"><span>name</span><b>${s.name} (${s.symbol})</b></div>
      <div class="row"><span>supply</span><b>${s.totalSupply} / ${s.maxSupply}</b></div>
      <div class="row"><span>base URI</span><b>${s.baseTokenURI || '(unset)'}</b></div>
      <div class="row"><span>metadata</span><b>${s.metadataFrozen ? 'frozen' : 'mutable'}</b></div>
      <div class="row"><span>royalty</span><b>${s.royaltyBps / 100}%</b></div>
      <div class="row"><span>owner</span><b>${s.isOwner ? 'you' : s.owner}</b></div>
      <div class="row"><span>provenance</span><b>${s.provenanceHash}</b></div>`;
    if (s.totalSupply > 0) markStep('mint');
    if (s.metadataFrozen) markStep('freeze');
    if (s.baseTokenURI) markStep('baseuri');
    markStep('deploy');
  } catch {
    $('#chain-contract').textContent = 'not deployed';
    box.innerHTML = '<p class="hint">Nothing deployed on this network yet.</p>';
  }
}

/* -------------------------------------------------------------- ledger */

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = (s, n = 6) => (s ? `${s.slice(0, n + 2)}…${s.slice(-4)}` : '—');

function wireLedger() {
  $('#refresh-ledger').addEventListener('click', refreshLedger);
  $('#ledger-network').addEventListener('change', refreshLedger);
}

async function refreshLedger() {
  const net = $('#ledger-network').value;
  const tbody = $('#ledger-table tbody');
  try {
    const [stats, { tokens }, { deployments }] = await Promise.all([
      api('/api/registry/stats'),
      api(`/api/registry/tokens${net ? `?network=${net}` : ''}`),
      api('/api/registry/deployments'),
    ]);

    $('#ledger-stats').innerHTML = [
      ['tokens', stats.tokens], ['unique DNA', stats.uniqueDna], ['unique images', stats.uniqueImages],
      ['animated', stats.animated], ['minted', stats.minted], ['collections', stats.collections], ['deployments', stats.deployments],
    ].map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join('');

    tbody.innerHTML = tokens.length ? tokens.map((t) => `
      <tr>
        <td>${esc(t.collectionSlug)}</td>
        <td>${t.tokenId}</td>
        <td>${esc(t.characterName)} <small class="hint">${esc(t.element ?? '')}</small></td>
        <td>${esc(t.rarityTier ?? '')}</td>
        <td>${t.animated ? 'GIF' : 'PNG'}</td>
        <td class="mono" title="${esc(t.dna)}">${esc(t.dnaHash)}</td>
        <td>${esc(t.network ?? '—')}</td>
        <td class="mono">${t.contract ? `<a href="${esc(t.explorerUrl ?? '#')}" target="_blank" rel="noopener">${short(t.contract)}</a>` : '—'}</td>
        <td class="mono" title="${esc(t.recipient ?? '')}">${short(t.recipient)}</td>
        <td class="mono">${t.txHash ? `<a href="${esc(t.explorerUrl ? t.explorerUrl.replace(/\/token\/.*$/, `/tx/${t.txHash}`) : '#')}" target="_blank" rel="noopener">${short(t.txHash)}</a>` : '—'}</td>
        <td><span class="pill ${t.status}">${t.status}</span></td>
      </tr>`).join('')
      : '<tr><td colspan="11" class="hint">No tokens recorded yet — generate a collection in Forge.</td></tr>';

    const dbody = $('#ledger-deployments tbody');
    dbody.innerHTML = deployments.length ? deployments.map((d) => `
      <tr>
        <td>${esc(d.network)}</td>
        <td class="mono"><a href="${esc(d.explorer ?? '#')}" target="_blank" rel="noopener">${esc(d.contract)}</a></td>
        <td>${esc(d.collectionSlug)}</td>
        <td class="mono">${esc(d.baseTokenURI ?? '(unset)')}</td>
        <td>${d.verified ? '✓' : '—'}</td>
        <td>${d.frozen ? '❄ frozen' : 'mutable'}</td>
        <td>${esc((d.deployedAt ?? '').slice(0, 19).replace('T', ' '))}</td>
      </tr>`).join('')
      : '<tr><td colspan="7" class="hint">None yet.</td></tr>';
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="11" class="hint">Ledger unavailable: ${esc(err.message)}</td></tr>`;
  }
}

boot();
