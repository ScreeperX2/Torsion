/**
 * Thin typed wrapper over Tauri IPC commands with graceful browser-preview fallback.
 */
import { invoke } from '@tauri-apps/api/core';
import {
  Cube4x4State,
  MoveCard,
  ScrambleResponse,
  SolveResult,
  ValidationReport,
} from './types';
import { FALLBACK_CATALOG, applyMoveSequence, createSolvedCube } from './cube/cubeMath';

const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function validateCube(state: Cube4x4State): Promise<ValidationReport> {
  if (isTauri()) {
    return invoke<ValidationReport>('validate_cube_cmd', { state });
  }
  const counts: Record<string, number> = { W: 0, R: 0, G: 0, Y: 0, O: 0, B: 0 };
  for (const c of state.stickers) counts[c] = (counts[c] ?? 0) + 1;
  const errors = Object.entries(counts)
    .filter(([, n]) => n !== 16)
    .map(([col, n]) => ({
      code: 'COLOR_COUNT',
      message: `${col} appears ${n} times (must be 16).`,
      locations: [],
    }));
  return { valid: errors.length === 0, color_counts: counts, errors };
}

export async function solveCube(state: Cube4x4State): Promise<SolveResult> {
  if (isTauri()) {
    return invoke<SolveResult>('solve_cube_cmd', { state });
  }
  return {
    solved: false,
    already_solved: false,
    total_moves: 0,
    has_oll_parity: false,
    has_pll_parity: false,
    elapsed_ms: 0,
    stages: [],
    all_moves: [],
    error: 'Run inside the Torsion desktop app (`npm run tauri dev`) to execute the pure-Rust solver engine.',
  };
}

export async function applyMoves(state: Cube4x4State, moves: string[]): Promise<Cube4x4State> {
  if (isTauri()) {
    return invoke<Cube4x4State>('apply_moves_cmd', { state, moves });
  }
  return applyMoveSequence(state, moves);
}

export async function scrambleCube(length = 24): Promise<ScrambleResponse> {
  if (isTauri()) {
    return invoke<ScrambleResponse>('scramble_cube_cmd', { length });
  }
  const pool = ['U', "U'", 'R', "R'", 'F', "F'", 'D', "D'", 'L', "L'", 'B', "B'", 'Rw', 'Uw', 'Fw'];
  const moves: string[] = [];
  for (let i = 0; i < length; i++) moves.push(pool[Math.floor(Math.random() * pool.length)]);
  return { state: applyMoveSequence(createSolvedCube(), moves), moves };
}

export async function getMoveCatalog(): Promise<MoveCard[]> {
  if (isTauri()) {
    return invoke<MoveCard[]>('get_move_catalog_cmd');
  }
  return FALLBACK_CATALOG;
}
