//! 4x4 Rubik's Cube move definitions, SiGN/WCA parser, and 3D-verified permutations.
//!
//! Every move permutation is computed once from exact right-handed 3D integer sticker
//! coordinates and unit normals, guaranteeing zero hand-typed index bugs.

use super::state::{Cube4x4, Face, SIDE, TOTAL_STICKERS};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;
use std::sync::OnceLock;

/// Atomic base move types (outer layers, wide layers, inner slices, cube rotations).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum MoveKind {
    // Outer layers
    U,
    D,
    R,
    L,
    F,
    B,
    // Wide two-layer turns (outer + adjacent inner slice)
    Uw,
    Dw,
    Rw,
    Lw,
    Fw,
    Bw,
    // Inner slice turns (lowercase SiGN notation)
    InnerU,
    InnerD,
    InnerR,
    InnerL,
    InnerF,
    InnerB,
    // Whole-cube rotations
    X,
    Y,
    Z,
}

/// Turn amount in clockwise quarter-turns (looking at the named face).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Turn {
    CW = 1,
    Half = 2,
    CCW = 3,
}

/// A single 4x4 move (kind + turn amount).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Move {
    pub kind: MoveKind,
    pub turn: Turn,
}

impl Move {
    pub const fn new(kind: MoveKind, turn: Turn) -> Self {
        Self { kind, turn }
    }

    pub const fn inverse(self) -> Self {
        let turn = match self.turn {
            Turn::CW => Turn::CCW,
            Turn::CCW => Turn::CW,
            Turn::Half => Turn::Half,
        };
        Self {
            kind: self.kind,
            turn,
        }
    }

    pub const fn label(self) -> &'static str {
        match (self.kind, self.turn) {
            (MoveKind::U, Turn::CW) => "U",
            (MoveKind::U, Turn::Half) => "U2",
            (MoveKind::U, Turn::CCW) => "U'",
            (MoveKind::D, Turn::CW) => "D",
            (MoveKind::D, Turn::Half) => "D2",
            (MoveKind::D, Turn::CCW) => "D'",
            (MoveKind::R, Turn::CW) => "R",
            (MoveKind::R, Turn::Half) => "R2",
            (MoveKind::R, Turn::CCW) => "R'",
            (MoveKind::L, Turn::CW) => "L",
            (MoveKind::L, Turn::Half) => "L2",
            (MoveKind::L, Turn::CCW) => "L'",
            (MoveKind::F, Turn::CW) => "F",
            (MoveKind::F, Turn::Half) => "F2",
            (MoveKind::F, Turn::CCW) => "F'",
            (MoveKind::B, Turn::CW) => "B",
            (MoveKind::B, Turn::Half) => "B2",
            (MoveKind::B, Turn::CCW) => "B'",
            (MoveKind::Uw, Turn::CW) => "Uw",
            (MoveKind::Uw, Turn::Half) => "Uw2",
            (MoveKind::Uw, Turn::CCW) => "Uw'",
            (MoveKind::Dw, Turn::CW) => "Dw",
            (MoveKind::Dw, Turn::Half) => "Dw2",
            (MoveKind::Dw, Turn::CCW) => "Dw'",
            (MoveKind::Rw, Turn::CW) => "Rw",
            (MoveKind::Rw, Turn::Half) => "Rw2",
            (MoveKind::Rw, Turn::CCW) => "Rw'",
            (MoveKind::Lw, Turn::CW) => "Lw",
            (MoveKind::Lw, Turn::Half) => "Lw2",
            (MoveKind::Lw, Turn::CCW) => "Lw'",
            (MoveKind::Fw, Turn::CW) => "Fw",
            (MoveKind::Fw, Turn::Half) => "Fw2",
            (MoveKind::Fw, Turn::CCW) => "Fw'",
            (MoveKind::Bw, Turn::CW) => "Bw",
            (MoveKind::Bw, Turn::Half) => "Bw2",
            (MoveKind::Bw, Turn::CCW) => "Bw'",
            (MoveKind::InnerU, Turn::CW) => "u",
            (MoveKind::InnerU, Turn::Half) => "u2",
            (MoveKind::InnerU, Turn::CCW) => "u'",
            (MoveKind::InnerD, Turn::CW) => "d",
            (MoveKind::InnerD, Turn::Half) => "d2",
            (MoveKind::InnerD, Turn::CCW) => "d'",
            (MoveKind::InnerR, Turn::CW) => "r",
            (MoveKind::InnerR, Turn::Half) => "r2",
            (MoveKind::InnerR, Turn::CCW) => "r'",
            (MoveKind::InnerL, Turn::CW) => "l",
            (MoveKind::InnerL, Turn::Half) => "l2",
            (MoveKind::InnerL, Turn::CCW) => "l'",
            (MoveKind::InnerF, Turn::CW) => "f",
            (MoveKind::InnerF, Turn::Half) => "f2",
            (MoveKind::InnerF, Turn::CCW) => "f'",
            (MoveKind::InnerB, Turn::CW) => "b",
            (MoveKind::InnerB, Turn::Half) => "b2",
            (MoveKind::InnerB, Turn::CCW) => "b'",
            (MoveKind::X, Turn::CW) => "x",
            (MoveKind::X, Turn::Half) => "x2",
            (MoveKind::X, Turn::CCW) => "x'",
            (MoveKind::Y, Turn::CW) => "y",
            (MoveKind::Y, Turn::Half) => "y2",
            (MoveKind::Y, Turn::CCW) => "y'",
            (MoveKind::Z, Turn::CW) => "z",
            (MoveKind::Z, Turn::Half) => "z2",
            (MoveKind::Z, Turn::CCW) => "z'",
        }
    }

    pub const fn kind_index(kind: MoveKind) -> usize {
        kind as usize
    }
}

impl fmt::Display for Move {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.label())
    }
}

impl FromStr for Move {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let trimmed = s.trim();
        if trimmed.is_empty() {
            return Err("Empty move token".to_string());
        }

        let (base, suffix) = if let Some(b) = trimmed.strip_suffix("2'") {
            (b, "2")
        } else if let Some(b) = trimmed.strip_suffix('\'') {
            (b, "'")
        } else if let Some(b) = trimmed.strip_suffix('’') {
            (b, "'")
        } else if let Some(b) = trimmed.strip_suffix('2') {
            (b, "2")
        } else {
            (trimmed, "")
        };

        let turn = match suffix {
            "'" => Turn::CCW,
            "2" => Turn::Half,
            _ => Turn::CW,
        };

        let kind = match base {
            "U" => MoveKind::U,
            "D" => MoveKind::D,
            "R" => MoveKind::R,
            "L" => MoveKind::L,
            "F" => MoveKind::F,
            "B" => MoveKind::B,
            "Uw" | "UW" => MoveKind::Uw,
            "Dw" | "DW" => MoveKind::Dw,
            "Rw" | "RW" => MoveKind::Rw,
            "Lw" | "LW" => MoveKind::Lw,
            "Fw" | "FW" => MoveKind::Fw,
            "Bw" | "BW" => MoveKind::Bw,
            "u" | "2U" => MoveKind::InnerU,
            "d" | "2D" => MoveKind::InnerD,
            "r" | "2R" => MoveKind::InnerR,
            "l" | "2L" => MoveKind::InnerL,
            "f" | "2F" => MoveKind::InnerF,
            "b" | "2B" => MoveKind::InnerB,
            "x" | "X" => MoveKind::X,
            "y" | "Y" => MoveKind::Y,
            "z" | "Z" => MoveKind::Z,
            other => return Err(format!("Unknown move token: '{other}' (in '{trimmed}')")),
        };

        Ok(Move { kind, turn })
    }
}

/// Parse a whitespace-separated sequence of moves.
pub fn parse_moves(seq: &str) -> Result<Vec<Move>, String> {
    seq.split_whitespace().map(Move::from_str).collect()
}

/// Invert a sequence of moves (reverse order and invert each move).
pub fn invert_moves(moves: &[Move]) -> Vec<Move> {
    moves.iter().rev().map(|m| m.inverse()).collect()
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
struct Vec3 {
    x: i8,
    y: i8,
    z: i8,
}

/// Map (face, row, col) to integer 3D position in {-3,-1,1,3} and unit normal.
fn sticker_to_3d(face: Face, row: usize, col: usize) -> (Vec3, Vec3) {
    let r = row as i8;
    let c = col as i8;
    let v_pos = 3 - 2 * r; // +3 at top row, -3 at bottom row
    let v_neg = -3 + 2 * r; // -3 at top row, +3 at bottom row
    let h_pos = -3 + 2 * c; // -3 at left col, +3 at right col
    let h_neg = 3 - 2 * c; // +3 at left col, -3 at right col

    match face {
        Face::U => (
            Vec3 {
                x: h_pos,
                y: 3,
                z: v_neg,
            },
            Vec3 { x: 0, y: 1, z: 0 },
        ),
        Face::D => (
            Vec3 {
                x: h_pos,
                y: -3,
                z: v_pos,
            },
            Vec3 { x: 0, y: -1, z: 0 },
        ),
        Face::F => (
            Vec3 {
                x: h_pos,
                y: v_pos,
                z: 3,
            },
            Vec3 { x: 0, y: 0, z: 1 },
        ),
        Face::B => (
            Vec3 {
                x: h_neg,
                y: v_pos,
                z: -3,
            },
            Vec3 { x: 0, y: 0, z: -1 },
        ),
        Face::R => (
            Vec3 {
                x: 3,
                y: v_pos,
                z: h_neg,
            },
            Vec3 { x: 1, y: 0, z: 0 },
        ),
        Face::L => (
            Vec3 {
                x: -3,
                y: v_pos,
                z: h_pos,
            },
            Vec3 { x: -1, y: 0, z: 0 },
        ),
    }
}

fn find_sticker_index(pos: Vec3, norm: Vec3) -> usize {
    for face in Face::ALL {
        for r in 0..SIDE {
            for c in 0..SIDE {
                let (p, n) = sticker_to_3d(face, r, c);
                if p == pos && n == norm {
                    return Cube4x4::idx(face, r, c);
                }
            }
        }
    }
    unreachable!("Invalid rotated 3D sticker ({pos:?}, {norm:?})");
}

#[derive(Clone, Copy)]
enum Axis {
    X,
    Y,
    Z,
}

/// Rotate a vector by one clockwise quarter-turn looking along -axis (or +axis if dir = -1).
fn rot_cw(v: Vec3, axis: Axis, positive_face: bool) -> Vec3 {
    match (axis, positive_face) {
        // R clockwise: +Z -> +Y -> -Z -> -Y
        (Axis::X, true) => Vec3 {
            x: v.x,
            y: v.z,
            z: -v.y,
        },
        // L clockwise: +Y -> +Z -> -Y -> -Z
        (Axis::X, false) => Vec3 {
            x: v.x,
            y: -v.z,
            z: v.y,
        },
        // U clockwise: +Z -> -X -> -Z -> +X
        (Axis::Y, true) => Vec3 {
            x: -v.z,
            y: v.y,
            z: v.x,
        },
        // D clockwise: +Z -> +X -> -Z -> -X
        (Axis::Y, false) => Vec3 {
            x: v.z,
            y: v.y,
            z: -v.x,
        },
        // F clockwise: +Y -> +X -> -Y -> -X
        (Axis::Z, true) => Vec3 {
            x: v.y,
            y: -v.x,
            z: v.z,
        },
        // B clockwise: +Y -> -X -> -Y -> +X
        (Axis::Z, false) => Vec3 {
            x: -v.y,
            y: v.x,
            z: v.z,
        },
    }
}

fn build_perm_table() -> [[usize; TOTAL_STICKERS]; 21] {
    let kinds = [
        MoveKind::U,
        MoveKind::D,
        MoveKind::R,
        MoveKind::L,
        MoveKind::F,
        MoveKind::B,
        MoveKind::Uw,
        MoveKind::Dw,
        MoveKind::Rw,
        MoveKind::Lw,
        MoveKind::Fw,
        MoveKind::Bw,
        MoveKind::InnerU,
        MoveKind::InnerD,
        MoveKind::InnerR,
        MoveKind::InnerL,
        MoveKind::InnerF,
        MoveKind::InnerB,
        MoveKind::X,
        MoveKind::Y,
        MoveKind::Z,
    ];

    let mut tables = [[0usize; TOTAL_STICKERS]; 21];

    for kind in kinds {
        let mut perm = [0usize; TOTAL_STICKERS];
        for face in Face::ALL {
            for r in 0..SIDE {
                for c in 0..SIDE {
                    let src_idx = Cube4x4::idx(face, r, c);
                    let (pos, norm) = sticker_to_3d(face, r, c);

                    let (affected, axis, pos_face) = match kind {
                        MoveKind::U => (pos.y == 3, Axis::Y, true),
                        MoveKind::D => (pos.y == -3, Axis::Y, false),
                        MoveKind::R => (pos.x == 3, Axis::X, true),
                        MoveKind::L => (pos.x == -3, Axis::X, false),
                        MoveKind::F => (pos.z == 3, Axis::Z, true),
                        MoveKind::B => (pos.z == -3, Axis::Z, false),
                        MoveKind::Uw => (pos.y >= 1, Axis::Y, true),
                        MoveKind::Dw => (pos.y <= -1, Axis::Y, false),
                        MoveKind::Rw => (pos.x >= 1, Axis::X, true),
                        MoveKind::Lw => (pos.x <= -1, Axis::X, false),
                        MoveKind::Fw => (pos.z >= 1, Axis::Z, true),
                        MoveKind::Bw => (pos.z <= -1, Axis::Z, false),
                        MoveKind::InnerU => (pos.y == 1, Axis::Y, true),
                        MoveKind::InnerD => (pos.y == -1, Axis::Y, false),
                        MoveKind::InnerR => (pos.x == 1, Axis::X, true),
                        MoveKind::InnerL => (pos.x == -1, Axis::X, false),
                        MoveKind::InnerF => (pos.z == 1, Axis::Z, true),
                        MoveKind::InnerB => (pos.z == -1, Axis::Z, false),
                        MoveKind::X => (true, Axis::X, true),
                        MoveKind::Y => (true, Axis::Y, true),
                        MoveKind::Z => (true, Axis::Z, true),
                    };

                    let dst_idx = if affected {
                        let new_pos = rot_cw(pos, axis, pos_face);
                        let new_norm = rot_cw(norm, axis, pos_face);
                        find_sticker_index(new_pos, new_norm)
                    } else {
                        src_idx
                    };

                    // dst_idx receives the color that was previously at src_idx.
                    perm[dst_idx] = src_idx;
                }
            }
        }
        tables[Move::kind_index(kind)] = perm;
    }

    tables
}

fn perm_tables() -> &'static [[usize; TOTAL_STICKERS]; 21] {
    static TABLES: OnceLock<[[usize; TOTAL_STICKERS]; 21]> = OnceLock::new();
    TABLES.get_or_init(build_perm_table)
}

impl Cube4x4 {
    /// Apply a single move in place using precomputed 3D permutation tables.
    pub fn apply_move(&mut self, mv: Move) {
        let perm = &perm_tables()[Move::kind_index(mv.kind)];
        let reps = mv.turn as u8;
        let mut buf = [super::state::Color::White; TOTAL_STICKERS];
        for _ in 0..reps {
            for (dst, &src) in perm.iter().enumerate() {
                buf[dst] = self.stickers[src];
            }
            self.stickers.copy_from_slice(&buf);
        }
    }

    /// Apply a slice of moves in order.
    pub fn apply_moves(&mut self, moves: &[Move]) {
        for &m in moves {
            self.apply_move(m);
        }
    }

    /// Parse and apply a whitespace-separated move string.
    pub fn apply_move_str(&mut self, seq: &str) -> Result<(), String> {
        let moves = parse_moves(seq)?;
        self.apply_moves(&moves);
        Ok(())
    }
}
