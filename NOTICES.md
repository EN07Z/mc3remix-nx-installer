# Third-party notices

`mc3remix-nx-installer` follows the architecture and UI layout of [renut_nx_ultimate_installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer), [juiced2-nx-installer](https://github.com/EN07Z/juiced2-nx-installer), and [itc-nx-installer](https://github.com/EN07Z/itc-nx-installer) (GPL-3.0).

| Component | Where | License |
| --- | --- | --- |
| `renut_nx_ultimate_installer` / `banjo-nx-installer` / `rr6-nx-installer` / `juiced2-nx-installer` / `itc-nx-installer`: page layout, streaming ZIP64 writer, XDVDFS disc image reader, local test server | `index.html`, `lib/xiso.js`, `lib/zip.js`, `serve.py` | GPL-3.0 |
| [nfsmw-nx-installer](https://github.com/StevensND/nfsmw-nx-installer) by StevensND: streaming download Service Worker | `sw.js` | GPL-3.0 |
| [rr6-nx-installer](https://github.com/ChanseyIsTheBest/rr6-nx-installer) by ChanseyIsTheBest: `.lz4b` block-compressed container format, multi-worker packer, and WebAssembly codec builds | `lib/lz4b.js`, `pack_worker.js`, `wasm/` | GPL-3.0 |
| [LZ4](https://github.com/lz4/lz4) 1.10.0 by Yann Collet | `wasm/lz4.*`, `wasm/src/lz4/LICENSE` | BSD 2-Clause |
| [ZXC](https://github.com/hellobertrand/zxc) 0.15.0 by Bertrand Lebonnois (bundles [rapidhash](https://github.com/Nicoshev/rapidhash), MIT) | `wasm/zxc.*`, `wasm/src/zxc/LICENSE`, `wasm/src/zxc/THIRD_PARTY_NOTICES` | BSD 3-Clause / MIT |
| [mc3remix-nx](https://github.com/EN07Z/mc3remix-nx) (`mc3remix-nx-eur.nro`, `shaders/mc3dub.dkpk`): Midnight Club 3: DUB Edition Remix native Deko3D Switch port by Laure Ladastra & EN07Z | `release/` | See port repo (`LICENSE`, `xboxrecomp/LICENSE`) |

The `icon.jpg` is the *Midnight Club 3: DUB Edition Remix* cover artwork, © Rockstar Games / Take-Two Interactive. No game code or disc data is included in this repository.
