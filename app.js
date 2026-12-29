import { listXiso } from './lib/xiso.js';
import { checkGameFiles } from './lib/game_check.js';
import { ZipWriter, zipSize } from './lib/zip.js';

const $ = (id) => document.getElementById(id);

const state = {
  game: null,
  manifest: null,
  files: null,      // [{ path, size, readChunks, readAll }]
  detected: null,   // { ok, edition, folder, label, fnv1a64, ... }
  busy: false,
};

function fmtBytes(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} GB`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} KB`;
  return `${n} B`;
}

function log(msg, isError = false) {
  const el = $('log');
  const line = document.createElement('div');
  line.textContent = msg;
  if (isError) line.className = 'error';
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

function setDetected(html, ok) {
  const el = $('detected');
  el.hidden = false;
  el.className = `detected ${ok ? 'good' : 'bad'}`;
  el.innerHTML = html;
}

function updateCreateButton() {
  $('create').disabled = state.busy || !(state.detected && state.detected.ok && state.manifest);
}

function makeSkipper() {
  if (!$('skip-updates').checked) return () => false;
  const regs = (state.game.skip_optional || []).map((p) => new RegExp(p, 'i'));
  return (path) => regs.some((r) => r.test(path));
}

function readBlobChunks(blob, chunkSize = 4 * 1024 * 1024) {
  return (async function* () {
    for (let off = 0; off < blob.size; off += chunkSize) {
      const slice = blob.slice(off, Math.min(off + chunkSize, blob.size));
      yield new Uint8Array(await slice.arrayBuffer());
    }
  })();
}

async function handleIso(file) {
  $('log').textContent = '';
  $('chosen').textContent = `Disc image: ${file.name} (${fmtBytes(file.size)})`;
  state.files = null;
  state.detected = null;
  updateCreateButton();

  try {
    const read = async (off, len) => new Uint8Array(await file.slice(off, off + len).arrayBuffer());
    const entries = await listXiso(read, file.size);
    if (!entries) {
      setDetected('Not a recognized Xbox disc image (missing XDVDFS header). Try another .iso or choose an extracted folder.', false);
      return;
    }
    const files = entries.map((e) => ({
      path: e.path.replace(/\\/g, '/'),
      size: e.size,
      readAll: () => read(e.offset, e.size),
      readChunks: () => readBlobChunks(file.slice(e.offset, e.offset + e.size)),
    }));
    await verifyFiles(files);
  } catch (err) {
    setDetected(`Failed to read disc image: ${err.message}`, false);
  }
}

async function handleFolder(fileList) {
  $('log').textContent = '';
  const arr = Array.from(fileList || []);
  if (!arr.length) return;
  const rootPrefix = arr[0].webkitRelativePath.split('/')[0] + '/';
  $('chosen').textContent = `Folder: ${rootPrefix.slice(0, -1)} (${arr.length} files)`;
  state.files = null;
  state.detected = null;
  updateCreateButton();

  const files = arr.map((f) => {
    const rel = f.webkitRelativePath.startsWith(rootPrefix)
      ? f.webkitRelativePath.slice(rootPrefix.length)
      : f.name;
    return {
      path: rel.replace(/\\/g, '/'),
      size: f.size,
      readAll: async () => new Uint8Array(await f.arrayBuffer()),
      readChunks: () => readBlobChunks(f),
    };
  });
  await verifyFiles(files);
}

async function verifyFiles(files) {
  const res = await checkGameFiles(files, state.game);
  state.files = files;
  state.detected = res;
  if (res.ok) {
    const total = files.reduce((s, f) => s + f.size, 0);
    setDetected(
      `Detected <strong>${res.xbeTitle}</strong> — ${res.label} (` +
      `FNV-1a <code>${res.fnv1a64}</code>, ${files.length} files, ${fmtBytes(total)}). ` +
      `Will package into <code>switch/${state.game.package}/${res.folder}/</code>.`,
      true,
    );
  } else {
    setDetected(res.error, false);
  }
  updateCreateButton();
}

async function registerDownload(filename, size) {
  if (!('serviceWorker' in navigator)) {
    throw new Error('This browser does not support streaming Service Worker downloads. Please use Chrome or Edge.');
  }
  const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  await navigator.serviceWorker.ready;
  let sw = reg.active || navigator.serviceWorker.controller;
  if (!sw) {
    await new Promise((resolve) => {
      const installing = reg.installing || reg.waiting;
      if (!installing) return resolve();
      installing.addEventListener('statechange', () => {
        if (installing.state === 'activated') resolve();
      });
    });
    sw = reg.active || navigator.serviceWorker.controller;
  }
  if (!sw) throw new Error('Could not activate download Service Worker. Reload the page and try again.');

  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const channel = new MessageChannel();
  const ack = new MessageChannel();

  await new Promise((resolve) => {
    ack.port1.onmessage = () => resolve();
    sw.postMessage({ type: 'download', id, filename, size }, [channel.port2, ack.port2]);
  });

  // Trigger browser download via hidden iframe
  const url = new URL(`./download/${id}/${encodeURIComponent(filename)}`, location.href).href;
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = url;
  document.body.appendChild(iframe);

  // Pull-driven sink with bounded backpressure
  let closed = false;
  let pullResolve = null;
  let cancelled = false;
  const pendingPulls = [];

  channel.port1.onmessage = ({ data }) => {
    if (data.type === 'pull') {
      if (pullResolve) {
        const r = pullResolve;
        pullResolve = null;
        r();
      } else {
        pendingPulls.push(true);
      }
    } else if (data.type === 'cancel') {
      cancelled = true;
      if (pullResolve) {
        const r = pullResolve;
        pullResolve = null;
        r();
      }
    }
  };

  const keepAlive = setInterval(() => {
    sw.postMessage({ type: 'ping' });
  }, 15000);

  return {
    async write(chunk) {
      if (cancelled) throw new Error('Download was cancelled.');
      if (!pendingPulls.length) {
        await new Promise((resolve) => { pullResolve = resolve; });
      } else {
        pendingPulls.shift();
      }
      if (cancelled) throw new Error('Download was cancelled.');
      const copy = chunk.slice();
      channel.port1.postMessage({ type: 'chunk', buffer: copy.buffer }, [copy.buffer]);
    },
    async close() {
      if (closed) return;
      closed = true;
      clearInterval(keepAlive);
      channel.port1.postMessage({ type: 'end' });
      setTimeout(() => iframe.remove(), 10000);
    },
    abort(err) {
      if (closed) return;
      closed = true;
      clearInterval(keepAlive);
      channel.port1.postMessage({ type: 'error', message: err.message });
      iframe.remove();
    },
  };
}

async function fetchReleaseBytes(relPath) {
  const res = await fetch(`./release/${relPath}`);
  if (!res.ok) throw new Error(`Failed to fetch release/${relPath} (HTTP ${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

async function buildPackage() {
  state.busy = true;
  updateCreateButton();
  const bar = $('bar');
  bar.hidden = false;
  bar.value = 0;
  $('log').textContent = '';

  let sink = null;
  try {
    const pkg = state.game.package;
    const prefix = `switch/${pkg}/`;
    const skip = makeSkipper();
    const includeEnv = $('include-env').checked;

    log('Fetching release files...');
    const nroBytes = await fetchReleaseBytes(state.game.nro);
    const dkpkBytes = await fetchReleaseBytes(state.game.dkpk);
    const readmeBytes = await fetchReleaseBytes(state.game.readme_file);
    const envBytes = includeEnv ? await fetchReleaseBytes(state.game.env_file) : null;

    const staticEntries = [
      { path: `${prefix}${state.game.nro}`, bytes: nroBytes },
      { path: `${prefix}${state.game.dkpk}`, bytes: dkpkBytes },
      { path: `${prefix}${state.game.readme_file}`, bytes: readmeBytes },
    ];
    if (envBytes) {
      staticEntries.push({ path: `${prefix}${state.game.env_file}`, bytes: envBytes });
    }

    const gameFiles = state.files.filter((f) => !skip(f.path));
    const skippedCount = state.files.length - gameFiles.length;
    if (skippedCount > 0) {
      log(`Skipping ${skippedCount} Xbox update/extra file(s).`);
    }

    const gamePrefix = `${prefix}${state.detected.folder}/`;
    const manifestEntries = [
      ...staticEntries.map((e) => ({ path: e.path, size: e.bytes.length })),
      ...gameFiles.map((f) => ({ path: `${gamePrefix}${f.path}`, size: f.size })),
    ];
    const totalArchiveSize = zipSize(manifestEntries);
    const totalPayloadBytes = manifestEntries.reduce((s, e) => s + e.size, 0);

    log(`Creating ${pkg}.zip (${manifestEntries.length} files, ${fmtBytes(totalArchiveSize)})...`);
    const zipName = `${pkg}.zip`;
    sink = await registerDownload(zipName, totalArchiveSize);
    const writer = new ZipWriter(sink);

    let doneBytes = 0;
    const onChunk = (c) => {
      doneBytes += c.length;
      bar.value = Math.min(1, doneBytes / Math.max(1, totalPayloadBytes));
    };

    for (const e of staticEntries) {
      await writer.addFile(e.path, e.bytes.length, [e.bytes], onChunk);
      log(`  + ${e.path} (${fmtBytes(e.bytes.length)})`);
    }

    let lastLog = 0;
    for (let i = 0; i < gameFiles.length; i++) {
      const f = gameFiles[i];
      await writer.addFile(`${gamePrefix}${f.path}`, f.size, f.readChunks(), onChunk);
      const now = performance.now();
      if (now - lastLog > 250 || i === gameFiles.length - 1 || f.size > 50e6) {
        log(`  [${i + 1}/${gameFiles.length}] ${f.path} (${fmtBytes(f.size)})`);
        lastLog = now;
      }
    }

    const finalSize = await writer.finish();
    bar.value = 1;
    log(`Done! ${zipName} written (${fmtBytes(finalSize)}). Extract it to the root of your Switch SD card.`);
  } catch (err) {
    if (sink) sink.abort(err);
    log(`Error: ${err.message}`, true);
  } finally {
    state.busy = false;
    updateCreateButton();
  }
}

async function init() {
  state.game = await (await fetch('./game.json')).json();
  state.manifest = await (await fetch('./release/manifest.json')).json();

  document.title = `${state.game.package} web installer`;
  for (const el of document.querySelectorAll('[data-game]')) {
    el.textContent = state.game[el.dataset.game] || '';
  }
  for (const el of document.querySelectorAll('[data-text]')) {
    el.innerHTML = (state.game.texts && state.game.texts[el.dataset.text]) || '';
  }
  $('version').textContent = `${state.game.package} ${state.manifest.version}`;
  $('create').textContent = `Create ${state.game.package}.zip`;

  $('iso').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleIso(f);
  });
  $('folder').addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length) handleFolder(e.target.files);
  });
  $('create').addEventListener('click', buildPackage);
}

init().catch((err) => {
  log(`Failed to load installer metadata: ${err.message}`, true);
});
