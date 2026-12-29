// Packing worker for .lz4b blocks using LZ4 1.10.0 HC and ZXC 0.15.0 in WebAssembly.
// Adapted from rr6-nx-installer (GPL-3.0).
import createLz4Module from './wasm/lz4.mjs';
import createZxcModule from './wasm/zxc.mjs';

const [lz4, zxc] = await Promise.all([createLz4Module(), createZxcModule()]);
const room = {
  lz4: { size: 0, src: 0, dst: 0 },
  zxc: { size: 0, src: 0, dst: 0 },
};

function buffers(name, m, size, dstSize) {
  const r = room[name];
  if (size > r.size) {
    if (r.src) {
      m[`_${name}_free`](r.src);
      m[`_${name}_free`](r.dst);
    }
    r.size = size;
    r.src = m[`_${name}_malloc`](size);
    r.dst = m[`_${name}_malloc`](dstSize);
  }
  return r;
}

self.onmessage = ({ data }) => {
  const { id, bytes, codec, level, block } = data;
  let n;
  let m;
  let r;
  if (codec === 'zxc') {
    m = zxc;
    r = buffers('zxc', zxc, bytes.length, zxc._zxc_bound(Math.max(bytes.length, block)));
    zxc.HEAPU8.set(bytes, r.src);
    n = zxc._zxc_pack(r.src, bytes.length, r.dst, zxc._zxc_bound(bytes.length), level, block);
  } else {
    m = lz4;
    r = buffers('lz4', lz4, bytes.length, bytes.length);
    lz4.HEAPU8.set(bytes, r.src);
    // room for one byte less than raw length: 0 means store block uncompressed
    n = lz4._lz4_compress(r.src, bytes.length, r.dst, bytes.length - 1, level);
  }
  const out = n > 0 ? m.HEAPU8.slice(r.dst, r.dst + n) : bytes;
  self.postMessage({ id, bytes: out }, [out.buffer]);
};

self.postMessage({ ready: true, version: lz4._lz4_version(), zxcVersion: zxc._zxc_version() });
