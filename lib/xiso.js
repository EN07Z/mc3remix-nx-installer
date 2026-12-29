// Original Xbox & Xbox 360 disc image (XDVDFS, "MICROSOFT*XBOX*MEDIA") reader.
// Original Xbox Redump ISOs place the game partition at 0x18300000 (XGD1);
// trimmed/rebuilt XISOs place it at offset 0.
// From renut_nx_ultimate_installer / banjo-nx-installer (GPL-3.0).

const SECTOR = 2048;
const PARTITIONS = [0, 0x18300000, 0x2080000, 0xfd90000];
const MAGIC = 'MICROSOFT*XBOX*MEDIA';

// read(offset, length) -> Promise<Uint8Array>; size: total image size in bytes.
// Returns [{ path, offset, size }] (offset relative to the image), or null if not XDVDFS.
export async function listXiso(read, size) {
  for (const base of PARTITIONS) {
    if (base + 0x10000 + 28 > size) continue;
    const head = await read(base + 0x10000, 28);
    if (String.fromCharCode(...head.subarray(0, 20)) !== MAGIC) continue;
    const view = new DataView(head.buffer, head.byteOffset);
    const files = [];
    await walk(read, size, base, view.getUint32(20, true), view.getUint32(24, true), '', files, 0);
    return files;
  }
  return null;
}

async function walk(read, size, base, sector, length, prefix, files, depth) {
  if (depth > 32 || length === 0) return;
  const at = base + sector * SECTOR;
  if (at + length > size) {
    throw new Error('The disc image is cut short (a directory extends past its end).');
  }
  const dir = await read(at, length);
  const view = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const seen = new Set();
  const stack = [0];
  while (stack.length) {
    const off = stack.pop();
    if (seen.has(off) || off + 14 > dir.length) continue;
    seen.add(off);
    const left = view.getUint16(off, true);
    const right = view.getUint16(off + 2, true);
    if (left === 0xffff && right === 0xffff && view.getUint32(off + 4, true) === 0xffffffff) continue;
    const first = view.getUint32(off + 4, true);
    const bytes = view.getUint32(off + 8, true);
    const attributes = dir[off + 12];
    const nameLength = dir[off + 13];
    const name = new TextDecoder('latin1').decode(dir.subarray(off + 14, off + 14 + nameLength));
    if (left && left !== 0xffff) stack.push(left * 4);
    if (right && right !== 0xffff) stack.push(right * 4);
    if (!name) continue;
    const path = prefix + name;
    if (attributes & 0x10) {
      await walk(read, size, base, first, bytes, path + '/', files, depth + 1);
    } else {
      if (base + first * SECTOR + bytes > size) {
        throw new Error(`The disc image is cut short (${path}).`);
      }
      files.push({ path, offset: base + first * SECTOR, size: bytes });
    }
  }
  if (!prefix) files.sort((a, b) => (a.path < b.path ? -1 : 1));
}
