"""Generate crisp, anti-aliased raster PNG/ICO icons for Torsion matching logo.svg.

Uses only the Python standard library (math, struct, zlib) so no pip installs are required.
"""

from __future__ import annotations

import math
import os
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_LOGO = ROOT / "docs" / "assets" / "logo.png"
TAURI_ICONS = ROOT / "src-tauri" / "icons"


def sd_rounded_rect(px: float, py: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    qx = abs(px - cx) - (hw - r)
    qy = abs(py - cy) - (hh - r)
    ox = max(qx, 0.0)
    oy = max(qy, 0.0)
    return math.hypot(ox, oy) + min(max(qx, qy), 0.0) - r


def mix_color(a: tuple[float, float, float], b: tuple[float, float, float], t: float) -> tuple[float, float, float]:
    t = max(0.0, min(1.0, t))
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    )


def blend_over(
    dst: tuple[float, float, float, float],
    src: tuple[float, float, float],
    alpha: float,
) -> tuple[float, float, float, float]:
    if alpha <= 0.0:
        return dst
    a = max(0.0, min(1.0, alpha))
    inv = 1.0 - a
    return (
        src[0] * a + dst[0] * inv,
        src[1] * a + dst[1] * inv,
        src[2] * a + dst[2] * inv,
        a + dst[3] * inv,
    )


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def render_icon(size: int) -> bytes:
    """Render an RGBA byte buffer of size x size in the 512x512 logo coordinate space."""
    scale = 512.0 / size
    aa = max(0.9, scale * 0.85)
    cos_a = math.cos(math.radians(-19.0))
    sin_a = math.sin(math.radians(-19.0))

    raw = bytearray()
    for y in range(size):
        py = (y + 0.5) * scale
        raw.append(0)  # PNG filter type 0 (None)
        for x in range(size):
            px = (x + 0.5) * scale
            diag = (px + py) / 1024.0

            # Outer squircle background
            d_bg = sd_rounded_rect(px, py, 256.0, 256.0, 248.0, 248.0, 112.0)
            a_bg = 1.0 - smoothstep(-aa, aa, d_bg)
            if a_bg <= 0.001:
                raw.extend((0, 0, 0, 0))
                continue

            if diag < 0.55:
                bg_col = mix_color((17.0, 17.0, 22.0), (10.0, 10.0, 13.0), diag / 0.55)
            else:
                bg_col = mix_color((10.0, 10.0, 13.0), (7.0, 7.0, 9.0), (diag - 0.55) / 0.45)

            col = (bg_col[0], bg_col[1], bg_col[2], 1.0)

            # Subtle inner bezel stroke
            d_bezel = abs(d_bg + 2.0) - 1.4
            a_bezel = (1.0 - smoothstep(-aa, aa, d_bezel)) * (0.35 + 0.25 * (1.0 - diag))
            col = blend_over(col, (42.0, 42.0, 52.0), a_bezel)

            # Soft ambient glow behind the tilted accent tile
            dist_glow = math.hypot(px - 332.0, py - 178.0)
            if dist_glow < 135.0:
                glow_a = ((1.0 - dist_glow / 135.0) ** 2.2) * 0.14
                col = blend_over(col, (122.0, 134.0, 245.0), glow_a)

            # Bottom-left slate tile
            d_bl = sd_rounded_rect(px, py, 187.0, 325.0, 59.0, 59.0, 18.0)
            a_bl = 1.0 - smoothstep(-aa, aa, d_bl)
            if a_bl > 0.0:
                t = ((px - 128.0) + (py - 266.0)) / 236.0
                c = mix_color((83.0, 98.0, 115.0), (68.0, 82.0, 97.0), t)
                col = blend_over(col, c, a_bl)
                edge = (1.0 - smoothstep(-aa, aa, abs(d_bl + 1.0) - 0.8)) * 0.08 * a_bl
                col = blend_over(col, (255.0, 255.0, 255.0), edge)

            # Bottom-right slate tile
            d_br = sd_rounded_rect(px, py, 325.0, 325.0, 59.0, 59.0, 18.0)
            a_br = 1.0 - smoothstep(-aa, aa, d_br)
            if a_br > 0.0:
                t = ((px - 266.0) + (py - 266.0)) / 236.0
                c = mix_color((83.0, 98.0, 115.0), (68.0, 82.0, 97.0), t)
                col = blend_over(col, c, a_br)
                edge = (1.0 - smoothstep(-aa, aa, abs(d_br + 1.0) - 0.8)) * 0.08 * a_br
                col = blend_over(col, (255.0, 255.0, 255.0), edge)

            # Top-left crisp white tile
            d_tl = sd_rounded_rect(px, py, 187.0, 187.0, 59.0, 59.0, 18.0)
            a_tl = 1.0 - smoothstep(-aa, aa, d_tl)
            if a_tl > 0.0:
                t = ((px - 128.0) + (py - 128.0)) / 236.0
                c = mix_color((255.0, 255.0, 255.0), (236.0, 238.0, 242.0), t)
                col = blend_over(col, c, a_tl)

            # Top-right tilted periwinkle accent tile
            dx = px - 332.0
            dy = py - 178.0
            rx = dx * cos_a - dy * sin_a
            ry = dx * sin_a + dy * cos_a
            d_tr_shadow = sd_rounded_rect(rx, ry - 6.0, 0.0, 0.0, 59.0, 59.0, 18.0)
            if d_tr_shadow < 28.0:
                sa = math.exp(-max(0.0, d_tr_shadow) ** 1.3 / 16.0) * 0.22
                col = blend_over(col, (92.0, 106.0, 232.0), sa)

            d_tr = sd_rounded_rect(rx, ry, 0.0, 0.0, 59.0, 59.0, 18.0)
            a_tr = 1.0 - smoothstep(-aa, aa, d_tr)
            if a_tr > 0.0:
                t = ((rx + 59.0) + (ry + 59.0)) / 236.0
                c = mix_color((139.0, 150.0, 255.0), (111.0, 124.0, 240.0), t)
                col = blend_over(col, c, a_tr)
                edge = (1.0 - smoothstep(-aa, aa, abs(d_tr + 1.0) - 0.8)) * 0.22 * a_tr
                col = blend_over(col, (255.0, 255.0, 255.0), edge)

            raw.extend((
                int(max(0, min(255, round(col[0])))),
                int(max(0, min(255, round(col[1])))),
                int(max(0, min(255, round(col[2])))),
                int(max(0, min(255, round(a_bg * 255.0)))),
            ))
    return bytes(raw)


def write_png(path: Path, size: int, raw: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(raw, level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def write_ico(path: Path, entries: list[tuple[int, bytes]]) -> None:
    """Write a multi-size Windows ICO file embedding PNG payloads."""
    header = struct.pack("<HHH", 0, 1, len(entries))
    offset = 6 + 16 * len(entries)
    dirs = []
    blobs = []
    for size, png_bytes in entries:
        dim = 0 if size >= 256 else size
        dirs.append(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(png_bytes), offset))
        blobs.append(png_bytes)
        offset += len(png_bytes)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header + b"".join(dirs) + b"".join(blobs))


def main() -> None:
    targets = {
        32: [TAURI_ICONS / "32x32.png"],
        128: [TAURI_ICONS / "128x128.png"],
        256: [TAURI_ICONS / "128x128@2x.png"],
        512: [OUT_LOGO, TAURI_ICONS / "icon.png", ROOT / "public" / "logo.png"],
    }
    ico_entries: list[tuple[int, bytes]] = []
    for size, paths in sorted(targets.items()):
        raw = render_icon(size)
        for p in paths:
            write_png(p, size, raw)
            print(f"Wrote {p.relative_to(ROOT)} ({size}x{size})")
        if size in (32, 128, 256):
            ico_entries.append((size, (paths[0]).read_bytes()))

    write_ico(TAURI_ICONS / "icon.ico", ico_entries)
    print(f"Wrote {(TAURI_ICONS / 'icon.ico').relative_to(ROOT)}")

    # Copy logo.svg into public/ so Vite bundles it cleanly
    public_svg = ROOT / "public" / "logo.svg"
    public_svg.parent.mkdir(parents=True, exist_ok=True)
    public_svg.write_bytes((ROOT / "docs" / "assets" / "logo.svg").read_bytes())
    print(f"Wrote {public_svg.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
