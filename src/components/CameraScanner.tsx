import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, RefreshCw, ArrowRight, VideoOff } from 'lucide-react';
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

/** Convert sRGB (0..255) to CIE Lab for lighting-resilient sticker color matching. */
function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lin = (v: number) => {
    const s = v / 255;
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

const REFERENCE_LAB: Record<CubeColor, [number, number, number]> = {
  W: rgbToLab(245, 245, 245),
  Y: rgbToLab(245, 210, 35),
  G: rgbToLab(32, 185, 86),
  B: rgbToLab(42, 118, 240),
  R: rgbToLab(225, 52, 52),
  O: rgbToLab(245, 122, 32),
};

function classifyColor(r: number, g: number, b: number, wb: [number, number, number]): CubeColor {
  const nr = Math.min(255, Math.max(0, r * wb[0]));
  const ng = Math.min(255, Math.max(0, g * wb[1]));
  const nb = Math.min(255, Math.max(0, b * wb[2]));
  const lab = rgbToLab(nr, ng, nb);

  let best: CubeColor = 'W';
  let bestDist = Infinity;
  for (const c of COLOR_ORDER) {
    const ref = REFERENCE_LAB[c];
    const d = (lab[0] - ref[0]) ** 2 + (lab[1] - ref[1]) ** 2 + (lab[2] - ref[2]) ** 2;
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
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [streamReady, setStreamReady] = useState(false);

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
          video: { facingMode: 'environment', width: { ideal: 960 }, height: { ideal: 720 } },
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

  const captureFromVideo = () => {
    const video = videoRef.current;
    const canvas = sampleCanvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    canvas.width = vw;
    canvas.height = vh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, vw, vh);

    const gridSize = Math.min(vw, vh) * 0.62;
    const startX = (vw - gridSize) / 2;
    const startY = (vh - gridSize) / 2;
    const cell = gridSize / 4;

    const samples: [number, number, number][] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = Math.floor(startX + c * cell + cell * 0.3);
        const cy = Math.floor(startY + r * cell + cell * 0.3);
        const sw = Math.max(4, Math.floor(cell * 0.4));
        const data = ctx.getImageData(cx, cy, sw, sw).data;
        let rs = 0;
        let gs = 0;
        let bs = 0;
        const n = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          rs += data[i];
          gs += data[i + 1];
          bs += data[i + 2];
        }
        samples.push([rs / n, gs / n, bs / n]);
      }
    }

    // Simple gray-world white-balance normalization
    let avgR = 0;
    let avgG = 0;
    let avgB = 0;
    for (const [r, g, b] of samples) {
      avgR += r;
      avgG += g;
      avgB += b;
    }
    avgR /= samples.length;
    avgG /= samples.length;
    avgB /= samples.length;
    const mean = (avgR + avgG + avgB) / 3 || 1;
    const wb: [number, number, number] = [
      Math.max(0.75, Math.min(1.3, mean / (avgR || 1))),
      Math.max(0.75, Math.min(1.3, mean / (avgG || 1))),
      Math.max(0.75, Math.min(1.3, mean / (avgB || 1))),
    ];

    setDraftColors(samples.map(([r, g, b]) => classifyColor(r, g, b, wb)));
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
      {/* Camera viewport with 4x4 alignment grid overlay */}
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

          {/* 4x4 alignment grid overlay */}
          {streamReady && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className="grid aspect-square w-[52%] grid-cols-4 gap-1.5 rounded-xl p-1.5"
                style={{
                  border: '2px solid rgba(122, 134, 245, 0.9)',
                  boxShadow: '0 0 0 9999px rgba(10, 10, 13, 0.42)',
                }}
              >
                {Array.from({ length: 16 }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-md border border-white/55 bg-white/5"
                  />
                ))}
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
          <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/65 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-[#7A86F5]" />
            Scanning: <span className="font-mono">{FACE_LABEL[activeFace]}</span>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Align the 4×4 face inside the grid. White-balance & CIE Lab matching applied automatically.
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

      {/* Right panel: 6-face progress + manual tile correction */}
      <div className="flex flex-col gap-4">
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
