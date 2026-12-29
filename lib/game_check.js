// Verifies an original Xbox Midnight Club 3: DUB Edition Remix disc image or folder.
// Checks XBEH magic, Title ID (0x54540079), exact 64-bit FNV-1a hash of default.xbe
// (matching config/remix/xbe_editions.h), and required disc files from game.json.

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK64 = 0xffffffffffffffffn;

export function fnv1a64Hex(bytes) {
  let h = FNV_OFFSET;
  for (let i = 0; i < bytes.length; i++) {
    h ^= BigInt(bytes[i]);
    h = (h * FNV_PRIME) & MASK64;
  }
  return h.toString(16).padStart(16, '0');
}

export function parseXbeHeader(bytes) {
  if (bytes.length < 0x120) return null;
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'XBEH') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const baseAddr = view.getUint32(0x104, true);
  const certVa = view.getUint32(0x118, true);
  const certOff = certVa - baseAddr;
  if (certOff < 0 || certOff + 0x60 > bytes.length) return null;
  const titleId = view.getUint32(certOff + 0x08, true);
  const titleBytes = bytes.subarray(certOff + 0x0c, certOff + 0x0c + 80);
  let title = '';
  for (let i = 0; i + 1 < titleBytes.length; i += 2) {
    const ch = titleBytes[i] | (titleBytes[i + 1] << 8);
    if (ch === 0) break;
    title += String.fromCharCode(ch);
  }
  const region = view.getUint32(certOff + 0xa0, true);
  const version = certOff + 0xb0 <= bytes.length ? view.getUint32(certOff + 0xac, true) : 0;
  return {
    magic,
    titleId,
    titleIdHex: titleId.toString(16).padStart(8, '0').toUpperCase(),
    title,
    region,
    version,
  };
}

// files: [{ path, size, readAll: () => Promise<Uint8Array> }]
export async function checkGameFiles(files, gameCfg) {
  const byLower = new Map();
  for (const f of files) {
    byLower.set(f.path.replace(/\\/g, '/').toLowerCase(), f);
  }

  const xbeEntry = byLower.get('default.xbe');
  if (!xbeEntry) {
    return {
      ok: false,
      error: 'Missing default.xbe. Choose a Midnight Club 3: DUB Edition Remix Xbox disc image (.iso) or extracted game folder.',
    };
  }

  const missing = [];
  for (const need of gameCfg.needs || []) {
    if (!byLower.has(need.toLowerCase())) missing.push(need);
  }
  if (missing.length) {
    return {
      ok: false,
      error: `Missing required game file(s): ${missing.join(', ')}.`,
    };
  }

  const xbeBytes = await xbeEntry.readAll();
  const hdr = parseXbeHeader(xbeBytes);
  if (!hdr) {
    return {
      ok: false,
      error: 'default.xbe is not a valid original Xbox executable (missing XBEH header).',
    };
  }
  if (hdr.titleIdHex !== gameCfg.title_id.toUpperCase()) {
    return {
      ok: false,
      error: `Wrong game: found "${hdr.title || 'unknown'}" (Title ID ${hdr.titleIdHex}), expected Midnight Club 3: DUB Edition Remix (${gameCfg.title_id.toUpperCase()}).`,
    };
  }

  const hash = fnv1a64Hex(xbeBytes);
  for (const [key, ed] of Object.entries(gameCfg.editions || {})) {
    if (ed.fnv1a64.toLowerCase() === hash) {
      return {
        ok: true,
        edition: key,
        folder: ed.folder,
        label: ed.label,
        fnv1a64: hash,
        xbeTitle: hdr.title,
        titleIdHex: hdr.titleIdHex,
      };
    }
  }

  return {
    ok: false,
    error: `Unsupported default.xbe hash (${hash}) for "${hdr.title}" (Title ID ${hdr.titleIdHex}). Expected retail Midnight Club 3: DUB Edition Remix PAL (Europe) or NTSC-U (USA) — the original non-Remix DUB Edition uses a different executable.`,
  };
}
