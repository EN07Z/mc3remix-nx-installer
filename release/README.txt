Midnight Club 3: DUB Edition Remix (Switch) -- v1.0.0
======================================================

Packaged by mc3remix-nx-installer (https://en07z.github.io/mc3remix-nx-installer/).

Folder layout:
  sdmc:/switch/mc3remix-nx/
    mc3remix-nx.nro          (v1.0.0, universal PAL Europe + NTSC-U USA, Deko3D)
    shaders/mc3dub.dkpk      (381 precompiled Maxwell DKSH modules, 477.0 KiB)
    mcdub3remix_env.txt      (optional runtime overrides)
    game/                    (your extracted original Xbox disc files; supports .lz4b)

Launch:
  Open via Title Takeover (hold R while starting an installed game), NOT applet
  mode, or in Sphaira find the game, press X (Options) -> Install Forwarder,
  set Address Space to 39-bit, choose Create Forwarder, and start it from the
  Home Screen.

Updating from an earlier build:
  Rename sdmc:/switch/mcdub3remix-nx/ to sdmc:/switch/mc3remix-nx/ and
  game-eur/ (or game-usa/) to game/ to keep your existing saves and settings.
  Delete any older mc3remix-nx-eur.nro once replaced by mc3remix-nx.nro.

Source & issues:
  https://github.com/EN07Z/mc3remix-nx
