//! Random valid 4x4 Rubik's Cube scramble generator.

use super::moves::{Move, MoveKind, Turn};
use super::state::Cube4x4;
use rand::Rng;

const SCRAMBLE_KINDS: [MoveKind; 12] = [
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
];

fn axis_of(kind: MoveKind) -> u8 {
    match kind {
        MoveKind::U | MoveKind::D | MoveKind::Uw | MoveKind::Dw | MoveKind::InnerU | MoveKind::InnerD | MoveKind::Y => 0,
        MoveKind::R | MoveKind::L | MoveKind::Rw | MoveKind::Lw | MoveKind::InnerR | MoveKind::InnerL | MoveKind::X => 1,
        MoveKind::F | MoveKind::B | MoveKind::Fw | MoveKind::Bw | MoveKind::InnerF | MoveKind::InnerB | MoveKind::Z => 2,
    }
}

/// Generate a random WCA-style 4x4 scramble avoiding redundant consecutive axes.
pub fn random_scramble(length: usize) -> Vec<Move> {
    let mut rng = rand::rng();
    let mut moves = Vec::with_capacity(length);
    let mut last_axis: Option<u8> = None;

    for _ in 0..length {
        let mut kind = SCRAMBLE_KINDS[rng.random_range(0..SCRAMBLE_KINDS.len())];
        while Some(axis_of(kind)) == last_axis {
            kind = SCRAMBLE_KINDS[rng.random_range(0..SCRAMBLE_KINDS.len())];
        }
        let turn = match rng.random_range(0..3) {
            0 => Turn::CW,
            1 => Turn::Half,
            _ => Turn::CCW,
        };
        last_axis = Some(axis_of(kind));
        moves.push(Move::new(kind, turn));
    }
    moves
}

/// Return a scrambled cube alongside the scramble move list.
pub fn scrambled_cube(length: usize) -> (Cube4x4, Vec<Move>) {
    let scramble = random_scramble(length);
    let mut cube = Cube4x4::solved();
    cube.apply_moves(&scramble);
    (cube, scramble)
}
