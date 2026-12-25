<p align="center">
  <img src="docs/assets/logo.png" width="124" height="124" alt="Torsion logo" />
</p>

<h1 align="center">Torsion</h1>

<p align="center">
  <strong>Cross-platform 4×4 Rubik's Cube scanner, interactive tutorial, and pure-Rust solver.</strong>
</p>

<p align="center">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-2021-orange?logo=rust&logoColor=white" />
  <img alt="Tauri v2" src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="CI" src="https://img.shields.io/badge/CI-GitHub_Actions-2088FF?logo=github-actions&logoColor=white" />
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-7A86F5" />
  <img alt="Platforms" src="https://img.shields.io/badge/Platforms-Windows%20%7C%20macOS%20%7C%20Linux-536273" />
</p>

---

## Visual Showcase

### Notation Tutorial Preview Grid

Every move card inside Torsion shows the notation code, plain-English explanation, and a looping 4×4 animation directly underneath.

| `F` — Front CW | `F'` — Front CCW | `Rw` — Right Wide CW | `OLL Parity` |
| :---: | :---: | :---: | :---: |
| <img src="docs/assets/moves/F.gif" width="160" alt="F move" /> | <img src="docs/assets/moves/Fp.gif" width="160" alt="F prime move" /> | <img src="docs/assets/moves/Rw.gif" width="160" alt="Rw wide move" /> | <img src="docs/assets/moves/oll_parity.gif" width="160" alt="OLL parity" /> |

| `r` — Inner Right Slice | `u` — Inner Up Slice | `y` — Rotate Y CW | `PLL Parity` |
| :---: | :---: | :---: | :---: |
| <img src="docs/assets/moves/inner_r.gif" width="160" alt="r inner slice" /> | <img src="docs/assets/moves/inner_u.gif" width="160" alt="u inner slice" /> | <img src="docs/assets/moves/rot_y.gif" width="160" alt="y rotation" /> | <img src="docs/assets/moves/pll_parity.gif" width="160" alt="PLL parity" /> |

> All 44 looping preview GIFs live in [`docs/assets/moves/`](docs/assets/moves/) and can be regenerated anytime with `py scripts/generate_move_gifs.py`.

### Themes & Demo Media

Torsion ships with **strictly two themes**:
- **Premium Light** — Pure Studio White (`#FFFFFF` canvas, `#F6F7F9` surfaces, `#E5E7EB` hairline borders, `#0F1115` charcoal ink)
- **Premium Dark** — Obsidian Black (`#0A0A0D` canvas, `#131318` elevated cards, `#23232B` slate borders, `#F8FAFC` stark white ink)

<!-- Replace with captured screenshots & hero GIF once recorded from the desktop app -->
- Hero demo recording hook: `docs/assets/demo.gif` *(Camera Scan → Instant Solve → 3D Playback)*
- Side-by-side themes hook: `docs/assets/theme-light.png` & `docs/assets/theme-dark.png`

---

## Features

- **Dual-Input Mode**
  - **Camera Scan Mode:** Live WebRTC webcam capture with a 4×4 alignment grid overlay, gray-world white-balance normalization, **CIE Lab** color matching, and click-to-correct tile editing before saving each face.
  - **Manual Entry Mode:** Crisp 2D unfolded net with a 6-color palette picker, live `16/16` counters, and smooth click-or-drag painting.
- **Strict State Validation**
  - Verifies total count (`96` stickers), exact per-color counts (`16` each), valid chiral corners, corner orientation sum `≡ 0 (mod 3)`, and valid 4×4 wing pairs — highlighting offending tiles directly on the net.
- **Pure-Rust 4×4 Engine**
  - 3D-verified integer permutation tables for every outer, wide, inner slice, and cube-rotation move (cached once via `OnceLock`).
  - Runs asynchronously on a background thread via `tokio::task::spawn_blocking` so the UI never freezes.
  - Detects and resolves **OLL Parity** and **PLL Parity**, returning moves grouped cleanly by stage.
- **Interactive 3D Stage & Playback**
  - Smooth 60fps HTML5 Canvas 3D isometric 4×4 cube with drag-to-orbit, directional shading, eased slice animations, Play/Pause, Step Back/Forward, Jump-to-Move chips, and Speed Slider (`0.5×–3.0×`).
- **Interactive Tutorial / Notation Guide**
  - Covers all outer moves (`F, F', F2, B, B', B2, R, R', R2, L, L', L2, U, U', U2, D, D', D2`), wide moves (`Fw, Rw, Lw, Uw, Dw, Bw` & primes), inner slices (`f, r, l, u, d, b`), cube rotations (`x, y, z` & primes), plus dedicated **OLL Parity** and **PLL Parity** cards.

---

## How the 4×4 Reduction Engine Works

1. **Centers** — Groups all 6 central 2×2 blocks (`U=White, D=Yellow, F=Green, B=Blue, R=Red, L=Orange`) using slice insertions and face-preserving Niklas commutators.
2. **Edge Pairing** — Matches identical chiral wing pairs into solid 3×3-equivalent edges via slice-flip-slice and the L2E trigger.
3. **OLL Parity Check** — Detects an odd count of flipped dedges and resolves it with the Lucas parity algorithm:
   ```text
   Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'
   ```
4. **PLL Parity Check** — Compares corner permutation parity against edge permutation parity and swaps opposite dedges when mismatched:
   ```text
   r2 U2 r2 Uw2 r2 u2
   ```

---

## Installation & Build from Source

### Prerequisites
- [Rust](https://rustup.rs/) (stable, edition 2021+)
- [Node.js](https://nodejs.org/) (v20+)
- Platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/)

### Development
```bash
git clone https://github.com/ScreeperX2/Torsion.git
cd Torsion
npm install
npm run tauri dev
```

### Production Release Build
```bash
npm run build
cargo tauri build
```

### Tests & Linting
```bash
cargo test --manifest-path src-tauri/Cargo.toml --tests
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

### Regenerating Icons & Move GIFs
```bash
py scripts/generate_icons.py      # Rebuilds docs/assets/logo.png & src-tauri/icons/*
py scripts/generate_move_gifs.py  # Rebuilds all 44 GIFs in docs/assets/moves/ (requires ffmpeg)
```

---

## Project Structure

```text
Torsion/
├── .github/workflows/ci.yml   # Automated frontend build, clippy & Rust tests
├── docs/assets/
│   ├── logo.svg / logo.png    # Refined Torsion app logo
│   └── moves/*.gif            # 44 looping notation & parity GIFs
├── scripts/
│   ├── generate_icons.py      # Pure-Python SDF icon rasterizer
│   └── generate_move_gifs.py  # Pure-Python + ffmpeg GIF renderer
├── src/                       # React + TypeScript + Tailwind v4 frontend
│   ├── components/            # Cube3DCanvas, UnfoldedNet, CameraScanner, TutorialView
│   ├── cube/cubeMath.ts       # Client-side 3D cube math for 60fps animation
│   ├── api.ts                 # Typed Tauri IPC bridge
│   └── App.tsx                # Main dual-theme workspace
└── src-tauri/                 # Pure-Rust Tauri v2 backend
    ├── src/cube/              # state, moves, validator, scramble, solver, catalog
    ├── src/commands.rs        # Async Tauri command handlers
    └── tests/cube_tests.rs    # Unit & parity integration tests
```

---

## Supported Notation Guide

| Type | Moves | Meaning |
| --- | --- | --- |
| **Outer Layers** | `F B R L U D` (`'`, `2`) | Turn the single outer face 90° CW, 90° CCW (`'`), or 180° (`2`). |
| **Wide Layers** | `Fw Bw Rw Lw Uw Dw` (`'`) | Turn the outer face **plus** its adjacent inner slice together. |
| **Inner Slices** | `f b r l u d` | Lowercase SiGN notation: turn **only** the inner slice. |
| **Rotations** | `x y z` (`'`) | Rotate the entire 4×4 cube along R (`x`), U (`y`), or F (`z`). |
| **Parity** | `OLL Parity`, `PLL Parity` | Even-cube-only fixes for single flipped edge / swapped edge pair. |

---

## Contributing

Contributions are welcome! Open an issue or pull request with clear reproduction steps and ensure `cargo test`, `cargo clippy -- -D warnings`, and `npm run build` pass cleanly.

## License

Released under the [MIT License](LICENSE).
