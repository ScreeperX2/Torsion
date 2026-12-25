use torsion_lib::cube::{
    has_oll_parity, has_pll_parity, invert_moves, parse_moves, scrambled_cube, solve_cube,
    validate_cube, Color, Cube4x4, Face, Move, MoveKind, Turn,
};

#[test]
fn solved_cube_is_valid_and_solved() {
    let cube = Cube4x4::solved();
    assert!(cube.is_solved());
    assert!(cube.is_solved_canonical());
    assert!(cube.centers_solved());
    let report = validate_cube(&cube);
    assert!(report.valid, "Expected solved cube valid: {:?}", report.errors);
    assert!(report.errors.is_empty());
}

#[test]
fn all_moves_have_order_4_and_exact_inverses() {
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

    for kind in kinds {
        let m = Move::new(kind, Turn::CW);
        let inv = m.inverse();

        // M * M' == Identity
        let mut c = Cube4x4::solved();
        c.apply_move(m);
        assert!(
            !c.is_solved_canonical() || matches!(kind, MoveKind::X | MoveKind::Y | MoveKind::Z),
            "Move {m} had no effect"
        );
        c.apply_move(inv);
        assert!(c.is_solved_canonical(), "Move {m} * {inv} != identity");

        // M^4 == Identity
        let mut c4 = Cube4x4::solved();
        for _ in 0..4 {
            c4.apply_move(m);
        }
        assert!(c4.is_solved_canonical(), "Move {m}^4 != identity");

        // M2 == M * M
        let mut c2a = Cube4x4::solved();
        let mut c2b = Cube4x4::solved();
        c2a.apply_move(Move::new(kind, Turn::Half));
        c2b.apply_move(m);
        c2b.apply_move(m);
        assert_eq!(c2a, c2b, "Move {kind:?} half turn != two quarter turns");
    }
}

#[test]
fn random_scrambles_always_pass_validation() {
    for _ in 0..25 {
        let (cube, _moves) = scrambled_cube(30);
        let report = validate_cube(&cube);
        assert!(
            report.valid,
            "Valid scramble failed validation: {:?}",
            report.errors
        );
    }
}

#[test]
fn validator_catches_bad_color_count() {
    let mut cube = Cube4x4::solved();
    cube.set(Face::U, 0, 0, Color::Red);
    let report = validate_cube(&cube);
    assert!(!report.valid);
    assert!(report.errors.iter().any(|e| e.code == "COLOR_COUNT"));
}

#[test]
fn validator_catches_single_corner_twist() {
    let mut cube = Cube4x4::solved();
    // Twist UFR corner in place while keeping color counts identical
    let a = cube.get(Face::U, 3, 3);
    let b = cube.get(Face::R, 0, 0);
    let c = cube.get(Face::F, 0, 3);
    cube.set(Face::U, 3, 3, c);
    cube.set(Face::R, 0, 0, a);
    cube.set(Face::F, 0, 3, b);

    let report = validate_cube(&cube);
    assert!(!report.valid);
    assert!(report.errors.iter().any(|e| e.code == "CORNER_TWIST"));
}

#[test]
fn validator_catches_impossible_wing_pair() {
    let mut cube = Cube4x4::solved();
    // Swap Green at F(0,1) with Yellow at D(0,2): puts White/Yellow on UF wing (impossible)
    let g = cube.get(Face::F, 0, 1); // Green
    let y = cube.get(Face::D, 0, 2); // Yellow
    cube.set(Face::F, 0, 1, y);
    cube.set(Face::D, 0, 2, g);

    let report = validate_cube(&cube);
    assert!(!report.valid);
    assert!(report.errors.iter().any(|e| e.code == "INVALID_WING"));
}

#[test]
fn oll_parity_alg_toggles_parity_and_preserves_centers() {
    let mut cube = Cube4x4::solved();
    let oll = parse_moves("Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'").unwrap();
    cube.apply_moves(&oll);

    assert!(cube.centers_solved(), "OLL parity alg broke centers!");
    assert!(has_oll_parity(&cube), "Expected OLL parity after Lucas alg!");

    // Applying it again must cancel OLL parity
    cube.apply_moves(&oll);
    assert!(!has_oll_parity(&cube), "Expected OLL parity cleared!");
}

#[test]
fn pll_parity_alg_toggles_parity_and_preserves_centers() {
    let mut cube = Cube4x4::solved();
    let pll = parse_moves("r2 U2 r2 Uw2 r2 u2").unwrap();
    cube.apply_moves(&pll);

    assert!(cube.centers_solved(), "PLL parity alg broke centers!");
    assert!(has_pll_parity(&cube), "Expected PLL parity after r2 U2 r2 Uw2 r2 u2!");

    // Applying twice is an involution
    cube.apply_moves(&pll);
    assert!(cube.is_solved_canonical(), "PLL parity alg applied twice should return to solved!");
}

#[test]
fn solver_handles_already_solved_and_inverted_moves() {
    let solved = Cube4x4::solved();
    let res = solve_cube(&solved);
    assert!(res.solved);
    assert!(res.already_solved);
    assert_eq!(res.total_moves, 0);

    // Verify invert_moves works for parity test
    let sample = parse_moves("R U R' F' Rw Uw'").unwrap();
    let mut c = Cube4x4::solved();
    c.apply_moves(&sample);
    c.apply_moves(&invert_moves(&sample));
    assert!(c.is_solved_canonical());
}

#[test]
fn solver_fixes_oll_and_pll_parity_states() {
    let mut oll_cube = Cube4x4::solved();
    oll_cube.apply_move_str("Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'").unwrap();
    let res_oll = solve_cube(&oll_cube);
    assert!(res_oll.has_oll_parity, "Solver should detect OLL parity");
    assert!(res_oll.solved, "Solver should solve pure OLL parity state");

    let mut pll_cube = Cube4x4::solved();
    pll_cube.apply_move_str("r2 U2 r2 Uw2 r2 u2").unwrap();
    let res_pll = solve_cube(&pll_cube);
    assert!(res_pll.has_pll_parity, "Solver should detect PLL parity");
    assert!(res_pll.solved, "Solver should solve pure PLL parity state");
}
