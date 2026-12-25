export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export type CubeColor = 'W' | 'R' | 'G' | 'Y' | 'O' | 'B';

export interface Cube4x4State {
  stickers: CubeColor[];
}

export interface StickerPos {
  face: Face;
  row: number;
  col: number;
}

export interface ValidationError {
  code: string;
  message: string;
  locations: StickerPos[];
}

export interface ValidationReport {
  valid: boolean;
  color_counts: Record<string, number>;
  errors: ValidationError[];
}

export interface SolveStage {
  id: string;
  name: string;
  description: string;
  moves: string[];
}

export interface SolveResult {
  solved: boolean;
  already_solved: boolean;
  total_moves: number;
  has_oll_parity: boolean;
  has_pll_parity: boolean;
  elapsed_ms: number;
  stages: SolveStage[];
  all_moves: string[];
  error: string | null;
}

export interface MoveCard {
  id: string;
  code: string;
  name: string;
  category: 'outer' | 'wide' | 'inner' | 'rotation' | 'parity';
  description: string;
  moves: string[];
  gif_file: string;
}

export interface ScrambleResponse {
  state: Cube4x4State;
  moves: string[];
}

export type AppTheme = 'light' | 'dark';
export type AppTab = 'solve' | 'scan' | 'tutorial';

export const FACE_ORDER: Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];
export const COLOR_ORDER: CubeColor[] = ['W', 'Y', 'G', 'B', 'R', 'O'];

export const COLOR_META: Record<
  CubeColor,
  { name: string; hex: string; border: string; rgb: [number, number, number] }
> = {
  W: { name: 'White', hex: '#F8FAFC', border: '#CBD5E1', rgb: [248, 250, 252] },
  Y: { name: 'Yellow', hex: '#FACC15', border: '#CA8A04', rgb: [250, 204, 21] },
  G: { name: 'Green', hex: '#22C55E', border: '#16A34A', rgb: [34, 197, 94] },
  B: { name: 'Blue', hex: '#3B82F6', border: '#2563EB', rgb: [59, 130, 246] },
  R: { name: 'Red', hex: '#EF4444', border: '#DC2626', rgb: [239, 68, 68] },
  O: { name: 'Orange', hex: '#F97316', border: '#EA580C', rgb: [249, 115, 22] },
};

export const FACE_SOLVED_COLOR: Record<Face, CubeColor> = {
  U: 'W',
  R: 'R',
  F: 'G',
  D: 'Y',
  L: 'O',
  B: 'B',
};

export const FACE_LABEL: Record<Face, string> = {
  U: 'Up (White)',
  R: 'Right (Red)',
  F: 'Front (Green)',
  D: 'Down (Yellow)',
  L: 'Left (Orange)',
  B: 'Back (Blue)',
};
