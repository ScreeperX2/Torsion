import React, { useMemo, useState } from 'react';
import { stickerIndex } from '../cube/cubeMath';
import {
  COLOR_META,
  COLOR_ORDER,
  Cube4x4State,
  CubeColor,
  Face,
  ValidationReport,
} from '../types';

interface UnfoldedNetProps {
  cube: Cube4x4State;
  onPaint: (index: number, color: CubeColor) => void;
  validation?: ValidationReport | null;
}

const NET_LAYOUT: { face: Face; gridCol: number; gridRow: number; label: string }[] = [
  { face: 'U', gridCol: 1, gridRow: 0, label: 'U' },
  { face: 'L', gridCol: 0, gridRow: 1, label: 'L' },
  { face: 'F', gridCol: 1, gridRow: 1, label: 'F' },
  { face: 'R', gridCol: 2, gridRow: 1, label: 'R' },
  { face: 'B', gridCol: 3, gridRow: 1, label: 'B' },
  { face: 'D', gridCol: 1, gridRow: 2, label: 'D' },
];

export const UnfoldedNet: React.FC<UnfoldedNetProps> = ({ cube, onPaint, validation }) => {
  const [selectedColor, setSelectedColor] = useState<CubeColor>('W');
  const [isPainting, setIsPainting] = useState(false);

  const errorSet = useMemo(() => {
    const s = new Set<string>();
    if (!validation) return s;
    for (const err of validation.errors) {
      for (const loc of err.locations) {
        s.add(`${loc.face}:${loc.row}:${loc.col}`);
      }
    }
    return s;
  }, [validation]);

  const counts = useMemo(() => {
    const c: Record<CubeColor, number> = { W: 0, Y: 0, G: 0, B: 0, R: 0, O: 0 };
    for (const s of cube.stickers) c[s] = (c[s] ?? 0) + 1;
    return c;
  }, [cube]);

  return (
    <div
      className="flex flex-col gap-3 select-none"
      onPointerUp={() => setIsPainting(false)}
      onPointerLeave={() => setIsPainting(false)}
    >
      {/* Palette picker with live 16-sticker counters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {COLOR_ORDER.map((color) => {
            const meta = COLOR_META[color];
            const active = selectedColor === color;
            const count = counts[color];
            const ok = count === 16;
            return (
              <button
                key={color}
                type="button"
                onClick={() => setSelectedColor(color)}
                title={`${meta.name} (${count}/16)`}
                className="group relative flex flex-col items-center gap-0.5 rounded-lg p-1 transition-all"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  border: active ? '1.5px solid var(--accent)' : '1.5px solid transparent',
                }}
              >
                <span
                  className="block h-6 w-6 rounded-md transition-transform group-hover:scale-105"
                  style={{
                    backgroundColor: meta.hex,
                    border: `1px solid ${meta.border}`,
                  }}
                />
                <span
                  className="font-mono text-[10px] font-medium leading-none"
                  style={{ color: ok ? 'var(--text-muted)' : 'var(--danger)' }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Click or drag to paint
        </span>
      </div>

      {/* 2D unfolded 4x4 cube net */}
      <div
        className="grid grid-cols-4 gap-2 rounded-xl p-3"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {NET_LAYOUT.map(({ face, gridCol, gridRow, label }) => (
          <div
            key={face}
            style={{
              gridColumn: gridCol + 1,
              gridRow: gridRow + 1,
            }}
            className="flex flex-col gap-1"
          >
            <div className="flex items-center justify-between px-0.5">
              <span
                className="font-mono text-[10px] font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
                {label}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-[3px] rounded-md p-[3px]" style={{ background: 'var(--cube-body)' }}>
              {Array.from({ length: 16 }).map((_, i) => {
                const row = Math.floor(i / 4);
                const col = i % 4;
                const idx = stickerIndex(face, row, col);
                const color = cube.stickers[idx];
                const meta = COLOR_META[color];
                const isErr = errorSet.has(`${face}:${row}:${col}`);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${face} row ${row + 1} col ${col + 1} ${meta.name}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setIsPainting(true);
                      onPaint(idx, selectedColor);
                    }}
                    onPointerEnter={() => {
                      if (isPainting) onPaint(idx, selectedColor);
                    }}
                    className={`aspect-square w-full rounded-[3px] transition-transform hover:scale-105 ${
                      isErr ? 'sticker-error' : ''
                    }`}
                    style={{
                      backgroundColor: meta.hex,
                      border: isErr ? '2px solid var(--danger)' : '1px solid rgba(0,0,0,0.2)',
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
