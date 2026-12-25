//! Core 4x4 Rubik's Cube state representation.
//!
//! Stickers are stored as 96 entries (6 faces x 4 rows x 4 columns) in face order:
//! `U (0..16)`, `R (16..32)`, `F (32..48)`, `D (48..64)`, `L (64..80)`, `B (80..96)`.
//! Row-major order from top-left to bottom-right when looking directly at each face.

use serde::{Deserialize, Serialize};
use std::fmt;

pub const FACE_COUNT: usize = 6;
pub const SIDE: usize = 4;
pub const FACE_STICKERS: usize = SIDE * SIDE;
pub const TOTAL_STICKERS: usize = FACE_COUNT * FACE_STICKERS;

/// Face identifier matching standard WCA notation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[repr(u8)]
pub enum Face {
    U = 0,
    R = 1,
    F = 2,
    D = 3,
    L = 4,
    B = 5,
}

impl Face {
    pub const ALL: [Face; 6] = [Face::U, Face::R, Face::F, Face::D, Face::L, Face::B];

    pub const fn index(self) -> usize {
        self as usize
    }

    pub const fn solved_color(self) -> Color {
        match self {
            Face::U => Color::White,
            Face::R => Color::Red,
            Face::F => Color::Green,
            Face::D => Color::Yellow,
            Face::L => Color::Orange,
            Face::B => Color::Blue,
        }
    }

    pub const fn from_index(idx: usize) -> Self {
        match idx {
            0 => Face::U,
            1 => Face::R,
            2 => Face::F,
            3 => Face::D,
            4 => Face::L,
            _ => Face::B,
        }
    }
}

impl fmt::Display for Face {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let ch = match self {
            Face::U => 'U',
            Face::R => 'R',
            Face::F => 'F',
            Face::D => 'D',
            Face::L => 'L',
            Face::B => 'B',
        };
        write!(f, "{ch}")
    }
}

/// Sticker color using standard Western color scheme:
/// White opposite Yellow, Green opposite Blue, Red opposite Orange.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Color {
    #[serde(rename = "W")]
    White,
    #[serde(rename = "R")]
    Red,
    #[serde(rename = "G")]
    Green,
    #[serde(rename = "Y")]
    Yellow,
    #[serde(rename = "O")]
    Orange,
    #[serde(rename = "B")]
    Blue,
}

impl Color {
    pub const ALL: [Color; 6] = [
        Color::White,
        Color::Red,
        Color::Green,
        Color::Yellow,
        Color::Orange,
        Color::Blue,
    ];

    pub const fn index(self) -> usize {
        match self {
            Color::White => 0,
            Color::Red => 1,
            Color::Green => 2,
            Color::Yellow => 3,
            Color::Orange => 4,
            Color::Blue => 5,
        }
    }

    pub const fn opposite(self) -> Self {
        match self {
            Color::White => Color::Yellow,
            Color::Yellow => Color::White,
            Color::Green => Color::Blue,
            Color::Blue => Color::Green,
            Color::Red => Color::Orange,
            Color::Orange => Color::Red,
        }
    }

    pub const fn name(self) -> &'static str {
        match self {
            Color::White => "White",
            Color::Red => "Red",
            Color::Green => "Green",
            Color::Yellow => "Yellow",
            Color::Orange => "Orange",
            Color::Blue => "Blue",
        }
    }

    pub const fn solved_face(self) -> Face {
        match self {
            Color::White => Face::U,
            Color::Red => Face::R,
            Color::Green => Face::F,
            Color::Yellow => Face::D,
            Color::Orange => Face::L,
            Color::Blue => Face::B,
        }
    }
}

impl fmt::Display for Color {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let ch = match self {
            Color::White => 'W',
            Color::Red => 'R',
            Color::Green => 'G',
            Color::Yellow => 'Y',
            Color::Orange => 'O',
            Color::Blue => 'B',
        };
        write!(f, "{ch}")
    }
}

/// Complete 96-sticker representation of a 4x4 Rubik's Cube.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Cube4x4 {
    pub stickers: Vec<Color>,
}

impl Default for Cube4x4 {
    fn default() -> Self {
        Self::solved()
    }
}

impl Cube4x4 {
    /// Create a solved 4x4 cube in standard WCA orientation (White U, Green F).
    pub fn solved() -> Self {
        let mut stickers = Vec::with_capacity(TOTAL_STICKERS);
        for face in Face::ALL {
            let color = face.solved_color();
            for _ in 0..FACE_STICKERS {
                stickers.push(color);
            }
        }
        Self { stickers }
    }

    /// Construct from a 96-length slice, returning None if length is wrong.
    pub fn from_stickers(stickers: Vec<Color>) -> Option<Self> {
        if stickers.len() == TOTAL_STICKERS {
            Some(Self { stickers })
        } else {
            None
        }
    }

    #[inline]
    pub const fn idx(face: Face, row: usize, col: usize) -> usize {
        face.index() * FACE_STICKERS + row * SIDE + col
    }

    #[inline]
    pub fn get(&self, face: Face, row: usize, col: usize) -> Color {
        self.stickers[Self::idx(face, row, col)]
    }

    #[inline]
    pub fn set(&mut self, face: Face, row: usize, col: usize, color: Color) {
        let i = Self::idx(face, row, col);
        self.stickers[i] = color;
    }

    /// True if all 6 faces are uniform (regardless of overall cube rotation).
    pub fn is_solved(&self) -> bool {
        for face in Face::ALL {
            let first = self.get(face, 0, 0);
            for r in 0..SIDE {
                for c in 0..SIDE {
                    if self.get(face, r, c) != first {
                        return false;
                    }
                }
            }
        }
        true
    }

    /// True if all 6 faces match the canonical solved color scheme.
    pub fn is_solved_canonical(&self) -> bool {
        for face in Face::ALL {
            let target = face.solved_color();
            for r in 0..SIDE {
                for c in 0..SIDE {
                    if self.get(face, r, c) != target {
                        return false;
                    }
                }
            }
        }
        true
    }

    /// True if all 6 2x2 centers are uniform (in canonical orientation).
    pub fn centers_solved(&self) -> bool {
        for face in Face::ALL {
            let target = face.solved_color();
            for r in 1..=2 {
                for c in 1..=2 {
                    if self.get(face, r, c) != target {
                        return false;
                    }
                }
            }
        }
        true
    }
}
