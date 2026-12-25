//! Notation & Parity tutorial catalog — single source of truth for the UI and docs.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MoveCard {
    pub id: String,
    pub code: String,
    pub name: String,
    pub category: String, // "outer" | "wide" | "inner" | "rotation" | "parity"
    pub description: String,
    pub moves: Vec<String>,
    pub gif_file: String,
}

pub fn get_move_catalog() -> Vec<MoveCard> {
    let mut cards = Vec::new();

    let outer = [
        ("F", "Front CW", "Turn the front face 90° clockwise looking directly at it."),
        ("F'", "Front CCW", "The prime (') means counter-clockwise. Turn the front face 90° counter-clockwise."),
        ("F2", "Front 180°", "Half turn — rotate the front face 180° (direction doesn't matter)."),
        ("B", "Back CW", "Turn the back face 90° clockwise as viewed from behind the cube."),
        ("B'", "Back CCW", "Turn the back face 90° counter-clockwise as viewed from behind."),
        ("B2", "Back 180°", "Rotate the back face a full 180°."),
        ("R", "Right CW", "Turn the right face 90° clockwise (front edge moves upward)."),
        ("R'", "Right CCW", "Turn the right face 90° counter-clockwise (front edge moves downward)."),
        ("R2", "Right 180°", "Rotate the right face 180°."),
        ("L", "Left CW", "Turn the left face 90° clockwise (front edge moves downward)."),
        ("L'", "Left CCW", "Turn the left face 90° counter-clockwise (front edge moves upward)."),
        ("L2", "Left 180°", "Rotate the left face 180°."),
        ("U", "Up CW", "Turn the top face 90° clockwise looking down from above."),
        ("U'", "Up CCW", "Turn the top face 90° counter-clockwise looking down from above."),
        ("U2", "Up 180°", "Rotate the top face 180°."),
        ("D", "Down CW", "Turn the bottom face 90° clockwise looking up from beneath."),
        ("D'", "Down CCW", "Turn the bottom face 90° counter-clockwise looking up from beneath."),
        ("D2", "Down 180°", "Rotate the bottom face 180°."),
    ];

    for (code, name, desc) in outer {
        cards.push(MoveCard {
            id: code.replace('\'', "p").to_lowercase(),
            code: code.to_string(),
            name: name.to_string(),
            category: "outer".to_string(),
            description: desc.to_string(),
            moves: vec![code.to_string()],
            gif_file: format!("{}.gif", code.replace('\'', "p")),
        });
    }

    let wide = [
        ("Fw", "Front Wide CW", "Turn the front outer layer and its adjacent inner slice together 90° clockwise."),
        ("Fw'", "Front Wide CCW", "Turn the front two layers together 90° counter-clockwise."),
        ("Rw", "Right Wide CW", "Turn the right outer layer and inner-right slice together 90° clockwise."),
        ("Rw'", "Right Wide CCW", "Turn the right two layers together 90° counter-clockwise."),
        ("Lw", "Left Wide CW", "Turn the left outer layer and inner-left slice together 90° clockwise."),
        ("Lw'", "Left Wide CCW", "Turn the left two layers together 90° counter-clockwise."),
        ("Uw", "Up Wide CW", "Turn the top two layers together 90° clockwise."),
        ("Uw'", "Up Wide CCW", "Turn the top two layers together 90° counter-clockwise."),
        ("Dw", "Down Wide CW", "Turn the bottom two layers together 90° clockwise."),
        ("Dw'", "Down Wide CCW", "Turn the bottom two layers together 90° counter-clockwise."),
        ("Bw", "Back Wide CW", "Turn the back two layers together 90° clockwise."),
        ("Bw'", "Back Wide CCW", "Turn the back two layers together 90° counter-clockwise."),
    ];

    for (code, name, desc) in wide {
        cards.push(MoveCard {
            id: code.replace('\'', "p").to_lowercase(),
            code: code.to_string(),
            name: name.to_string(),
            category: "wide".to_string(),
            description: desc.to_string(),
            moves: vec![code.to_string()],
            gif_file: format!("{}.gif", code.replace('\'', "p")),
        });
    }

    let inner = [
        ("f", "Inner Front Slice", "Lowercase SiGN notation: turn only the inner slice behind F clockwise 90°."),
        ("r", "Inner Right Slice", "Turn only the inner slice left of R clockwise 90° (core of PLL parity)."),
        ("l", "Inner Left Slice", "Turn only the inner slice right of L clockwise 90°."),
        ("u", "Inner Up Slice", "Turn only the upper equatorial slice clockwise 90° (used in edge pairing)."),
        ("d", "Inner Down Slice", "Turn only the lower equatorial slice clockwise 90°."),
        ("b", "Inner Back Slice", "Turn only the inner slice in front of B clockwise 90°."),
    ];

    for (code, name, desc) in inner {
        cards.push(MoveCard {
            id: format!("inner_{code}"),
            code: code.to_string(),
            name: name.to_string(),
            category: "inner".to_string(),
            description: desc.to_string(),
            moves: vec![code.to_string()],
            gif_file: format!("inner_{code}.gif"),
        });
    }

    let rotations = [
        ("x", "Rotate X CW", "Rotate the entire cube 90° along R (front face moves up to top)."),
        ("x'", "Rotate X CCW", "Rotate the entire cube 90° along R' (top face moves down to front)."),
        ("y", "Rotate Y CW", "Rotate the entire cube 90° along U (front face moves left)."),
        ("y'", "Rotate Y CCW", "Rotate the entire cube 90° along U' (front face moves right)."),
        ("z", "Rotate Z CW", "Rotate the entire cube 90° along F (top face tilts right)."),
        ("z'", "Rotate Z CCW", "Rotate the entire cube 90° along F' (top face tilts left)."),
    ];

    for (code, name, desc) in rotations {
        cards.push(MoveCard {
            id: format!("rot_{}", code.replace('\'', "p")),
            code: code.to_string(),
            name: name.to_string(),
            category: "rotation".to_string(),
            description: desc.to_string(),
            moves: vec![code.to_string()],
            gif_file: format!("rot_{}.gif", code.replace('\'', "p")),
        });
    }

    // Dedicated 4x4 Parity Algorithm cards
    cards.push(MoveCard {
        id: "oll_parity".to_string(),
        code: "OLL Parity".to_string(),
        name: "Single Edge Flip (Lucas Parity)".to_string(),
        category: "parity".to_string(),
        description: "Occurs only on even-layered cubes when a single paired edge is flipped in the last layer. Preserves all centers and other edges.".to_string(),
        moves: [
            "Rw", "U2", "x", "Rw", "U2", "Rw", "U2", "Rw'", "U2",
            "Lw", "U2", "Rw'", "U2", "Rw", "U2", "Rw'", "U2", "Rw'",
        ]
        .into_iter()
        .map(String::from)
        .collect(),
        gif_file: "oll_parity.gif".to_string(),
    });

    cards.push(MoveCard {
        id: "pll_parity".to_string(),
        code: "PLL Parity".to_string(),
        name: "Opposite Edge Swap".to_string(),
        category: "parity".to_string(),
        description: "Swaps the front-top (UF) and back-top (UB) paired edges without disturbing corners, orientation, or centers.".to_string(),
        moves: ["r2", "U2", "r2", "Uw2", "r2", "u2"]
            .into_iter()
            .map(String::from)
            .collect(),
        gif_file: "pll_parity.gif".to_string(),
    });

    cards
}
