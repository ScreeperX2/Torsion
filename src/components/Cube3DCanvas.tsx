import React, { useEffect, useRef } from 'react';
import {
  ALL_STICKERS_3D,
  ParsedMove,
  Vec3,
  applyMoveInPlace,
  cloneCube,
  createSolvedCube,
  parseMove,
} from '../cube/cubeMath';
import { COLOR_META, Cube4x4State } from '../types';

export interface ActiveTurn {
  move: string;
  progress: number; // 0..1 eased inside renderer
}

interface Cube3DCanvasProps {
  cube: Cube4x4State;
  activeTurn?: ActiveTurn | null;
  highlightMove?: string | null;
  size?: number;
  interactive?: boolean;
  /** Optional looping sequence for Tutorial cards */
  loopMoves?: string[];
  loopSpeed?: number;
  isDark?: boolean;
  className?: string;
}

function rotateVec(v: Vec3, axis: 'x' | 'y' | 'z', angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === 'x') {
    return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
  }
  if (axis === 'y') {
    return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
  }
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

function buildStickerQuad(pos: Vec3, norm: Vec3, halfSize: number): Vec3[] {
  const cx = pos.x + norm.x * 1.04;
  const cy = pos.y + norm.y * 1.04;
  const cz = pos.z + norm.z * 1.04;

  let u: Vec3;
  let v: Vec3;
  if (Math.abs(norm.x) > 0.5) {
    u = { x: 0, y: 1, z: 0 };
    v = { x: 0, y: 0, z: 1 };
  } else if (Math.abs(norm.y) > 0.5) {
    u = { x: 1, y: 0, z: 0 };
    v = { x: 0, y: 0, z: 1 };
  } else {
    u = { x: 1, y: 0, z: 0 };
    v = { x: 0, y: 1, z: 0 };
  }

  return [
    { x: cx - u.x * halfSize - v.x * halfSize, y: cy - u.y * halfSize - v.y * halfSize, z: cz - u.z * halfSize - v.z * halfSize },
    { x: cx + u.x * halfSize - v.x * halfSize, y: cy + u.y * halfSize - v.y * halfSize, z: cz + u.z * halfSize - v.z * halfSize },
    { x: cx + u.x * halfSize + v.x * halfSize, y: cy + u.y * halfSize + v.y * halfSize, z: cz + u.z * halfSize + v.z * halfSize },
    { x: cx - u.x * halfSize + v.x * halfSize, y: cy - u.y * halfSize + v.y * halfSize, z: cz - u.z * halfSize + v.z * halfSize },
  ];
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function adjustBrightness(hex: string, factor: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

export const Cube3DCanvas: React.FC<Cube3DCanvasProps> = ({
  cube,
  activeTurn = null,
  highlightMove = null,
  size = 380,
  interactive = true,
  loopMoves,
  loopSpeed = 1,
  isDark = true,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbitRef = useRef<{ yaw: number; pitch: number; dragging: boolean; lx: number; ly: number }>({
    yaw: -0.62,
    pitch: 0.5,
    dragging: false,
    lx: 0,
    ly: 0,
  });

  // Render function used by both reactive updates and loop animations
  const drawFrame = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: Cube4x4State,
    turn: { parsed: ParsedMove; progress: number } | null,
    hl: ParsedMove | null,
    yaw: number,
    pitch: number,
  ) => {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Subtle ground shadow beneath cube
    const shadowGrad = ctx.createRadialGradient(w / 2, h * 0.87, 8, w / 2, h * 0.87, w * 0.34);
    shadowGrad.addColorStop(0, isDark ? 'rgba(0,0,0,0.55)' : 'rgba(15,17,21,0.12)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.87, w * 0.34, h * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    const fov = Math.min(w, h) * 3.1;
    const camDist = 17.5;
    const cx = w / 2;
    const cy = h * 0.485;

    const project = (v: Vec3) => {
      const r1 = rotateVec(v, 'y', yaw);
      const r2 = rotateVec(r1, 'x', pitch);
      const scale = fov / (camDist - r2.z);
      return { x: cx + r2.x * scale, y: cy - r2.y * scale, z: r2.z };
    };

    const lightDir: Vec3 = { x: 0.45, y: 0.78, z: 0.42 };
    const lightLen = Math.hypot(lightDir.x, lightDir.y, lightDir.z);
    const lx = lightDir.x / lightLen;
    const ly = lightDir.y / lightLen;
    const lz = lightDir.z / lightLen;

    type DrawQuad = {
      pts: { x: number; y: number; z: number }[];
      zAvg: number;
      fill: string;
      stroke: string;
      lineWidth: number;
      isHighlight: boolean;
    };

    const quads: DrawQuad[] = [];
    const bodyBase = isDark ? '#14141A' : '#1E2028';
    const angle = turn ? turn.parsed.angleRad * easeInOutCubic(turn.progress) : 0;

    for (const s of ALL_STICKERS_3D) {
      const moving = turn ? turn.parsed.affected(s.pos) : false;
      const highlighted = hl ? hl.affected(s.pos) : false;

      // Dark cubie tile base
      const baseCorners = buildStickerQuad(
        { x: s.pos.x - s.norm.x * 0.05, y: s.pos.y - s.norm.y * 0.05, z: s.pos.z - s.norm.z * 0.05 },
        s.norm,
        0.99,
      );
      const stickerCorners = buildStickerQuad(s.pos, s.norm, 0.84);

      const xform = (v: Vec3) => (moving && turn ? rotateVec(v, turn.parsed.axis, angle) : v);

      const worldNorm = xform(s.norm);
      const camNorm = rotateVec(rotateVec(worldNorm, 'y', yaw), 'x', pitch);
      if (camNorm.z < -0.18) continue; // Back-face culling

      const bPts = baseCorners.map((p) => project(xform(p)));
      const bZ = (bPts[0].z + bPts[1].z + bPts[2].z + bPts[3].z) / 4;
      quads.push({
        pts: bPts,
        zAvg: bZ - 0.06,
        fill: bodyBase,
        stroke: isDark ? '#0B0B0F' : '#111318',
        lineWidth: 0.75,
        isHighlight: false,
      });

      const dot = Math.max(0, Math.min(1, worldNorm.x * lx + worldNorm.y * ly + worldNorm.z * lz));
      const shade = 0.78 + dot * 0.28;
      const colorHex = COLOR_META[state.stickers[s.index]].hex;

      const sPts = stickerCorners.map((p) => project(xform(p)));
      const sZ = (sPts[0].z + sPts[1].z + sPts[2].z + sPts[3].z) / 4;
      quads.push({
        pts: sPts,
        zAvg: sZ,
        fill: adjustBrightness(colorHex, shade),
        stroke: highlighted ? '#7A86F5' : 'rgba(0,0,0,0.22)',
        lineWidth: highlighted ? 1.8 : 0.6,
        isHighlight: highlighted,
      });
    }

    quads.sort((a, b) => a.zAvg - b.zAvg);

    for (const q of quads) {
      ctx.beginPath();
      ctx.moveTo(q.pts[0].x, q.pts[0].y);
      ctx.lineTo(q.pts[1].x, q.pts[1].y);
      ctx.lineTo(q.pts[2].x, q.pts[2].y);
      ctx.lineTo(q.pts[3].x, q.pts[3].y);
      ctx.closePath();
      ctx.fillStyle = q.fill;
      ctx.fill();
      ctx.strokeStyle = q.stroke;
      ctx.lineWidth = q.lineWidth;
      ctx.lineJoin = 'round';
      ctx.stroke();

      if (q.isHighlight) {
        ctx.fillStyle = 'rgba(122, 134, 245, 0.14)';
        ctx.fill();
      }
    }
  };

  // Looping animation mode (used in Tutorial notation cards)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    if (loopMoves && loopMoves.length > 0) {
      let raf = 0;
      const start = performance.now();
      const moveDur = (loopMoves.length > 3 ? 420 : 880) / Math.max(0.25, loopSpeed);
      const pauseDur = (loopMoves.length > 3 ? 900 : 720) / Math.max(0.25, loopSpeed);
      const cycleDur = loopMoves.length * moveDur + pauseDur;

      // Adjust camera angle slightly so Back/Bottom/Left moves are clearly visible
      const first = loopMoves[0];
      let baseYaw = -0.62;
      let basePitch = 0.5;
      if (first.startsWith('B') || first.startsWith('b')) baseYaw = 2.45;
      else if (first.startsWith('L') || first.startsWith('l')) baseYaw = 0.65;
      else if (first.startsWith('D') || first.startsWith('d')) basePitch = -0.45;

      const tick = (now: number) => {
        const elapsed = (now - start) % cycleDur;
        let simCube = createSolvedCube();
        let active: { parsed: ParsedMove; progress: number } | null = null;
        let hl: ParsedMove | null = null;

        if (elapsed < loopMoves.length * moveDur) {
          const idx = Math.floor(elapsed / moveDur);
          const local = (elapsed % moveDur) / moveDur;
          for (let i = 0; i < idx; i++) applyMoveInPlace(simCube, loopMoves[i]);
          const parsed = parseMove(loopMoves[idx]);
          if (parsed) {
            active = { parsed, progress: Math.min(1, local / 0.85) };
            hl = parsed;
          }
        } else {
          for (const m of loopMoves) applyMoveInPlace(simCube, m);
        }

        drawFrame(
          ctx,
          size,
          size,
          simCube,
          active,
          hl,
          orbitRef.current.dragging ? orbitRef.current.yaw : baseYaw,
          orbitRef.current.dragging ? orbitRef.current.pitch : basePitch,
        );
        raf = requestAnimationFrame(tick);
      };

      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }

    // Static / externally animated mode
    const parsedTurn = activeTurn ? parseMove(activeTurn.move) : null;
    const parsedHl = highlightMove ? parseMove(highlightMove) : parsedTurn;
    drawFrame(
      ctx,
      size,
      size,
      cloneCube(cube),
      parsedTurn && activeTurn ? { parsed: parsedTurn, progress: activeTurn.progress } : null,
      parsedHl,
      orbitRef.current.yaw,
      orbitRef.current.pitch,
    );
  }, [cube, activeTurn, highlightMove, size, loopMoves, loopSpeed, isDark]);

  // Pointer orbit handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    orbitRef.current.dragging = true;
    orbitRef.current.lx = e.clientX;
    orbitRef.current.ly = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !orbitRef.current.dragging) return;
    const dx = e.clientX - orbitRef.current.lx;
    const dy = e.clientY - orbitRef.current.ly;
    orbitRef.current.lx = e.clientX;
    orbitRef.current.ly = e.clientY;
    orbitRef.current.yaw += dx * 0.01;
    orbitRef.current.pitch = Math.max(-1.25, Math.min(1.25, orbitRef.current.pitch + dy * 0.01));

    if (!loopMoves) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const parsedTurn = activeTurn ? parseMove(activeTurn.move) : null;
        const parsedHl = highlightMove ? parseMove(highlightMove) : parsedTurn;
        drawFrame(
          ctx,
          size,
          size,
          cube,
          parsedTurn && activeTurn ? { parsed: parsedTurn, progress: activeTurn.progress } : null,
          parsedHl,
          orbitRef.current.yaw,
          orbitRef.current.pitch,
        );
      }
    }
  };

  const handlePointerUp = () => {
    orbitRef.current.dragging = false;
  };

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size, touchAction: 'none' }}
      className={`${interactive ? 'cursor-grab active:cursor-grabbing' : ''} select-none ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    />
  );
};
