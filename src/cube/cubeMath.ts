/**
 * Exact 3D-verified 4x4 Rubik's Cube math for smooth 60fps Canvas animations
 * and instant client-side previews (mirrors src-tauri/src/cube/moves.rs identically).
 */
import { Cube4x4State, CubeColor, FACE_ORDER, FACE_SOLVED_COLOR, Face, MoveCard } from '../types';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Sticker3D {
  face: Face;
  row: number;
  col: number;
  index: number;
  pos: Vec3;
  norm: Vec3;
}

export function createSolvedCube(): Cube4x4State {
  const stickers: CubeColor[] = [];
  for (const face of FACE_ORDER) {
    const color = FACE_SOLVED_COLOR[face];
    for (let i = 0; i < 16; i++) stickers.push(color);
  }
  return { stickers };
}

export function cloneCube(cube: Cube4x4State): Cube4x4State {
  return { stickers: cube.stickers.slice() };
}

export function stickerIndex(face: Face, row: number, col: number): number {
  return FACE_ORDER.indexOf(face) * 16 + row * 4 + col;
}

export function stickerTo3D(face: Face, row: number, col: number): { pos: Vec3; norm: Vec3 } {
  const vPos = 3 - 2 * row;
  const vNeg = -3 + 2 * row;
  const hPos = -3 + 2 * col;
  const hNeg = 3 - 2 * col;
  switch (face) {
    case 'U':
      return { pos: { x: hPos, y: 3, z: vNeg }, norm: { x: 0, y: 1, z: 0 } };
    case 'D':
      return { pos: { x: hPos, y: -3, z: vPos }, norm: { x: 0, y: -1, z: 0 } };
    case 'F':
      return { pos: { x: hPos, y: vPos, z: 3 }, norm: { x: 0, y: 0, z: 1 } };
    case 'B':
      return { pos: { x: hNeg, y: vPos, z: -3 }, norm: { x: 0, y: 0, z: -1 } };
    case 'R':
      return { pos: { x: 3, y: vPos, z: hNeg }, norm: { x: 1, y: 0, z: 0 } };
    case 'L':
    default:
      return { pos: { x: -3, y: vPos, z: hPos }, norm: { x: -1, y: 0, z: 0 } };
  }
}

export const ALL_STICKERS_3D: Sticker3D[] = [];
for (const face of FACE_ORDER) {
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const { pos, norm } = stickerTo3D(face, row, col);
      ALL_STICKERS_3D.push({
        face,
        row,
        col,
        index: stickerIndex(face, row, col),
        pos,
        norm,
      });
    }
  }
}

export type Axis = 'x' | 'y' | 'z';

export interface ParsedMove {
  token: string;
  base: string;
  axis: Axis;
  positiveFace: boolean;
  turns: 1 | 2 | 3; // clockwise quarter-turns
  affected: (pos: Vec3) => boolean;
  /** Angle in radians for right-handed rotation around +axis */
  angleRad: number;
}

export function parseMove(raw: string): ParsedMove | null {
  const token = raw.trim();
  if (!token) return null;

  let base = token;
  let turns: 1 | 2 | 3 = 1;
  if (token.endsWith("2'")) {
    base = token.slice(0, -2);
    turns = 2;
  } else if (token.endsWith("'") || token.endsWith('’')) {
    base = token.slice(0, -1);
    turns = 3;
  } else if (token.endsWith('2')) {
    base = token.slice(0, -1);
    turns = 2;
  }

  let axis: Axis;
  let positiveFace: boolean;
  let affected: (p: Vec3) => boolean;

  switch (base) {
    case 'U': axis = 'y'; positiveFace = true; affected = (p) => p.y === 3; break;
    case 'D': axis = 'y'; positiveFace = false; affected = (p) => p.y === -3; break;
    case 'R': axis = 'x'; positiveFace = true; affected = (p) => p.x === 3; break;
    case 'L': axis = 'x'; positiveFace = false; affected = (p) => p.x === -3; break;
    case 'F': axis = 'z'; positiveFace = true; affected = (p) => p.z === 3; break;
    case 'B': axis = 'z'; positiveFace = false; affected = (p) => p.z === -3; break;
    case 'Uw': case 'UW': axis = 'y'; positiveFace = true; affected = (p) => p.y >= 1; break;
    case 'Dw': case 'DW': axis = 'y'; positiveFace = false; affected = (p) => p.y <= -1; break;
    case 'Rw': case 'RW': axis = 'x'; positiveFace = true; affected = (p) => p.x >= 1; break;
    case 'Lw': case 'LW': axis = 'x'; positiveFace = false; affected = (p) => p.x <= -1; break;
    case 'Fw': case 'FW': axis = 'z'; positiveFace = true; affected = (p) => p.z >= 1; break;
    case 'Bw': case 'BW': axis = 'z'; positiveFace = false; affected = (p) => p.z <= -1; break;
    case 'u': case '2U': axis = 'y'; positiveFace = true; affected = (p) => p.y === 1; break;
    case 'd': case '2D': axis = 'y'; positiveFace = false; affected = (p) => p.y === -1; break;
    case 'r': case '2R': axis = 'x'; positiveFace = true; affected = (p) => p.x === 1; break;
    case 'l': case '2L': axis = 'x'; positiveFace = false; affected = (p) => p.x === -1; break;
    case 'f': case '2F': axis = 'z'; positiveFace = true; affected = (p) => p.z === 1; break;
    case 'b': case '2B': axis = 'z'; positiveFace = false; affected = (p) => p.z === -1; break;
    case 'x': case 'X': axis = 'x'; positiveFace = true; affected = () => true; break;
    case 'y': case 'Y': axis = 'y'; positiveFace = true; affected = () => true; break;
    case 'z': case 'Z': axis = 'z'; positiveFace = true; affected = () => true; break;
    default:
      return null;
  }

  // Right-handed rotation: CW looking from +axis is -90deg around +axis.
  const q = turns === 3 ? -1 : turns;
  const sign = positiveFace ? -1 : 1;
  const angleRad = sign * q * (Math.PI / 2);

  return { token, base, axis, positiveFace, turns, affected, angleRad };
}

function rotCW(v: Vec3, axis: Axis, positiveFace: boolean): Vec3 {
  if (axis === 'x') {
    return positiveFace ? { x: v.x, y: v.z, z: -v.y } : { x: v.x, y: -v.z, z: v.y };
  }
  if (axis === 'y') {
    return positiveFace ? { x: -v.z, y: v.y, z: v.x } : { x: v.z, y: v.y, z: -v.x };
  }
  return positiveFace ? { x: v.y, y: -v.x, z: v.z } : { x: -v.y, y: v.x, z: v.z };
}

const posKey = (p: Vec3, n: Vec3) => `${p.x},${p.y},${p.z}|${n.x},${n.y},${n.z}`;
const KEY_TO_INDEX = new Map<string, number>();
for (const s of ALL_STICKERS_3D) {
  KEY_TO_INDEX.set(posKey(s.pos, s.norm), s.index);
}

export function applyMoveInPlace(cube: Cube4x4State, moveStr: string): Cube4x4State {
  const pm = parseMove(moveStr);
  if (!pm) return cube;

  const perm = new Array<number>(96);
  for (const s of ALL_STICKERS_3D) {
    if (pm.affected(s.pos)) {
      let np = s.pos;
      let nn = s.norm;
      for (let t = 0; t < pm.turns; t++) {
        np = rotCW(np, pm.axis, pm.positiveFace);
        nn = rotCW(nn, pm.axis, pm.positiveFace);
      }
      const dst = KEY_TO_INDEX.get(posKey(np, nn))!;
      perm[dst] = s.index;
    } else {
      perm[s.index] = s.index;
    }
  }

  const next = new Array<CubeColor>(96);
  for (let i = 0; i < 96; i++) {
    next[i] = cube.stickers[perm[i]];
  }
  cube.stickers = next;
  return cube;
}

export function applyMoveSequence(base: Cube4x4State, moves: string[]): Cube4x4State {
  const c = cloneCube(base);
  for (const m of moves) applyMoveInPlace(c, m);
  return c;
}

/** Fallback catalog used if running in browser preview outside Tauri runtime */
export const FALLBACK_CATALOG: MoveCard[] = [
  { id: 'f', code: 'F', name: 'Front CW', category: 'outer', description: 'Turn the front face 90° clockwise looking directly at it.', moves: ['F'], gif_file: 'F.gif' },
  { id: 'fp', code: "F'", name: 'Front CCW', category: 'outer', description: "The prime (') means counter-clockwise. Turn the front face 90° counter-clockwise.", moves: ["F'"], gif_file: 'Fp.gif' },
  { id: 'f2', code: 'F2', name: 'Front 180°', category: 'outer', description: 'Half turn — rotate the front face 180°.', moves: ['F2'], gif_file: 'F2.gif' },
  { id: 'b', code: 'B', name: 'Back CW', category: 'outer', description: 'Turn the back face 90° clockwise as viewed from behind.', moves: ['B'], gif_file: 'B.gif' },
  { id: 'bp', code: "B'", name: 'Back CCW', category: 'outer', description: 'Turn the back face 90° counter-clockwise as viewed from behind.', moves: ["B'"], gif_file: 'Bp.gif' },
  { id: 'b2', code: 'B2', name: 'Back 180°', category: 'outer', description: 'Rotate the back face 180°.', moves: ['B2'], gif_file: 'B2.gif' },
  { id: 'r', code: 'R', name: 'Right CW', category: 'outer', description: 'Turn the right face 90° clockwise (front edge moves up).', moves: ['R'], gif_file: 'R.gif' },
  { id: 'rp', code: "R'", name: 'Right CCW', category: 'outer', description: 'Turn the right face 90° counter-clockwise (front edge moves down).', moves: ["R'"], gif_file: 'Rp.gif' },
  { id: 'r2', code: 'R2', name: 'Right 180°', category: 'outer', description: 'Rotate the right face 180°.', moves: ['R2'], gif_file: 'R2.gif' },
  { id: 'l', code: 'L', name: 'Left CW', category: 'outer', description: 'Turn the left face 90° clockwise (front edge moves down).', moves: ['L'], gif_file: 'L.gif' },
  { id: 'lp', code: "L'", name: 'Left CCW', category: 'outer', description: 'Turn the left face 90° counter-clockwise (front edge moves up).', moves: ["L'"], gif_file: 'Lp.gif' },
  { id: 'l2', code: 'L2', name: 'Left 180°', category: 'outer', description: 'Rotate the left face 180°.', moves: ['L2'], gif_file: 'L2.gif' },
  { id: 'u', code: 'U', name: 'Up CW', category: 'outer', description: 'Turn the top face 90° clockwise looking down from above.', moves: ['U'], gif_file: 'U.gif' },
  { id: 'up', code: "U'", name: 'Up CCW', category: 'outer', description: 'Turn the top face 90° counter-clockwise looking down.', moves: ["U'"], gif_file: 'Up.gif' },
  { id: 'u2', code: 'U2', name: 'Up 180°', category: 'outer', description: 'Rotate the top face 180°.', moves: ['U2'], gif_file: 'U2.gif' },
  { id: 'd', code: 'D', name: 'Down CW', category: 'outer', description: 'Turn the bottom face 90° clockwise looking up from beneath.', moves: ['D'], gif_file: 'D.gif' },
  { id: 'dp', code: "D'", name: 'Down CCW', category: 'outer', description: 'Turn the bottom face 90° counter-clockwise looking up.', moves: ["D'"], gif_file: 'Dp.gif' },
  { id: 'd2', code: 'D2', name: 'Down 180°', category: 'outer', description: 'Rotate the bottom face 180°.', moves: ['D2'], gif_file: 'D2.gif' },
  { id: 'fw', code: 'Fw', name: 'Front Wide CW', category: 'wide', description: 'Turn the front two layers together 90° clockwise.', moves: ['Fw'], gif_file: 'Fw.gif' },
  { id: 'fwp', code: "Fw'", name: 'Front Wide CCW', category: 'wide', description: 'Turn the front two layers together 90° counter-clockwise.', moves: ["Fw'"], gif_file: 'Fwp.gif' },
  { id: 'rw', code: 'Rw', name: 'Right Wide CW', category: 'wide', description: 'Turn the right two layers together 90° clockwise.', moves: ['Rw'], gif_file: 'Rw.gif' },
  { id: 'rwp', code: "Rw'", name: 'Right Wide CCW', category: 'wide', description: 'Turn the right two layers together 90° counter-clockwise.', moves: ["Rw'"], gif_file: 'Rwp.gif' },
  { id: 'lw', code: 'Lw', name: 'Left Wide CW', category: 'wide', description: 'Turn the left two layers together 90° clockwise.', moves: ['Lw'], gif_file: 'Lw.gif' },
  { id: 'lwp', code: "Lw'", name: 'Left Wide CCW', category: 'wide', description: 'Turn the left two layers together 90° counter-clockwise.', moves: ["Lw'"], gif_file: 'Lwp.gif' },
  { id: 'uw', code: 'Uw', name: 'Up Wide CW', category: 'wide', description: 'Turn the top two layers together 90° clockwise.', moves: ['Uw'], gif_file: 'Uw.gif' },
  { id: 'uwp', code: "Uw'", name: 'Up Wide CCW', category: 'wide', description: 'Turn the top two layers together 90° counter-clockwise.', moves: ["Uw'"], gif_file: 'Uwp.gif' },
  { id: 'dw', code: 'Dw', name: 'Down Wide CW', category: 'wide', description: 'Turn the bottom two layers together 90° clockwise.', moves: ['Dw'], gif_file: 'Dw.gif' },
  { id: 'dwp', code: "Dw'", name: 'Down Wide CCW', category: 'wide', description: 'Turn the bottom two layers together 90° counter-clockwise.', moves: ["Dw'"], gif_file: 'Dwp.gif' },
  { id: 'bw', code: 'Bw', name: 'Back Wide CW', category: 'wide', description: 'Turn the back two layers together 90° clockwise.', moves: ['Bw'], gif_file: 'Bw.gif' },
  { id: 'bwp', code: "Bw'", name: 'Back Wide CCW', category: 'wide', description: 'Turn the back two layers together 90° counter-clockwise.', moves: ["Bw'"], gif_file: 'Bwp.gif' },
  { id: 'inner_f', code: 'f', name: 'Inner Front Slice', category: 'inner', description: 'Lowercase SiGN notation: turn only the inner slice behind F clockwise.', moves: ['f'], gif_file: 'inner_f.gif' },
  { id: 'inner_r', code: 'r', name: 'Inner Right Slice', category: 'inner', description: 'Turn only the inner slice left of R clockwise (core of PLL parity).', moves: ['r'], gif_file: 'inner_r.gif' },
  { id: 'inner_l', code: 'l', name: 'Inner Left Slice', category: 'inner', description: 'Turn only the inner slice right of L clockwise.', moves: ['l'], gif_file: 'inner_l.gif' },
  { id: 'inner_u', code: 'u', name: 'Inner Up Slice', category: 'inner', description: 'Turn only the upper equatorial slice clockwise (used in edge pairing).', moves: ['u'], gif_file: 'inner_u.gif' },
  { id: 'inner_d', code: 'd', name: 'Inner Down Slice', category: 'inner', description: 'Turn only the lower equatorial slice clockwise.', moves: ['d'], gif_file: 'inner_d.gif' },
  { id: 'inner_b', code: 'b', name: 'Inner Back Slice', category: 'inner', description: 'Turn only the inner slice in front of B clockwise.', moves: ['b'], gif_file: 'inner_b.gif' },
  { id: 'rot_x', code: 'x', name: 'Rotate X CW', category: 'rotation', description: 'Rotate the whole cube 90° along R (front moves up).', moves: ['x'], gif_file: 'rot_x.gif' },
  { id: 'rot_xp', code: "x'", name: 'Rotate X CCW', category: 'rotation', description: "Rotate the whole cube 90° along R' (top moves front).", moves: ["x'"], gif_file: 'rot_xp.gif' },
  { id: 'rot_y', code: 'y', name: 'Rotate Y CW', category: 'rotation', description: 'Rotate the whole cube 90° along U (front moves left).', moves: ['y'], gif_file: 'rot_y.gif' },
  { id: 'rot_yp', code: "y'", name: 'Rotate Y CCW', category: 'rotation', description: "Rotate the whole cube 90° along U' (front moves right).", moves: ["y'"], gif_file: 'rot_yp.gif' },
  { id: 'rot_z', code: 'z', name: 'Rotate Z CW', category: 'rotation', description: 'Rotate the whole cube 90° along F (top tilts right).', moves: ['z'], gif_file: 'rot_z.gif' },
  { id: 'rot_zp', code: "z'", name: 'Rotate Z CCW', category: 'rotation', description: "Rotate the whole cube 90° along F' (top tilts left).", moves: ["z'"], gif_file: 'rot_zp.gif' },
  {
    id: 'oll_parity',
    code: 'OLL Parity',
    name: 'Single Edge Flip (Lucas Parity)',
    category: 'parity',
    description: 'Occurs only on even-layered cubes when a single paired edge is flipped in the last layer. Preserves all centers and other edges.',
    moves: ['Rw', 'U2', 'x', 'Rw', 'U2', 'Rw', 'U2', "Rw'", 'U2', 'Lw', 'U2', "Rw'", 'U2', 'Rw', 'U2', "Rw'", 'U2', "Rw'"],
    gif_file: 'oll_parity.gif',
  },
  {
    id: 'pll_parity',
    code: 'PLL Parity',
    name: 'Opposite Edge Swap',
    category: 'parity',
    description: 'Swaps the front-top (UF) and back-top (UB) paired edges without disturbing corners, orientation, or centers.',
    moves: ['r2', 'U2', 'r2', 'Uw2', 'r2', 'u2'],
    gif_file: 'pll_parity.gif',
  },
];
