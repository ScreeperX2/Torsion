import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Pipette,
  RefreshCw,
  RotateCcw,
  VideoOff,
} from 'lucide-react';
import {
  COLOR_META,
  COLOR_ORDER,
  Cube4x4State,
  CubeColor,
  FACE_LABEL,
  FACE_ORDER,
  Face,
} from '../types';
import { stickerIndex } from '../cube/cubeMath';

interface CameraScannerProps {
  cube: Cube4x4State;
  onApplyFace: (face: Face, colors: CubeColor[]) => void;
  onFinishToSolve: () => void;
}

type Lab = [number, number, number];
type CalibMap = Partial<Record<CubeColor, Lab>>;

const CALIB_STORAGE_KEY = 'torsion-scanner-calib-v1';

/** Convert sRGB (0..255) to CIE Lab (D65). */
function rgbToLab(r: number, g: number, b: number): Lab {
  const lin = (v: number) => {
    const s = Math.max(0, Math.min(255, v)) / 255;
    return s > 0.04045 ? Math.pow((s + 0.055) / 1.055, 2.4) : s / 12.92;
  };
  const rl = lin(r);
  const gl = lin(g);
  const bl = lin(b);

  let x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
  let y = (rl * 0.2126 + gl * 0.7152 + bl * 0.0722) / 1.0;
  let z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x);
  y = f(y);
  z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Convert sRGB (0..255) to HSV (h in 0..360, s/v in 0..1). */
function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rf) h = ((gf - bf) / d + (gf < bf ? 6 : 0)) * 60;
    else if (max === gf) h = ((bf - rf) / d + 2) * 60;
    else h = ((rf - gf) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

/**
 * Sample a robust glare- and border-resistant RGB color from a cell region.
 * Strips top 15% brightest (specular glare) and bottom 15% darkest (shadow/plastic border)
 * pixels by luminance, then returns the median per channel.
 */
function sampleRobustRgb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): [number, number, number] {
  const data = ctx.getImageData(
    Math.max(0, Math.floor(x)),
    Math.max(0, Math.floor(y)),
    Math.max(4, Math.floor(w)),
    Math.max(4, Math.floor(h)),
  ).data;

  const pixels: { r: number; g: number; b: number; lum: number }[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    pixels.push({ r, g, b, lum });
  }
  if (pixels.length === 0) return [128, 128, 128];

  pixels.sort((a, b) => a.lum - b.lum);
  const lo = Math.floor(pixels.length * 0.15);
  const hi = Math.max(lo + 1, Math.ceil(pixels.length * 0.85));
  const mid = pixels.slice(lo, hi);

  const rs = mid.map((p) => p.r).sort((a, b) => a - b);
  const gs = mid.map((p) => p.g).sort((a, b) => a - b);
  const bs = mid.map((p) => p.b).sort((a, b) => a - b);
  const m = Math.floor(mid.length / 2);
  return [rs[m], gs[m], bs[m]];
}

/**
 * Default Lab references tuned for modern stickerless & stickered speedcubes
 * (used when the user hasn't calibrated a specific color yet).
 */
const DEFAULT_LAB: Record<CubeColor, Lab> = {
  W: rgbToLab(235, 236, 232),
  Y: rgbToLab(238, 212, 34),
  G: rgbToLab(28, 168, 78),
  B: rgbToLab(32, 96, 215),
  R: rgbToLab(205, 36, 42),
  O: rgbToLab(242, 118, 28),
};

/**
 * Weighted Lab distance emphasizing chroma/hue (`a*`, `b*`) over lightness (`L*`),
 * so shadows and uneven room lighting don't flip colors.
 */
function weightedLabDist(a: Lab, b: Lab): number {
  const dL = (a[0] - b[0]) * 0.42;
  const da = (a[1] - b[1]) * 1.15;
  const db = (a[2] - b[2]) * 1.15;
  return dL * dL + da * da + db * db;
}

/**
 * Hybrid HSV + Calibrated CIE Lab classifier:
 * 1. If the user calibrated colors for their exact cube & lighting, match against
 *    those real-world Lab samples (hue/chroma-weighted).
 * 2. Otherwise use a lighting-resilient HSV + Lab classifier designed specifically
 *    to separate White vs Yellow and Red vs Orange under indoor warm/cool bulbs.
 */
function classifySticker(r: number, g: number, b: number, calib: CalibMap): CubeColor {
  const lab = rgbToLab(r, g, b);
  const hasFullCalib = COLOR_ORDER.every((c) => Boolean(calib[c]));

  if (hasFullCalib) {
    let best: CubeColor = 'W';
    let bestDist = Infinity;
    for (const c of COLOR_ORDER) {
      const ref = calib[c]!;
      const d = weightedLabDist(lab, ref);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  const [h, s, v] = rgbToHsv(r, g, b);
  const chroma = Math.hypot(lab[1], lab[2]);

  // White check FIRST: low saturation / low chroma at decent brightness.
  // Prevents warm indoor light from turning white into yellow or cool light into blue.
  if ((s < 0.27 && v > 0.36) || (chroma < 18 && lab[0] > 48)) {
    return 'W';
  }

  // If user calibrated *some* colors, let those override when very close.
  let bestCalib: CubeColor | null = null;
  let bestCalibDist = 320;
  for (const c of COLOR_ORDER) {
    const ref = calib[c];
    if (!ref) continue;
    const d = weightedLabDist(lab, ref);
    if (d < bestCalibDist) {
      bestCalibDist = d;
      bestCalib = c;
    }
  }
  if (bestCalib) return bestCalib;

  // Hue-based classification tuned for physical speedcubes (very shadow-tolerant).
  if (h >= 342 || h < 14) return 'R';
  if (h >= 14 && h < 42) {
    // Disambiguate deep orange vs warm red using green-to-red ratio
    return g > r * 0.34 ? 'O' : 'R';
  }
  if (h >= 42 && h < 80) {
    // Disambiguate bright yellow vs light orange
    return g > r * 0.72 ? 'Y' : 'O';
  }
  if (h >= 80 && h < 172) return 'G';
  if (h >= 172 && h < 270) return 'B';

  // Fallback to weighted Lab distance for magenta/ambiguous edge shades
  let best: CubeColor = 'R';
  let bestDist = Infinity;
  for (const c of COLOR_ORDER) {
    const d = weightedLabDist(lab, DEFAULT_LAB[c]);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

export const CameraScanner: React.FC<CameraScannerProps> = ({
  cube,
  onApplyFace,
  onFinishToSolve,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeFace, setActiveFace] = useState<Face>('F');
  const [capturedFaces, setCapturedFaces] = useState<Set<Face>>(new Set());
  const [draftColors, setDraftColors] = useState<CubeColor[] | null>(null);
  const [liveColors, setLiveColors] = useState<CubeColor[] | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [streamReady, setStreamReady] = useState(false);

  // Per-cube lighting calibration stored locally
  const [calib, setCalib] = useState<CalibMap>(() => {
    try {
      const raw = localStorage.getItem(CALIB_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CalibMap) : {};
    } catch {
      return {};
    }
  });
  const [calibStatus, setCalibStatus] = useState<string | null>(null);

  const calibratedCount = COLOR_ORDER.filter((c) => Boolean(calib[c])).length;

  useEffect(() => {
    try {
      localStorage.setItem(CALIB_STORAGE_KEY, JSON.stringify(calib));
    } catch {
      // ignore storage errors
    }
  }, [calib]);

  useEffect(() => {
    let activeStream: MediaStream | null = null;
    let cancelled = false;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setCameraError('Webcam API not available in this environment.');
          return;
        }
        activeStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          activeStream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = activeStream;
          await videoRef.current.play();
          setStreamReady(true);
          setCameraError(null);
        }
      } catch {
        setCameraError(
          'No webcam detected or camera permission denied. You can still load a face preview below or paint stickers manually in the Solve tab.',
        );
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      activeStream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  /** Sample all 16 cells from the video frame using glare/border-stripped median RGB. */
  const readGridFromVideo = useCallback((): { colors: CubeColor[]; centerLab: Lab } | null => {
    const video = videoRef.current;
    const canvas = sampleCanvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return null;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, vw, vh);

    // Match the centered CSS square overlay (`w-[52%]` of container width/height)
    const gridSize = Math.min(vw, vh) * 0.54;
    const startX = (vw - gridSize) / 2;
    const startY = (vh - gridSize) / 2;
    const cell = gridSize / 4;

    const colors: CubeColor[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        // Sample central 34% of each tile so black gaps never pollute the color
        const sx = startX + c * cell + cell * 0.33;
        const sy = startY + r * cell + cell * 0.33;
        const sw = cell * 0.34;
        const [mr, mg, mb] = sampleRobustRgb(ctx, sx, sy, sw, sw);
        colors.push(classifySticker(mr, mg, mb, calib));
      }
    }

    // Center 2x2 patch sample for one-tap cube calibration
    const [cr, cg, cb] = sampleRobustRgb(
      ctx,
      startX + cell * 1.35,
      startY + cell * 1.35,
      cell * 1.3,
      cell * 1.3,
    );
    return { colors, centerLab: rgbToLab(cr, cg, cb) };
  }, [calib]);

  // Live preview overlay updated ~4 times per second so users see colors BEFORE capturing
  useEffect(() => {
    if (!streamReady) return;
    const timer = window.setInterval(() => {
      const res = readGridFromVideo();
      if (res) setLiveColors(res.colors);
    }, 260);
    return () => window.clearInterval(timer);
  }, [streamReady, readGridFromVideo]);

  const captureFromVideo = () => {
    const res = readGridFromVideo();
    if (res) setDraftColors(res.colors);
  };

  const calibrateColor = (target: CubeColor) => {
    const res = readGridFromVideo();
    if (!res) {
      setCalibStatus('Start the camera first to sample a color.');
      return;
    }
    setCalib((prev) => ({ ...prev, [target]: res.centerLab }));
    setCalibStatus(`Saved ${COLOR_META[target].name} sample for your lighting.`);
    window.setTimeout(() => setCalibStatus(null), 2600);
  };

  const resetCalibration = () => {
    setCalib({});
    setCalibStatus('Reset to default speedcube colors.');
    window.setTimeout(() => setCalibStatus(null), 2200);
  };

  const simulateFaceFromCube = () => {
    const arr: CubeColor[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        arr.push(cube.stickers[stickerIndex(activeFace, r, c)]);
      }
    }
    setDraftColors(arr);
  };

  const cycleDraftTile = (idx: number) => {
    if (!draftColors) return;
    const cur = draftColors[idx];
    const next = COLOR_ORDER[(COLOR_ORDER.indexOf(cur) + 1) % COLOR_ORDER.length];
    const copy = draftColors.slice();
    copy[idx] = next;
    setDraftColors(copy);
  };

  const saveDraftFace = () => {
    if (!draftColors) return;
    onApplyFace(activeFace, draftColors);
    const updated = new Set(capturedFaces);
    updated.add(activeFace);
    setCapturedFaces(updated);
    setDraftColors(null);

    const nextIdx = (FACE_ORDER.indexOf(activeFace) + 1) % FACE_ORDER.length;
    const uncaptured = FACE_ORDER.find((f) => !updated.has(f));
    if (uncaptured) setActiveFace(uncaptured);
    else setActiveFace(FACE_ORDER[nextIdx]);
  };

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
      {/* Camera viewport with 4x4 alignment grid & live detected-color dots */}
      <div
        className="relative flex flex-col overflow-hidden rounded-2xl"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0A0A0D]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${streamReady ? 'opacity-100' : 'opacity-0'}`}
          />
          <canvas ref={sampleCanvasRef} className="hidden" />

          {/* 4x4 alignment grid overlay with live color preview dots */}
          {streamReady && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className="grid aspect-square h-[54%] grid-cols-4 gap-1.5 rounded-xl p-1.5"
                style={{
                  border: '2px solid rgba(122, 134, 245, 0.92)',
                  boxShadow: '0 0 0 9999px rgba(10, 10, 13, 0.44)',
                }}
              >
                {Array.from({ length: 16 }).map((_, i) => {
                  const col = liveColors?.[i];
                  const meta = col ? COLOR_META[col] : null;
                  return (
                    <div
                      key={i}
                      className="flex items-center justify-center rounded-md border border-white/55 bg-white/5"
                    >
                      {meta && (
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/50 shadow-sm transition-colors duration-150"
                          style={{ backgroundColor: meta.hex }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Fallback when webcam isn't available */}
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl"
                style={{ background: 'rgba(122,134,245,0.14)', color: '#7A86F5' }}
              >
                <VideoOff className="h-6 w-6" />
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-slate-300">{cameraError}</p>
              <button
                type="button"
                onClick={simulateFaceFromCube}
                className="mt-1 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors"
                style={{ background: '#7A86F5' }}
              >
                Preview Current Face Grid
              </button>
            </div>
          )}

          {/* Active face pill overlay */}
          <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-[#7A86F5]" />
            Scanning: <span className="font-mono">{FACE_LABEL[activeFace]}</span>
          </div>

          {calibratedCount > 0 && (
            <div className="absolute top-3 right-3 rounded-full bg-emerald-600/85 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md">
              Calibrated {calibratedCount}/6
            </div>
          )}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Live dots show detected colors. Tilt slightly to avoid lamp glare, then capture.
          </span>
          <button
            type="button"
            onClick={streamReady ? captureFromVideo : simulateFaceFromCube}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            <Camera className="h-3.5 w-3.5" />
            Capture {activeFace} Face
          </button>
        </div>
      </div>

      {/* Right panel: Calibration, 6-face progress & manual correction */}
      <div className="flex flex-col gap-4">
        {/* One-tap lighting calibration for the user's exact cube */}
        <div
          className="rounded-2xl p-4"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Pipette className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              <h3 className="text-sm font-semibold">Calibrate Lighting</h3>
            </div>
            {calibratedCount > 0 && (
              <button
                type="button"
                onClick={resetCalibration}
                className="inline-flex items-center gap-1 text-[10px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>
          <p className="mb-2.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Hold a color in the center 2×2 of the grid and tap its swatch to lock in your exact
            cube &amp; room light.
          </p>
          <div className="grid grid-cols-6 gap-1.5">
            {COLOR_ORDER.map((c) => {
              const meta = COLOR_META[c];
              const isSet = Boolean(calib[c]);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => calibrateColor(c)}
                  disabled={!streamReady}
                  title={`Sample center as ${meta.name}`}
                  className="relative flex aspect-square items-center justify-center rounded-lg transition-transform hover:scale-105 disabled:opacity-40"
                  style={{
                    backgroundColor: meta.hex,
                    border: `2px solid ${isSet ? '#10B981' : meta.border}`,
                  }}
                >
                  {isSet && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white shadow">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {calibStatus && (
            <p className="mt-2 text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
              {calibStatus}
            </p>
          )}
        </div>

        {/* Captured face progress */}
        <div
          className="rounded-2xl p-4"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Captured Faces</h3>
            <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
              {capturedFaces.size} / 6
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {FACE_ORDER.map((face) => {
              const done = capturedFaces.has(face);
              const isAct = activeFace === face;
              return (
                <button
                  key={face}
                  type="button"
                  onClick={() => {
                    setActiveFace(face);
                    setDraftColors(null);
                  }}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors"
                  style={{
                    background: isAct ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    border: isAct
                      ? '1px solid var(--accent)'
                      : '1px solid var(--border-hairline)',
                    color: isAct ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <span className="font-mono font-semibold">{face}</span>
                  {done && <Check className="h-3.5 w-3.5 text-emerald-500" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Verify & manually correct tiles */}
        <div
          className="flex flex-1 flex-col gap-3 rounded-2xl p-4"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Verify {activeFace} Tiles</h3>
            {draftColors && (
              <button
                type="button"
                onClick={() => setDraftColors(null)}
                className="inline-flex items-center gap-1 text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                <RefreshCw className="h-3 w-3" /> Discard
              </button>
            )}
          </div>

          {draftColors ? (
            <>
              <div
                className="mx-auto grid w-full max-w-[230px] grid-cols-4 gap-1.5 rounded-xl p-2"
                style={{ background: 'var(--cube-body)' }}
              >
                {draftColors.map((col, idx) => {
                  const meta = COLOR_META[col];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => cycleDraftTile(idx)}
                      title={`Click to correct (${meta.name})`}
                      className="aspect-square w-full rounded-md transition-transform hover:scale-105"
                      style={{
                        backgroundColor: meta.hex,
                        border: `1.5px solid ${meta.border}`,
                      }}
                    />
                  );
                })}
              </div>
              <p className="text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Click any misdetected tile to cycle its color.
              </p>
              <button
                type="button"
                onClick={saveDraftFace}
                className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: 'var(--accent)' }}
              >
                <Check className="h-3.5 w-3.5" />
                Save {activeFace} Face
              </button>
            </>
          ) : (
            <div
              className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center text-xs"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
            >
              Capture the current face to inspect and correct detected sticker colors before saving.
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onFinishToSolve}
          className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          Open in Solver
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
