//! Tauri IPC command handlers bridging the pure-Rust 4x4 engine to the React UI.

use crate::cube::{
    get_move_catalog, parse_moves, scrambled_cube, solve_cube, validate_cube, Cube4x4, MoveCard,
    SolveResult, ValidationReport,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct ScrambleResponse {
    pub state: Cube4x4,
    pub moves: Vec<String>,
}

#[tauri::command]
pub fn validate_cube_cmd(state: Cube4x4) -> ValidationReport {
    validate_cube(&state)
}

#[tauri::command]
pub async fn solve_cube_cmd(state: Cube4x4) -> Result<SolveResult, String> {
    tokio::task::spawn_blocking(move || solve_cube(&state))
        .await
        .map_err(|e| format!("Solver thread error: {e}"))
}

#[tauri::command]
pub fn apply_moves_cmd(state: Cube4x4, moves: Vec<String>) -> Result<Cube4x4, String> {
    let mut cube = state;
    for token in moves {
        let parsed = parse_moves(&token)?;
        cube.apply_moves(&parsed);
    }
    Ok(cube)
}

#[tauri::command]
pub fn scramble_cube_cmd(length: Option<usize>) -> ScrambleResponse {
    let len = length.unwrap_or(28).clamp(4, 60);
    let (state, moves) = scrambled_cube(len);
    ScrambleResponse {
        state,
        moves: moves.into_iter().map(|m| m.to_string()).collect(),
    }
}

#[tauri::command]
pub fn get_move_catalog_cmd() -> Vec<MoveCard> {
    get_move_catalog()
}
