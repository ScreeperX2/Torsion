"""Programmatically render smooth looping animated GIFs for Torsion 4x4 move notation.

Uses only the Python standard library + ffmpeg (no Pillow/cairo required).
Outputs clean obsidian-themed 4x4 cube GIFs into docs/assets/moves/.
"""

from __future__ import annotations

import math
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "docs" / "assets" / "moves"

SIZE = 220
BG = (10, 10, 13)
BODY = (20, 20, 26)
HIGHLIGHT = (122, 134, 245)

COLORS = {
    "W": (248, 250, 252),
    "Y": (250, 204, 21),
    "G": (34, 197, 94),
    "B": (59, 130, 246),
    "R": (239, 68, 68),
    "O": (249, 115, 22),
}

FACE_ORDER = ["U", "R", "F", "D", "L", "B"]
FACE_COLOR = {"U": "W", "R": "R", "F": "G", "D": "Y", "L": "O", "B": "B"}


def sticker_to_3d(face: str, r: int, c: int):
    v_pos = 3 - 2 * r
    v_neg = -3 + 2 * r
    h_pos = -3 + 2 * c
    h_neg = 3 - 2 * c
    if face == "U":
        return (h_pos, 3, v_neg), (0, 1, 0)
    if face == "D":
        return (h_pos, -3, v_pos), (0, -1, 0)
    if face == "F":
        return (h_pos, v_pos, 3), (0, 0, 1)
    if face == "B":
        return (h_neg, v_pos, -3), (0, 0, -1)
    if face == "R":
        return (3, v_pos, h_neg), (1, 0, 0)
    return (-3, v_pos, h_pos), (-1, 0, 0)


ALL_STICKERS = []
for f_idx, f in enumerate(FACE_ORDER):
    for r in range(4):
        for c in range(4):
            p, n = sticker_to_3d(f, r, c)
            ALL_STICKERS.append((f_idx * 16 + r * 4 + c, p, n))

KEY_TO_IDX = {(p, n): idx for idx, p, n in ALL_STICKERS}


def solved_cube():
    s = []
    for f in FACE_ORDER:
        s.extend([FACE_COLOR[f]] * 16)
    return s


def rot_cw(v, axis: str, pos_face: bool):
    x, y, z = v
    if axis == "x":
        return (x, z, -y) if pos_face else (x, -z, y)
    if axis == "y":
        return (-z, y, x) if pos_face else (z, y, -x)
    return (y, -x, z) if pos_face else (-y, x, z)


def parse_move(token: str):
    base = token
    turns = 1
    if token.endswith("'"):
        base = token[:-1]
        turns = 3
    elif token.endswith("2"):
        base = token[:-1]
        turns = 2

    spec = {
        "U": ("y", True, lambda p: p[1] == 3),
        "D": ("y", False, lambda p: p[1] == -3),
        "R": ("x", True, lambda p: p[0] == 3),
        "L": ("x", False, lambda p: p[0] == -3),
        "F": ("z", True, lambda p: p[2] == 3),
        "B": ("z", False, lambda p: p[2] == -3),
        "Uw": ("y", True, lambda p: p[1] >= 1),
        "Dw": ("y", False, lambda p: p[1] <= -1),
        "Rw": ("x", True, lambda p: p[0] >= 1),
        "Lw": ("x", False, lambda p: p[0] <= -1),
        "Fw": ("z", True, lambda p: p[2] >= 1),
        "Bw": ("z", False, lambda p: p[2] <= -1),
        "u": ("y", True, lambda p: p[1] == 1),
        "d": ("y", False, lambda p: p[1] == -1),
        "r": ("x", True, lambda p: p[0] == 1),
        "l": ("x", False, lambda p: p[0] == -1),
        "f": ("z", True, lambda p: p[2] == 1),
        "b": ("z", False, lambda p: p[2] == -1),
        "x": ("x", True, lambda p: True),
        "y": ("y", True, lambda p: True),
        "z": ("z", True, lambda p: True),
    }
    axis, pos_face, pred = spec[base]
    q = -1 if turns == 3 else turns
    sign = -1 if pos_face else 1
    angle = sign * q * (math.pi / 2.0)
    return axis, pos_face, turns, pred, angle


def apply_move(cube, token: str):
    axis, pos_face, turns, pred, _ = parse_move(token)
    out = cube[:]
    for idx, p, n in ALL_STICKERS:
        if pred(p):
            np, nn = p, n
            for _ in range(turns):
                np = rot_cw(np, axis, pos_face)
                nn = rot_cw(nn, axis, pos_face)
            dst = KEY_TO_IDX[(np, nn)]
            out[dst] = cube[idx]
    return out


def rot_vec(v, axis: str, angle: float):
    x, y, z = v
    c = math.cos(angle)
    s = math.sin(angle)
    if axis == "x":
        return (x, y * c - z * s, y * s + z * c)
    if axis == "y":
        return (x * c + z * s, y, -x * s + z * c)
    return (x * c - y * s, x * s + y * c, z)


def sticker_quad(pos, norm, hs: float):
    cx = pos[0] + norm[0] * 1.04
    cy = pos[1] + norm[1] * 1.04
    cz = pos[2] + norm[2] * 1.04
    if abs(norm[0]) > 0.5:
        u, v = (0, 1, 0), (0, 0, 1)
    elif abs(norm[1]) > 0.5:
        u, v = (1, 0, 0), (0, 0, 1)
    else:
        u, v = (1, 0, 0), (0, 1, 0)
    return [
        (cx - u[0] * hs - v[0] * hs, cy - u[1] * hs - v[1] * hs, cz - u[2] * hs - v[2] * hs),
        (cx + u[0] * hs - v[0] * hs, cy + u[1] * hs - v[1] * hs, cz + u[2] * hs - v[2] * hs),
        (cx + u[0] * hs + v[0] * hs, cy + u[1] * hs + v[1] * hs, cz + u[2] * hs + v[2] * hs),
        (cx - u[0] * hs + v[0] * hs, cy - u[1] * hs + v[1] * hs, cz - u[2] * hs + v[2] * hs),
    ]


def ease(t: float) -> float:
    return 4 * t * t * t if t < 0.5 else 1 - math.pow(-2 * t + 2, 3) / 2


def fill_convex_quad(buf: bytearray, w: int, h: int, pts, color, edge_color=None):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    min_x = max(0, int(math.floor(min(xs))))
    max_x = min(w - 1, int(math.ceil(max(xs))))
    min_y = max(0, int(math.floor(min(ys))))
    max_y = min(h - 1, int(math.ceil(max(ys))))
    if min_x > max_x or min_y > max_y:
        return

    # Precompute oriented edge equations
    edges = []
    area = 0.0
    for i in range(4):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % 4]
        area += (x0 * y1 - x1 * y0)
        edges.append((x0, y0, x1 - x0, y1 - y0))
    sign = 1.0 if area >= 0 else -1.0

    cr, cg, cb = color
    for py in range(min_y, max_y + 1):
        row_off = py * w * 3
        fy = py + 0.5
        for px in range(min_x, max_x + 1):
            fx = px + 0.5
            inside = True
            min_edge = 1e9
            for x0, y0, dx, dy in edges:
                val = ((fx - x0) * dy - (fy - y0) * dx) * sign
                if val > 0.0:
                    inside = False
                    break
                elen = math.hypot(dx, dy) or 1.0
                dist = -val / elen
                if dist < min_edge:
                    min_edge = dist
            if not inside:
                continue
            off = row_off + px * 3
            if edge_color is not None and min_edge < 1.25:
                buf[off] = edge_color[0]
                buf[off + 1] = edge_color[1]
                buf[off + 2] = edge_color[2]
            else:
                buf[off] = cr
                buf[off + 1] = cg
                buf[off + 2] = cb


def render_frame(cube, active_token: str | None, progress: float, yaw: float, pitch: float) -> bytes:
    buf = bytearray(BG * (SIZE * SIZE))
    fov = SIZE * 1.18
    cam_dist = 22.0
    cx = SIZE * 0.5
    cy = SIZE * 0.5

    def project(v):
        r1 = rot_vec(v, "y", yaw)
        r2 = rot_vec(r1, "x", pitch)
        sc = fov / (cam_dist - r2[2])
        return (cx + r2[0] * sc, cy - r2[1] * sc, r2[2])

    parsed = parse_move(active_token) if active_token else None
    ang = parsed[4] * ease(progress) if parsed else 0.0

    lx, ly, lz = 0.45, 0.78, 0.42
    ll = math.hypot(lx, ly, lz)
    lx, ly, lz = lx / ll, ly / ll, lz / ll

    quads = []
    for idx, pos, norm in ALL_STICKERS:
        moving = parsed[3](pos) if parsed else False
        xform = (lambda v, p=parsed, a=ang: rot_vec(v, p[0], a)) if moving and parsed else (lambda v: v)

        wn = xform(norm)
        cn = rot_vec(rot_vec(wn, "y", yaw), "x", pitch)
        if cn[2] < -0.18:
            continue

        bp = (pos[0] - norm[0] * 0.05, pos[1] - norm[1] * 0.05, pos[2] - norm[2] * 0.05)
        b_pts3 = [project(xform(p)) for p in sticker_quad(bp, norm, 0.99)]
        bz = sum(p[2] for p in b_pts3) * 0.25 - 0.06
        quads.append((bz, [(p[0], p[1]) for p in b_pts3], BODY, None))

        dot = max(0.0, min(1.0, wn[0] * lx + wn[1] * ly + wn[2] * lz))
        shade = 0.78 + dot * 0.28
        base = COLORS[cube[idx]]
        col = tuple(max(0, min(255, int(round(c * shade)))) for c in base)
        s_pts3 = [project(xform(p)) for p in sticker_quad(pos, norm, 0.84)]
        sz = sum(p[2] for p in s_pts3) * 0.25
        quads.append((sz, [(p[0], p[1]) for p in s_pts3], col, HIGHLIGHT if moving else (16, 16, 22)))

    quads.sort(key=lambda q: q[0])
    for _, pts, col, ec in quads:
        fill_convex_quad(buf, SIZE, SIZE, pts, col, ec)
    return bytes(buf)


def encode_gif(out_path: Path, frames: list[bytes], fps: int = 12) -> None:
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{SIZE}x{SIZE}",
        "-r",
        str(fps),
        "-i",
        "-",
        "-vf",
        "split[s0][s1];[s0]palettegen=max_colors=96:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4",
        str(out_path),
    ]
    subprocess.run(cmd, input=b"".join(frames), check=True)


def generate_move_gif(filename: str, moves: list[str]) -> None:
    first = moves[0]
    yaw, pitch = -0.62, 0.5
    if first.startswith(("B", "b")):
        yaw = 2.45
    elif first.startswith(("L", "l")):
        yaw = 0.65
    elif first.startswith(("D", "d")):
        pitch = -0.45

    frames = []
    cube = solved_cube()
    per_move = 10 if len(moves) == 1 else 4
    hold = 6 if len(moves) == 1 else 8

    for m in moves:
        for i in range(per_move):
            frames.append(render_frame(cube, m, i / max(1, per_move - 1), yaw, pitch))
        cube = apply_move(cube, m)
    for _ in range(hold):
        frames.append(render_frame(cube, None, 0.0, yaw, pitch))

    out_path = OUT_DIR / filename
    encode_gif(out_path, frames, fps=12 if len(moves) == 1 else 14)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    jobs = [
        ("F.gif", ["F"]),
        ("Fp.gif", ["F'"]),
        ("F2.gif", ["F2"]),
        ("B.gif", ["B"]),
        ("Bp.gif", ["B'"]),
        ("B2.gif", ["B2"]),
        ("R.gif", ["R"]),
        ("Rp.gif", ["R'"]),
        ("R2.gif", ["R2"]),
        ("L.gif", ["L"]),
        ("Lp.gif", ["L'"]),
        ("L2.gif", ["L2"]),
        ("U.gif", ["U"]),
        ("Up.gif", ["U'"]),
        ("U2.gif", ["U2"]),
        ("D.gif", ["D"]),
        ("Dp.gif", ["D'"]),
        ("D2.gif", ["D2"]),
        ("Fw.gif", ["Fw"]),
        ("Fwp.gif", ["Fw'"]),
        ("Rw.gif", ["Rw"]),
        ("Rwp.gif", ["Rw'"]),
        ("Lw.gif", ["Lw"]),
        ("Lwp.gif", ["Lw'"]),
        ("Uw.gif", ["Uw"]),
        ("Uwp.gif", ["Uw'"]),
        ("Dw.gif", ["Dw"]),
        ("Dwp.gif", ["Dw'"]),
        ("Bw.gif", ["Bw"]),
        ("Bwp.gif", ["Bw'"]),
        ("inner_f.gif", ["f"]),
        ("inner_r.gif", ["r"]),
        ("inner_l.gif", ["l"]),
        ("inner_u.gif", ["u"]),
        ("inner_d.gif", ["d"]),
        ("inner_b.gif", ["b"]),
        ("rot_x.gif", ["x"]),
        ("rot_xp.gif", ["x'"]),
        ("rot_y.gif", ["y"]),
        ("rot_yp.gif", ["y'"]),
        ("rot_z.gif", ["z"]),
        ("rot_zp.gif", ["z'"]),
        ("oll_parity.gif", ["Rw", "U2", "x", "Rw", "U2", "Rw", "U2", "Rw'", "U2", "Lw", "U2", "Rw'", "U2", "Rw", "U2", "Rw'", "U2", "Rw'"]),
        ("pll_parity.gif", ["r2", "U2", "r2", "Uw2", "r2", "u2"]),
    ]

    # Allow optional quick subset flag
    subset = set(sys.argv[1:])
    for fname, seq in jobs:
        if subset and fname not in subset:
            continue
        generate_move_gif(fname, seq)
        print(f"Generated docs/assets/moves/{fname}")


if __name__ == "__main__":
    main()
