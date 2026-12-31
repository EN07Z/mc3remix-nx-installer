# mc3remix-nx-installer

Browser-based Nintendo Switch SD package builder for **Midnight Club 3: DUB Edition Remix** ([EN07Z/mc3remix-nx](https://github.com/EN07Z/mc3remix-nx)).
- **Web Installer:** **https://en07z.github.io/mc3remix-nx-installer/**
- **Release:** `v1.0.0` (title `Midnight Club 3: DUB Edition Remix`, author `Laure Ladastra, EN07Z`, native Deko3D renderer)

Everything runs locally in your browser — nothing from your game disc is uploaded.

## What It Builds From Your Game Files

From your own original Xbox *Midnight Club 3: DUB Edition Remix* `.iso` / `.xiso` (`lib/xiso.js`) or extracted game folder (`default.xbe`, `assets_x.dat`, `banks.dat`, `video/`), the installer generates `mc3remix-nx.zip` (`switch/mc3remix-nx/`):

- **Game Verification (`lib/game_check.js`):** Verifies the `XBEH` header, Title ID (`54540079`), exact 64-bit FNV-1a hash of `default.xbe` (**PAL Europe** `4438fd3ef9473ce0` or **NTSC-U USA** `b9644e6610d2f14a`), and required disc files before packaging.
- **Native Deko3D Release Bundle (`release/`):** Packages the universal `mc3remix-nx.nro` (`v1.0.0`, uses `game/` and supports both PAL Europe and NTSC-U USA discs), the precompiled `381`-module Maxwell DKSH shader pack (`shaders/mc3dub.dkpk`, `477.0 KiB`), optional default `mcdub3remix_env.txt`, and `README.txt` directly alongside your disc files. (Because `mc3dub.dkpk` is precompiled, no slow browser shader compilation is required.)
- **Optional Cleanup:** Skips unneeded Xbox update/system files (`dashupdate.xbe`, `update.xbe`, `downloader.xbe`, `TDATA/`, `$SystemUpdate/`) by default, saving ~60 MB on the SD card.
- **Optional `.lz4b` Compression (`lib/lz4b.js`, `pack_worker.js`, `wasm/`):** Compresses game assets across all CPU cores in WebAssembly using the same `.lz4b` block-compressed format as [rr6-nx-installer](https://github.com/ChanseyIsTheBest/rr6-nx-installer) (**LZ4 HC level 9**, 256 KB blocks for `assets_x.dat`, `assets_x.dat_2`, `*.xbpf`, `*.xbck`; **ZXC level 7**, 512 KB blocks for `banks.dat`, `*.xwb`, `*.xsb`), saving ~1.3 GB on the SD card with lossless, transparent on-demand decompression in `mc3remix-nx`. `default.xbe`, `.bik` movies, and already-compressed archives (`assets_x.dat_1`/`_3`/`_4`/`_5`) are copied as-is.
- **Streamed Download (`sw.js`, `lib/zip.js`):** Streams `mc3remix-nx.zip` directly to disk using ZIP64 without holding the archive in browser memory.

## How to Use

1. Open **https://en07z.github.io/mc3remix-nx-installer/** in **Chrome** or **Edge** (do not use embedded in-app webviews).
2. Choose your original Xbox `.iso` / `.xiso` or extracted *Midnight Club 3: DUB Edition Remix* folder.
3. Click **Create mc3remix-nx.zip**.
4. Extract `mc3remix-nx.zip` to the root of your Switch SD card (`sdmc:/switch/mc3remix-nx/`). If upgrading from an earlier build, rename `sdmc:/switch/mcdub3remix-nx/` to `sdmc:/switch/mc3remix-nx/` first to keep your saves and settings.
5. Launch via **Title Takeover** (hold **R** while opening an installed game), or in **Sphaira** find the game, press **X** to open Options, choose **Install Forwarder**, make sure **Address Space** is set to **39-bit**, choose **Create Forwarder**, and start it from the Home Screen.

## Project Structure

| Path | Purpose |
| --- | --- |
| `game.json` | Game manifest rules (`mc3remix-nx`, EUR/USA FNV-1a hashes, required files, optional skips, UI text) |
| `index.html`, `app.js`, `icon.jpg` | Installer UI, disc/folder selection, verification display, streaming download trigger |
| `sw.js` | Service Worker pull-driven ZIP streaming download |
| `lib/xiso.js` | Original Xbox / XGD1 XDVDFS disc image reader |
| `lib/game_check.js` | `XBEH` header + 64-bit FNV-1a edition validator |
| `lib/zip.js` | Streaming ZIP64 writer (including unknown-length `addStream()` for compressed entries) |
| `lib/lz4b.js`, `pack_worker.js`, `wasm/` | `.lz4b` block-compressed packer (LZ4 1.10.0 HC + ZXC 0.15.0 WebAssembly encoders from `rr6-nx-installer`) |
| `release/` | Shipped `mc3remix-nx.nro` (`1.0.0`, universal EUR + USA), `shaders/mc3dub.dkpk`, `mcdub3remix_env.txt`, `README.txt`, `manifest.json` |
| `test/verify_installer.mjs` | Node verification test against an extracted disc folder |

## Testing Locally

```bash
python serve.py 8195 .
node test/verify_installer.mjs <path-to-extracted-game-folder>
```

Outputs in `test/out_*` and `*.zip` contain game-derived files and must never be committed or distributed.

## Credits & License
- Third-party components are credited in [NOTICES.md](NOTICES.md).
- Licensed under **GPL-3.0** (see [LICENSE](LICENSE)).
