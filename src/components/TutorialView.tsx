import React, { useMemo, useState } from 'react';
import { MoveCard } from '../types';
import { Cube3DCanvas } from './Cube3DCanvas';
import { createSolvedCube } from '../cube/cubeMath';

interface TutorialViewProps {
  catalog: MoveCard[];
  isDark: boolean;
}

const CATEGORIES: { id: 'all' | MoveCard['category']; label: string }[] = [
  { id: 'all', label: 'All Moves' },
  { id: 'outer', label: 'Outer Layers' },
  { id: 'wide', label: 'Wide Layers' },
  { id: 'inner', label: 'Inner Slices' },
  { id: 'rotation', label: 'Rotations' },
  { id: 'parity', label: 'Parity Algorithms' },
];

export const TutorialView: React.FC<TutorialViewProps> = ({ catalog, isDark }) => {
  const [filter, setFilter] = useState<'all' | MoveCard['category']>('all');
  const solvedCube = useMemo(() => createSolvedCube(), []);

  const visible = useMemo(
    () => (filter === 'all' ? catalog : catalog.filter((c) => c.category === filter)),
    [catalog, filter],
  );

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      {/* Intro header & notation legend */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">4×4 Notation & Parity Guide</h2>
          <p className="mt-1 max-w-2xl text-sm" style={{ color: 'var(--text-secondary)' }}>
            Learn every outer turn, wide move (<code className="font-mono text-xs">w</code>), inner
            slice (lowercase), whole-cube rotation, and 4×4 parity fix visually. Prime (
            <code className="font-mono text-xs">'</code>) always means{' '}
            <strong>counter-clockwise 90°</strong>; <code className="font-mono text-xs">2</code>{' '}
            means a <strong>180° half turn</strong>.
          </p>
        </div>
        <div
          className="inline-flex flex-wrap gap-1 rounded-xl p-1"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {CATEGORIES.map((cat) => {
            const active = filter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilter(cat.id)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  background: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  border: active ? '1px solid var(--border-hairline)' : '1px solid transparent',
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Strict card grid: Code + Explanation ON TOP, looping animation DIRECTLY BELOW */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((card) => {
          const isParity = card.category === 'parity';
          return (
            <article
              key={card.id}
              className={`flex flex-col justify-between overflow-hidden rounded-2xl transition-colors ${
                isParity ? 'sm:col-span-2 lg:col-span-3 lg:flex-row' : ''
              }`}
              style={{
                background: 'var(--bg-surface)',
                border: isParity
                  ? '1px solid var(--accent)'
                  : '1px solid var(--border-hairline)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              {/* 1. Move code & plain-English explanation */}
              <div className={`flex flex-col gap-2 p-4 ${isParity ? 'lg:flex-1 lg:p-6' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="rounded-lg px-2.5 py-1 font-mono text-sm font-semibold"
                      style={{
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      {card.code}
                    </span>
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      {card.name}
                    </span>
                  </div>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {card.category}
                  </span>
                </div>

                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {card.description}
                </p>

                {isParity && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {card.moves.map((m, idx) => (
                      <span
                        key={idx}
                        className="rounded-md px-2 py-1 font-mono text-xs font-medium"
                        style={{
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Looping 4x4 cube animation rendered directly below the code/text */}
              <div
                className={`flex items-center justify-center p-2 ${
                  isParity ? 'lg:w-[320px] lg:border-l' : 'border-t'
                }`}
                style={{
                  borderColor: 'var(--border-hairline)',
                  background: isDark ? '#0D0D12' : '#FFFFFF',
                }}
              >
                <Cube3DCanvas
                  cube={solvedCube}
                  size={isParity ? 250 : 215}
                  loopMoves={card.moves}
                  loopSpeed={isParity ? 1.1 : 1}
                  isDark={isDark}
                />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
