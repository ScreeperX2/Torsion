//! Strict 96-sticker state validation for 4x4 Rubik's Cubes.
//!
//! Validates:
//! - Total sticker count == 96
//! - Exact color counts (16 stickers per color)
//! - All 8 corners present with valid chiral color triples (no duplicates, no mirrored corners)
//! - Corner orientation sum == 0 (mod 3)
//! - All 24 wing edges present (each chiral wing pair appears exactly once, no impossible mono-color wings)

use super::state::{Color, Cube4x4, Face, TOTAL_STICKERS};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StickerPos {
    pub face: Face,
    pub row: usize,
    pub col: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationError {
    pub code: String,
    pub message: String,
    pub locations: Vec<StickerPos>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationReport {
    pub valid: bool,
    pub color_counts: HashMap<String, usize>,
    pub errors: Vec<ValidationError>,
}

/// Canonical 8 corner sticker positions ordered `(U/D facelet, clockwise-next, clockwise-next)`.
pub const CORNER_POSITIONS: [[(Face, usize, usize); 3]; 8] = [
    [(Face::U, 3, 3), (Face::R, 0, 0), (Face::F, 0, 3)], // UFR
    [(Face::U, 3, 0), (Face::F, 0, 0), (Face::L, 0, 3)], // UFL
    [(Face::U, 0, 0), (Face::L, 0, 0), (Face::B, 0, 3)], // UBL
    [(Face::U, 0, 3), (Face::B, 0, 0), (Face::R, 0, 3)], // UBR
    [(Face::D, 0, 3), (Face::F, 3, 3), (Face::R, 3, 0)], // DFR
    [(Face::D, 0, 0), (Face::L, 3, 3), (Face::F, 3, 0)], // DFL
    [(Face::D, 3, 0), (Face::B, 3, 3), (Face::L, 3, 0)], // DBL
    [(Face::D, 3, 3), (Face::R, 3, 3), (Face::B, 3, 0)], // DBR
];

/// Canonical solved corner color triples matching `CORNER_POSITIONS` in clockwise order.
pub const SOLVED_CORNERS: [[Color; 3]; 8] = [
    [Color::White, Color::Red, Color::Green],     // UFR
    [Color::White, Color::Green, Color::Orange],  // UFL
    [Color::White, Color::Orange, Color::Blue],   // UBL
    [Color::White, Color::Blue, Color::Red],      // UBR
    [Color::Yellow, Color::Green, Color::Red],    // DFR
    [Color::Yellow, Color::Orange, Color::Green], // DFL
    [Color::Yellow, Color::Blue, Color::Orange],  // DBL
    [Color::Yellow, Color::Red, Color::Blue],     // DBR
];

/// 24 wing sticker pairs `(primary, secondary)` forming the 12 edges of a 4x4 cube.
///
/// Ordered so that the two wings belonging to each physical 3x3 edge sit at `(2k, 2k+1)`.
/// Note: on a 4x4 cube, each wing `(A, B)` is uniquely chiral — it CANNOT flip in place;
/// its twin on the same edge is `(B, A)` in the opposite orientation slot!
pub const WING_POSITIONS: [[(Face, usize, usize); 2]; 24] = [
    // UF edge
    [(Face::U, 3, 1), (Face::F, 0, 1)],
    [(Face::F, 0, 2), (Face::U, 3, 2)],
    // UR edge
    [(Face::U, 2, 3), (Face::R, 0, 1)],
    [(Face::R, 0, 2), (Face::U, 1, 3)],
    // UB edge
    [(Face::U, 0, 2), (Face::B, 0, 1)],
    [(Face::B, 0, 2), (Face::U, 0, 1)],
    // UL edge
    [(Face::U, 1, 0), (Face::L, 0, 1)],
    [(Face::L, 0, 2), (Face::U, 2, 0)],
    // DF edge
    [(Face::D, 0, 2), (Face::F, 3, 2)],
    [(Face::F, 3, 1), (Face::D, 0, 1)],
    // DR edge
    [(Face::R, 3, 1), (Face::D, 1, 3)],
    [(Face::D, 2, 3), (Face::R, 3, 2)],
    // DB edge
    [(Face::D, 3, 1), (Face::B, 3, 2)],
    [(Face::B, 3, 1), (Face::D, 3, 2)],
    // DL edge
    [(Face::L, 3, 1), (Face::D, 2, 0)],
    [(Face::D, 1, 0), (Face::L, 3, 2)],
    // FR edge
    [(Face::R, 1, 0), (Face::F, 1, 3)],
    [(Face::F, 2, 3), (Face::R, 2, 0)],
    // FL edge
    [(Face::F, 1, 0), (Face::L, 1, 3)],
    [(Face::L, 2, 3), (Face::F, 2, 0)],
    // BR edge
    [(Face::B, 1, 0), (Face::R, 1, 3)],
    [(Face::R, 2, 3), (Face::B, 2, 0)],
    // BL edge
    [(Face::L, 1, 0), (Face::B, 1, 3)],
    [(Face::B, 2, 3), (Face::L, 2, 0)],
];

fn match_corner(colors: [Color; 3]) -> Option<(usize, usize)> {
    for (id, solved) in SOLVED_CORNERS.iter().enumerate() {
        for twist in 0..3 {
            if colors[0] == solved[twist]
                && colors[1] == solved[(twist + 1) % 3]
                && colors[2] == solved[(twist + 2) % 3]
            {
                return Some((id, twist));
            }
        }
    }
    None
}

fn to_locs(coords: &[(Face, usize, usize)]) -> Vec<StickerPos> {
    coords
        .iter()
        .map(|&(face, row, col)| StickerPos { face, row, col })
        .collect()
}

/// Strictly validate a 4x4 Rubik's Cube state.
pub fn validate_cube(cube: &Cube4x4) -> ValidationReport {
    let mut errors = Vec::new();
    let mut counts = [0usize; 6];

    if cube.stickers.len() != TOTAL_STICKERS {
        errors.push(ValidationError {
            code: "INVALID_LENGTH".to_string(),
            message: format!(
                "Expected {TOTAL_STICKERS} stickers (6 × 4 × 4), got {}.",
                cube.stickers.len()
            ),
            locations: vec![],
        });
        return ValidationReport {
            valid: false,
            color_counts: HashMap::new(),
            errors,
        };
    }

    for &c in &cube.stickers {
        counts[c.index()] += 1;
    }

    let mut color_counts = HashMap::new();
    for c in Color::ALL {
        let count = counts[c.index()];
        color_counts.insert(c.to_string(), count);
        if count != 16 {
            let mut locs = Vec::new();
            if count > 16 {
                for face in Face::ALL {
                    for r in 0..4 {
                        for col in 0..4 {
                            if cube.get(face, r, col) == c {
                                locs.push(StickerPos { face, row: r, col });
                            }
                        }
                    }
                }
            }
            errors.push(ValidationError {
                code: "COLOR_COUNT".to_string(),
                message: format!(
                    "{} has {} sticker(s), but every color must appear exactly 16 times.",
                    c.name(),
                    count
                ),
                locations: locs,
            });
        }
    }

    // Only run piece checks when color counts are valid so error output stays focused.
    if errors.is_empty() {
        let mut seen_corners = [false; 8];
        let mut corner_twist_sum = 0usize;

        for coords in &CORNER_POSITIONS {
            let colors = [
                cube.get(coords[0].0, coords[0].1, coords[0].2),
                cube.get(coords[1].0, coords[1].1, coords[1].2),
                cube.get(coords[2].0, coords[2].1, coords[2].2),
            ];
            match match_corner(colors) {
                Some((id, twist)) => {
                    if seen_corners[id] {
                        errors.push(ValidationError {
                            code: "DUPLICATE_CORNER".to_string(),
                            message: format!(
                                "Duplicate corner piece detected ({}, {}, {}).",
                                colors[0].name(),
                                colors[1].name(),
                                colors[2].name()
                            ),
                            locations: to_locs(coords),
                        });
                    } else {
                        seen_corners[id] = true;
                        corner_twist_sum += twist;
                    }
                }
                None => {
                    errors.push(ValidationError {
                        code: "INVALID_CORNER".to_string(),
                        message: format!(
                            "Impossible corner sticker combination: {}, {}, {}.",
                            colors[0].name(),
                            colors[1].name(),
                            colors[2].name()
                        ),
                        locations: to_locs(coords),
                    });
                }
            }
        }

        if errors.is_empty() && corner_twist_sum % 3 != 0 {
            errors.push(ValidationError {
                code: "CORNER_TWIST".to_string(),
                message:
                    "A single corner is twisted (corner orientation sum is not divisible by 3)."
                        .to_string(),
                locations: CORNER_POSITIONS.iter().flat_map(|c| to_locs(c)).collect(),
            });
        }

        // Validate chiral 4x4 wing pairs: every non-opposite ordered pair (A, B) appears once.
        let mut seen_wings: HashMap<(Color, Color), &[(Face, usize, usize); 2]> = HashMap::new();
        for pair in &WING_POSITIONS {
            let c1 = cube.get(pair[0].0, pair[0].1, pair[0].2);
            let c2 = cube.get(pair[1].0, pair[1].1, pair[1].2);
            if c1 == c2 || c1.opposite() == c2 {
                errors.push(ValidationError {
                    code: "INVALID_WING".to_string(),
                    message: format!(
                        "Impossible edge wing pair ({} / {}). Opposite or identical colors cannot share an edge.",
                        c1.name(),
                        c2.name()
                    ),
                    locations: to_locs(pair),
                });
                continue;
            }
            if let Some(prev) = seen_wings.insert((c1, c2), pair) {
                let mut locs = to_locs(prev);
                locs.extend(to_locs(pair));
                errors.push(ValidationError {
                    code: "DUPLICATE_WING".to_string(),
                    message: format!(
                        "Duplicate chiral edge wing ({} / {}). One wing may be flipped or swapped with a wrong color.",
                        c1.name(),
                        c2.name()
                    ),
                    locations: locs,
                });
            }
        }
    }

    ValidationReport {
        valid: errors.is_empty(),
        color_counts,
        errors,
    }
}
