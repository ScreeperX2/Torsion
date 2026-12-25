import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Box,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  AppTab,
  AppTheme,
  Cube4x4State,
  CubeColor,
  Face,
  MoveCard,
  SolveResult,
  ValidationReport,
} from './types';
import { applyMoveSequence, cloneCube, createSolvedCube, stickerIndex } from './cube/cubeMath';
import { getMoveCatalog, scrambleCube, solveCube, validateCube } from './api';
import { ActiveTurn, Cube3DCanvas } from './components/Cube3DCanvas';
import { UnfoldedNet } from './components/UnfoldedNet';
import { CameraScanner } from './components/CameraScanner';
import { TutorialView } from './components/TutorialView';

const THEME_KEY = 'torsion-theme';

export function App() {
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [tab, setTab] = useState<AppTab>('solve');
  const [baseCube, setBaseCube] = useState<Cube4x4State>(() => createSolvedCube());
  const [validation, setValidation] = useState<ValidationReport | null>(null);
  const [solution, setSolution] = useState<SolveResult | null>(null);
  const [solving, setSolving] = useState(false);
  const [lastScramble, setLastScramble] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<MoveCard[]>([]);

  // Interactive playback state
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1.2);
  const [activeTurn, setActiveTurn] = useState<ActiveTurn | null>(null);
  const animRef = useRef<number | null>(null);

  const isDark = theme === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme, isDark]);

  // Load move catalog from Rust backend
  useEffect(() => {
    getMoveCatalog().then(setCatalog).catch(() => {});
  }, []);

  // Re-validate whenever the editable base cube changes
  useEffect(() => {
    let cancelled = false;
    validateCube(baseCube).then((report) => {
      if (!cancelled) setValidation(report);
    });
    return () => {
      cancelled = true;
    };
  }, [baseCube]);

  const allMoves = solution?.all_moves ?? [];

  // Displayed cube state at current playback step
  const displayCube = useMemo(() => {
    if (allMoves.length === 0 || stepIndex === 0) return baseCube;
    return applyMoveSequence(baseCube, allMoves.slice(0, stepIndex));
  }, [baseCube, allMoves, stepIndex]);

  const stopAnimation = useCallback(() => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setActiveTurn(null);
  }, []);

  const animateStepForward = useCallback(
    (fromStep: number, onDone?: () => void) => {
      if (fromStep >= allMoves.length) {
        setIsPlaying(false);
        return;
      }
      const move = allMoves[fromStep];
      const duration = Math.max(160, 560 / speed);
      const start = performance.now();

      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        setActiveTurn({ move, progress: p });
        if (p < 1) {
          animRef.current = requestAnimationFrame(tick);
        } else {
          animRef.current = null;
          setActiveTurn(null);
          setStepIndex(fromStep + 1);
          onDone?.();
        }
      };

      stopAnimation();
      animRef.current = requestAnimationFrame(tick);
    },
    [allMoves, speed, stopAnimation],
  );

  // Continuous playback loop when Play is active
  useEffect(() => {
    if (!isPlaying) return;
    if (stepIndex >= allMoves.length) {
      setIsPlaying(false);
      return;
    }
    animateStepForward(stepIndex);
    return () => {
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current);
        animRef.current = null;
      }
    };
  }, [isPlaying, stepIndex, allMoves.length, animateStepForward]);

  const handlePaint = (index: number, color: CubeColor) => {
    setIsPlaying(false);
    stopAnimation();
    setSolution(null);
    setStepIndex(0);
    setBaseCube((prev) => {
      const next = cloneCube(prev);
      next.stickers[index] = color;
      return next;
    });
  };

  const handleApplyFace = (face: Face, colors: CubeColor[]) => {
    setIsPlaying(false);
    stopAnimation();
    setSolution(null);
    setStepIndex(0);
    setBaseCube((prev) => {
      const next = cloneCube(prev);
      for (let i = 0; i < 16; i++) {
        const r = Math.floor(i / 4);
        const c = i % 4;
        next.stickers[stickerIndex(face, r, c)] = colors[i];
      }
      return next;
    });
  };

  const handleScramble = async () => {
    setIsPlaying(false);
    stopAnimation();
    setSolution(null);
    setStepIndex(0);
    const res = await scrambleCube(22);
    setBaseCube(res.state);
    setLastScramble(res.moves);
  };

  const handleReset = () => {
    setIsPlaying(false);
    stopAnimation();
    setSolution(null);
    setStepIndex(0);
    setLastScramble([]);
    setBaseCube(createSolvedCube());
  };

  const handleSolve = async () => {
    setIsPlaying(false);
    stopAnimation();
    setSolving(true);
    setStepIndex(0);
    try {
      const res = await solveCube(baseCube);
      setSolution(res);
    } finally {
      setSolving(false);
    }
  };

  const handleNext = () => {
    setIsPlaying(false);
    if (stepIndex < allMoves.length) animateStepForward(stepIndex);
  };

  const handlePrev = () => {
    setIsPlaying(false);
    stopAnimation();
    setStepIndex((s) => Math.max(0, s - 1));
  };

  const handleJumpTo = (idx: number) => {
    setIsPlaying(false);
    stopAnimation();
    setStepIndex(Math.max(0, Math.min(allMoves.length, idx)));
  };

  const currentMove = allMoves[stepIndex] ?? null;

  // Flat offset table for clickable move chips inside stage groups
  const stageOffsets = useMemo(() => {
    let acc = 0;
    return (solution?.stages ?? []).map((stage) => {
      const start = acc;
      acc += stage.moves.length;
      return { stage, start };
    });
  }, [solution]);

  return (
    <div
      className="flex min-h-screen flex-col"
      style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Clean top header with Torsion logo, navigation, and strictly TWO-theme toggle */}
      <header
        className="sticky top-0 z-30 flex h-14 items-center justify-between px-5 backdrop-blur-md"
        style={{
          background: isDark ? 'rgba(10, 10, 13, 0.85)' : 'rgba(255, 255, 255, 0.88)',
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.svg"
            alt="Torsion logo"
            className="h-7 w-7 rounded-lg"
            draggable={false}
          />
          <span className="text-[15px] font-semibold tracking-tight">Torsion</span>
          <span
            className="hidden rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium sm:inline"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-muted)',
            }}
          >
            4×4
          </span>
        </div>

        {/* Center tab navigation */}
        <nav
          className="flex items-center gap-1 rounded-xl p-1"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {(
            [
              { id: 'solve', label: 'Solve', icon: Box },
              { id: 'scan', label: 'Scan', icon: Camera },
              { id: 'tutorial', label: 'Tutorial', icon: BookOpen },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all"
                style={{
                  background: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  border: active ? '1px solid var(--border-hairline)' : '1px solid transparent',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Single Light / Dark toggle pill (STRICTLY two themes only) */}
        <div
          className="flex items-center gap-0.5 rounded-full p-0.5"
          role="group"
          aria-label="Theme switcher"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all"
            style={{
              background: !isDark ? 'var(--bg-elevated)' : 'transparent',
              color: !isDark ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: !isDark ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <Sun className="h-3 w-3" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all"
            style={{
              background: isDark ? 'var(--bg-elevated)' : 'transparent',
              color: isDark ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: isDark ? '0 1px 2px rgba(0,0,0,0.35)' : 'none',
            }}
          >
            <Moon className="h-3 w-3" />
            Dark
          </button>
        </div>
      </header>

      {/* Main workspace */}
      <main className="flex-1 p-5 sm:p-6">
        {tab === 'solve' && (
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-[1.08fr_0.92fr]">
            {/* Left column: 3D isometric cube stage + interactive playback */}
            <section
              className="flex flex-col items-center justify-between gap-4 rounded-2xl p-5"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div className="flex w-full items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Interactive 3D Stage
                  </span>
                  {currentMove && (
                    <span
                      className="rounded-md px-2 py-0.5 font-mono text-xs font-semibold"
                      style={{
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      Next: {currentMove}
                    </span>
                  )}
                </div>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Drag to orbit
                </span>
              </div>

              <div className="flex flex-1 items-center justify-center py-2">
                <Cube3DCanvas
                  cube={displayCube}
                  activeTurn={activeTurn}
                  highlightMove={activeTurn?.move ?? currentMove}
                  size={440}
                  isDark={isDark}
                />
              </div>

              {/* Playback controls */}
              <div
                className="flex w-full flex-col gap-3 rounded-xl p-3"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {/* Progress bar */}
                <div className="flex items-center gap-3">
                  <div
                    className="h-1.5 flex-1 overflow-hidden rounded-full"
                    style={{ background: 'var(--bg-surface)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{
                        width: `${allMoves.length ? (stepIndex / allMoves.length) * 100 : 0}%`,
                        background: 'var(--accent)',
                      }}
                    />
                  </div>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {stepIndex}/{allMoves.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleJumpTo(0)}
                      disabled={allMoves.length === 0}
                      className="rounded-lg p-2 transition-colors disabled:opacity-35"
                      title="Jump to start"
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handlePrev}
                      disabled={stepIndex === 0}
                      className="rounded-lg p-2 transition-colors disabled:opacity-35"
                      title="Previous step"
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      disabled={allMoves.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-35"
                      style={{ background: 'var(--accent)' }}
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" /> Play
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      disabled={stepIndex >= allMoves.length}
                      className="rounded-lg p-2 transition-colors disabled:opacity-35"
                      title="Next step"
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Speed slider */}
                  <div className="flex items-center gap-2">
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Speed
                    </span>
                    <input
                      type="range"
                      min={0.5}
                      max={3}
                      step={0.1}
                      value={speed}
                      onChange={(e) => setSpeed(Number(e.target.value))}
                      className="w-24 accent-[#7A86F5]"
                    />
                    <span className="w-8 font-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {speed.toFixed(1)}×
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Right column: Manual Net, Validation, Actions & Stage-grouped Solution */}
            <section className="flex flex-col gap-4">
              {/* Action bar */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSolve}
                  disabled={solving || (validation !== null && !validation.valid)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                  style={{ background: 'var(--accent)' }}
                >
                  {solving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Solving…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Solve Cube
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleScramble}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <Shuffle className="h-3.5 w-3.5" /> Scramble
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              </div>

              {/* Strict validation feedback */}
              {validation && (
                <div
                  className="flex flex-col gap-1 rounded-xl px-3.5 py-2.5 text-xs"
                  style={{
                    background: validation.valid ? 'var(--success-soft)' : 'var(--danger-soft)',
                    border: `1px solid ${validation.valid ? 'var(--success)' : 'var(--danger)'}`,
                    color: validation.valid ? 'var(--success)' : 'var(--danger)',
                  }}
                >
                  <div className="flex items-center gap-2 font-medium">
                    {validation.valid ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        Valid 4×4 state (96 stickers · 16 per color · parity checked)
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {validation.errors.length} validation issue(s) found
                      </>
                    )}
                  </div>
                  {!validation.valid && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11px] opacity-90">
                      {validation.errors.slice(0, 4).map((e, i) => (
                        <li key={i}>{e.message}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Manual 2D Unfolded Net */}
              <UnfoldedNet cube={baseCube} onPaint={handlePaint} validation={validation} />

              {lastScramble.length > 0 && (
                <div
                  className="rounded-xl px-3 py-2 text-[11px]"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span className="font-semibold">Scramble: </span>
                  <span className="font-mono">{lastScramble.join(' ')}</span>
                </div>
              )}

              {/* Grouped Solver Output */}
              {solution && (
                <div
                  className="flex max-h-72 flex-col gap-3 overflow-y-auto rounded-2xl p-4"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {solution.already_solved
                        ? 'Already Solved'
                        : solution.solved
                          ? `Solved in ${solution.total_moves} moves`
                          : 'Reduction Stage Output'}
                    </span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {solution.elapsed_ms} ms
                    </span>
                  </div>

                  {solution.error && (
                    <p
                      className="rounded-lg px-3 py-2 text-[11px]"
                      style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
                    >
                      {solution.error}
                    </p>
                  )}

                  {stageOffsets.map(({ stage, start }) => (
                    <div key={stage.id} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {stage.name}
                        </span>
                        <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {stage.moves.length} moves
                        </span>
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {stage.description}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {stage.moves.map((m, i) => {
                          const absIdx = start + i;
                          const isCurrent = absIdx === stepIndex;
                          const isDone = absIdx < stepIndex;
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleJumpTo(absIdx)}
                              className="rounded-md px-2 py-0.5 font-mono text-xs font-medium transition-colors"
                              style={{
                                background: isCurrent
                                  ? 'var(--accent)'
                                  : isDone
                                    ? 'var(--accent-soft)'
                                    : 'var(--bg-elevated)',
                                color: isCurrent
                                  ? '#FFFFFF'
                                  : isDone
                                    ? 'var(--accent)'
                                    : 'var(--text-primary)',
                                border: '1px solid var(--border-hairline)',
                              }}
                            >
                              {m}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'scan' && (
          <CameraScanner
            cube={baseCube}
            onApplyFace={handleApplyFace}
            onFinishToSolve={() => setTab('solve')}
          />
        )}

        {tab === 'tutorial' && <TutorialView catalog={catalog} isDark={isDark} />}
      </main>
    </div>
  );
}

export default App;
