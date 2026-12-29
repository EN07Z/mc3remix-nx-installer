// Block-compressed game file container (.lz4b), matching rr6-nx / rr6-nx-installer.
// Little-endian binary layout:
//   header, 32 bytes:  "RXLZ4BLK", u32 version (1: LZ4, 2: ZXC),
//                      u32 block_size, u64 raw_size, u32 block_count, u32 0
//   blocks:            each block back to back; incompressible blocks are stored raw
//                      (stored size == raw block length)
//   index:             u32[block_count], stored size of each block
//   footer, 16 bytes:  u64 index_offset, "RXLZ4END"

export const CODECS = {
  lz4: { version: 1, block: 256 * 1024, level: 9 },
  zxc: { version: 2, block: 512 * 1024, level: 7 },
};
export const SUFFIX = '.lz4b';

const MIN_COMPRESS_SIZE = 8192;

// Benchmarked on MC3 Remix (game-remix-eur, 2026-12-30):
//   decal_g.xbpf (334 MB): LZ4 3.6%  (75 MB/s) | ZXC 3.4%  (19 MB/s) -> lz4
//   decal.xbpf   (262 MB): LZ4 30.9% (26 MB/s) | ZXC 29.3% (6 MB/s)  -> lz4
//   rim.xbpf     (21 MB):  LZ4 25.2% (84 MB/s) | ZXC 23.7% (30 MB/s) -> lz4
//   *.xbck       (642 MB): LZ4 ~26%  (25 MB/s) | ZXC ~31%  (6 MB/s)  -> lz4
//   assets_x.dat (297 MB): LZ4 57.6% (67 MB/s) | ZXC 57.3% (49 MB/s) -> lz4
//   assets_x.dat_2 (233 MB): LZ4 41.8% (45 MB/s) | ZXC 39.0% (17 MB/s) -> lz4
//   banks.dat    (78 MB):  LZ4 93.6% | ZXC 85.1% -> zxc
//   dx/City_Walla/mx.xwb:  LZ4 98-100% | ZXC 90-98% -> zxc
//   assets_x.dat_1/3/4/5, *.bik, *.xbe: already compressed / direct-opened -> copy raw
export function codecFor(path, size) {
  if (size < MIN_COMPRESS_SIZE) return null;
  const lower = path.replace(/\\/g, '/').toLowerCase();
  const base = lower.slice(lower.lastIndexOf('/') + 1);

  if (base.endsWith('.xbe') || base.endsWith('.bik') ||
      base.endsWith('.json') || base.endsWith('.xbx') ||
      base.endsWith('.ttf') || base.endsWith('.lz4b')) {
    return null;
  }
  if (/^assets_x\.dat_[1345]$/.test(base)) {
    return null;
  }
  if (base === 'banks.dat' || base.endsWith('.xwb') || base.endsWith('.xsb')) {
    return 'zxc';
  }
  if (base.endsWith('.xbck') || base.endsWith('.xbpf') ||
      base === 'assets_x.dat' || /\.dat(_\d+)?$/.test(base)) {
    return 'lz4';
  }
  return null;
}

function ascii(s) {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function header(size, block, version = 1) {
  const h = new Uint8Array(32);
  const v = new DataView(h.buffer);
  h.set(ascii('RXLZ4BLK'), 0);
  v.setUint32(8, version, true);
  v.setUint32(12, block, true);
  v.setBigUint64(16, BigInt(size), true);
  v.setUint32(24, Math.ceil(size / block), true);
  return h;
}

export function trailer(sizes, indexOffset) {
  const t = new Uint8Array(sizes.length * 4 + 16);
  const v = new DataView(t.buffer);
  for (let i = 0; i < sizes.length; i++) v.setUint32(i * 4, sizes[i], true);
  v.setBigUint64(sizes.length * 4, BigInt(indexOffset), true);
  t.set(ascii('RXLZ4END'), sizes.length * 4 + 8);
  return t;
}

// Stream `file` ({ size, read(offset, length) -> Promise<Uint8Array> }) as an .lz4b async iterable.
// compress(bytes, codec) -> Promise<Uint8Array>: compressed block, or original bytes if not smaller.
export async function* pack(file, compress, { codec = 'lz4', inFlight = 64, onRaw = null } = {}) {
  const { block, version } = CODECS[codec];
  const count = Math.ceil(file.size / block);
  const sizes = [];
  let offset = 32;
  yield header(file.size, block, version);
  const queue = [];

  const READ = codec === 'zxc' ? 16 : 32;
  inFlight = Math.max(inFlight, READ * 2);
  let nextRead = 0;
  let pending = null;
  const readAhead = () => {
    if (pending || nextRead >= count) return;
    const first = nextRead;
    const last = Math.min(count, first + READ);
    const start = first * block;
    pending = file.read(start, Math.min(file.size, last * block) - start)
      .then((bytes) => ({ first, last, bytes }));
    nextRead = last;
  };
  readAhead();

  while (sizes.length < count) {
    while (pending && queue.length + READ <= inFlight) {
      const { first, last, bytes } = await pending;
      pending = null;
      readAhead();
      for (let b = first; b < last; ++b) {
        const raw = bytes.slice((b - first) * block, Math.min(bytes.length, (b - first + 1) * block));
        const length = raw.length;
        queue.push(compress(raw, codec).then((out) => ({ out, length })));
      }
    }
    const { out, length } = await queue.shift();
    if (out.length > length) throw new Error('compressed block larger than source block');
    sizes.push(out.length);
    offset += out.length;
    if (onRaw) onRaw(length);
    yield out;
  }
  yield trailer(sizes, offset);
}
