import { useCallback, useEffect, useRef } from "react";
import {
  MU_KM3_S2,
  computeKopparapuHabitableZone,
  computeSchwarzschildDilation,
  solveKeplerEquation,
  visVivaElliptical,
} from "../../physics/physicsConstants";

const BG_HEX = "#03060d";
const MONO_FONT = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const MONO_TINY = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

/**
 * Shared HiDPI Canvas2D hook gated by IntersectionObserver so mini-simulations
 * animate at a crisp 60fps ONLY when scrolled into view (zero background CPU).
 */
function useVisiblePhysicsCanvas(canvasRef, drawFrame) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return undefined;

    let rafId = null;
    let isVisible = true;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let simTime = 0;
    let lastMs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFrame(ctx, width, height, simTime, 0);
    };

    const tick = (nowMs) => {
      if (!isVisible) {
        rafId = null;
        return;
      }
      if (document.hidden) {
        lastMs = nowMs;
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;
      simTime += dt;
      drawFrame(ctx, width, height, simTime, dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId === null) {
        lastMs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
    };
  }, [canvasRef, drawFrame]);
}

function drawBadge(ctx, x, y, text, color, bg = "rgba(7, 11, 20, 0.78)", border = "rgba(255,255,255,0.12)", align = "left") {
  ctx.save();
  ctx.font = MONO_FONT;
  const padX = 6;
  const h = 17;
  const w = Math.ceil(ctx.measureText(text).width) + padX * 2;
  const bx = align === "right" ? x - w : x;

  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, y, w, h, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(text, bx + padX, y + h * 0.5 + 0.5);
  ctx.restore();
}

// ============================================================================
//  1. ORBITAL MECHANICS · VIS-VIVA (TRUE KEPLERIAN ELLIPSE + VELOCITY VECTOR)
// ============================================================================

function drawVisVivaFrame(ctx, w, h, t) {
  ctx.fillStyle = BG_HEX;
  ctx.fillRect(0, 0, w, h);

  // Subtle orbital coordinate grid
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.54);
  ctx.lineTo(w, h * 0.54);
  ctx.stroke();
  ctx.restore();

  // Real physical Earth transfer orbit parameters (km & km^3/s^2) using shared IAU constants
  const mu = MU_KM3_S2.earth;
  const e = 0.62;
  const aKm = 17420; // r_p = 6,620 km (~250 km alt), r_a = 28,220 km

  // Visual ellipse geometry (shifted slightly right so focus/Earth sits on the left)
  const aVis = Math.min(w * 0.36, 108);
  const bVis = aVis * Math.sqrt(1 - e * e);
  const cVis = aVis * e;
  const cx = w * 0.52;
  const cy = h * 0.55;
  const focusX = cx - cVis; // Earth at left focus!
  const focusY = cy;

  // Solve Kepler's Equation M = E - e*sin(E) via shared 3rd-order Halley solver
  const orbitPeriodSec = 4.6;
  const M = ((t / orbitPeriodSec) * Math.PI * 2) % (Math.PI * 2);
  const E = solveKeplerEquation(M, e);

  const rKm = aKm * (1 - e * Math.cos(E));
  const vKms = visVivaElliptical(mu, rKm, aKm);

  // Position along ellipse: E = 0 -> perigee (leftmost, closest to Earth at focusX)
  const posForE = (eccAnom) => ({
    x: cx - aVis * Math.cos(eccAnom),
    y: cy - bVis * Math.sin(eccAnom),
  });

  // 1. Subtle swept-area sector wedge behind the spacecraft (Kepler's 2nd Law visualization)
  const wedgeSteps = 18;
  const wedgeDt = 0.28; // fixed physical time delta -> constant swept area!
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(focusX, focusY);
  for (let i = 0; i <= wedgeSteps; i += 1) {
    const mBack = M - (i / wedgeSteps) * ((wedgeDt / orbitPeriodSec) * Math.PI * 2);
    let eBack = mBack;
    for (let k = 0; k < 5; k += 1) {
      eBack -= (eBack - e * Math.sin(eBack) - mBack) / Math.max(0.05, 1 - e * Math.cos(eBack));
    }
    const p = posForE(eBack);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  const wedgeGrad = ctx.createRadialGradient(focusX, focusY, 4, focusX, focusY, aVis * 1.6);
  wedgeGrad.addColorStop(0, "rgba(56, 189, 248, 0.28)");
  wedgeGrad.addColorStop(1, "rgba(56, 189, 248, 0.05)");
  ctx.fillStyle = wedgeGrad;
  ctx.fill();
  ctx.restore();

  // 2. Crisp elliptical orbit hairline
  ctx.save();
  ctx.strokeStyle = "rgba(125, 211, 252, 0.24)";
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.ellipse(cx, cy, aVis, bVis, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Glowing cyan/blue central Earth at focus
  const earthGlow = ctx.createRadialGradient(focusX, focusY, 2, focusX, focusY, 22);
  earthGlow.addColorStop(0, "rgba(186, 230, 253, 0.95)");
  earthGlow.addColorStop(0.32, "rgba(56, 189, 248, 0.55)");
  earthGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = earthGlow;
  ctx.beginPath();
  ctx.arc(focusX, focusY, 22, 0, Math.PI * 2);
  ctx.fill();

  const earthCore = ctx.createRadialGradient(focusX - 2, focusY - 2, 1, focusX, focusY, 7.5);
  earthCore.addColorStop(0, "#e0f2fe");
  earthCore.addColorStop(0.55, "#38bdf8");
  earthCore.addColorStop(1, "#0369a1");
  ctx.fillStyle = earthCore;
  ctx.beginPath();
  ctx.arc(focusX, focusY, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // 4. Trailing orbital glow arc
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 26; i += 1) {
    const mBack = M - (i / 26) * 0.95;
    let eBack = mBack;
    for (let k = 0; k < 5; k += 1) {
      eBack -= (eBack - e * Math.sin(eBack) - mBack) / Math.max(0.05, 1 - e * Math.cos(eBack));
    }
    const p = posForE(eBack);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // 5. Spacecraft position + dynamic velocity vector arrow scaled by real v(r)
  const craft = posForE(E);
  const dx = aVis * Math.sin(E);
  const dy = -bVis * Math.cos(E);
  const dLen = Math.hypot(dx, dy) || 1;
  const tx = dx / dLen;
  const ty = dy / dLen;

  const arrowLen = 10 + ((vKms - 2.2) / 8.5) * 28; // 10px at apogee -> 38px at perigee!
  const tipX = craft.x + tx * arrowLen;
  const tipY = craft.y + ty * arrowLen;

  ctx.save();
  ctx.strokeStyle = "#7dd3fc";
  ctx.lineWidth = 1.75;
  ctx.shadowColor = "rgba(56, 189, 248, 0.8)";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(craft.x, craft.y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  // Crisp arrowhead
  const headLen = 5.5;
  const ang = Math.atan2(ty, tx);
  ctx.fillStyle = "#bae6fd";
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - headLen * Math.cos(ang - 0.5), tipY - headLen * Math.sin(ang - 0.5));
  ctx.lineTo(tipX - headLen * Math.cos(ang + 0.5), tipY - headLen * Math.sin(ang + 0.5));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Spacecraft dot
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(craft.x, craft.y, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 6. Live corner telemetry (tabular-nums)
  drawBadge(
    ctx,
    8,
    8,
    `v = ${vKms.toFixed(1)} km/s`,
    "#e0f2fe",
    "rgba(7, 11, 20, 0.82)",
    "rgba(56, 189, 248, 0.3)"
  );

  const cosE = Math.cos(E);
  const phaseText = cosE > 0.55 ? "PERIGEE" : cosE < -0.55 ? "APOGEE" : "TRANSFER";
  const phaseColor = cosE > 0.55 ? "#38bdf8" : cosE < -0.55 ? "#94a3b8" : "#bae6fd";
  drawBadge(
    ctx,
    w - 8,
    8,
    phaseText,
    phaseColor,
    "rgba(7, 11, 20, 0.82)",
    cosE > 0.55 ? "rgba(56, 189, 248, 0.45)" : "rgba(255, 255, 255, 0.12)",
    "right"
  );
}

// ============================================================================
//  2. GENERAL RELATIVITY (LIGHT-RAY LENSING + LIVE LOCAL VS EARTH CLOCKS)
// ============================================================================

function drawClockDial(ctx, cx, cy, r, angleRad, label, accentColor) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 7, 15, 0.88)";
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle 12/3/6/9 ticks
  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 2.5), cy + Math.sin(a) * (r - 2.5));
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }

  // Sweeping clock hand
  const handAng = -Math.PI * 0.5 + angleRad;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(handAng) * (r - 3.2), cy + Math.sin(handAng) * (r - 3.2));
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(cx, cy, 1.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = MONO_TINY;
  ctx.fillStyle = "rgba(203, 213, 225, 0.82)";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(label, cx, cy + r + 3);
  ctx.restore();
}

function RelativityCanvas() {
  const canvasRef = useRef(null);
  const clocksRef = useRef({ earthAng: 0, localAng: 0 });

  const drawFrame = useCallback((ctx, w, h, t, dt) => {
    ctx.fillStyle = BG_HEX;
    ctx.fillRect(0, 0, w, h);

    const bhX = w * 0.44;
    const bhY = h * 0.54;
    const rsVis = 14.5;

    // 1. Animated parallel light rays curving around the Schwarzschild event horizon
    const impactOffsets = [-42, -30, -21, 21, 30, 42];
    for (let i = 0; i < impactOffsets.length; i += 1) {
      const b = impactOffsets[i];
      const sign = Math.sign(b);
      const absB = Math.abs(b);
      // Gravitational lensing deflection strength ~ 1 / b
      const deflectStrength = (rsVis * 1.95) / Math.max(16, absB);
      const steps = 42;
      const pts = [];

      for (let s = 0; s <= steps; s += 1) {
        const u = s / steps;
        const x = u * w;
        const dx = x - bhX;
        // Smooth lensing curve pulling light rays inward behind the black hole
        const bend = -sign * deflectStrength * 22 * (0.5 + 0.5 * Math.tanh((dx + 6) / 30));
        const dip =
          -sign *
          deflectStrength *
          9.5 *
          Math.exp(-((dx * dx) / (2 * 26 * 26)));
        const y = bhY + b + bend + dip;
        pts.push({ x, y });
      }

      ctx.save();
      ctx.strokeStyle =
        absB < 25 ? "rgba(251, 191, 36, 0.42)" : "rgba(253, 224, 138, 0.18)";
      ctx.lineWidth = absB < 25 ? 1.15 : 0.85;
      ctx.beginPath();
      for (let s = 0; s < pts.length; s += 1) {
        if (s === 0) ctx.moveTo(pts[s].x, pts[s].y);
        else ctx.lineTo(pts[s].x, pts[s].y);
      }
      ctx.stroke();

      // Animated photon pulse streaming left -> right along each bent ray
      const pulseU = (t * 0.52 + i * 0.17) % 1;
      const pIdx = Math.min(pts.length - 1, Math.floor(pulseU * (pts.length - 1)));
      const pulse = pts[pIdx];
      ctx.fillStyle = absB < 25 ? "#fde68a" : "rgba(254, 243, 199, 0.78)";
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, absB < 25 ? 1.8 : 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Warm amber/gold photon sphere halo & event horizon silhouette
    const halo = ctx.createRadialGradient(bhX, bhY, rsVis * 0.9, bhX, bhY, rsVis * 2.4);
    halo.addColorStop(0.0, "rgba(0, 0, 0, 1)");
    halo.addColorStop(0.28, "rgba(245, 158, 11, 0.78)");
    halo.addColorStop(0.46, "rgba(251, 191, 36, 0.22)");
    halo.addColorStop(1.0, "rgba(245, 158, 11, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(bhX, bhY, rsVis * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Crisp photon ring at 1.5 r_s
    ctx.strokeStyle = "rgba(253, 230, 138, 0.85)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(bhX, bhY, rsVis * 1.18, 0, Math.PI * 2);
    ctx.stroke();

    // Pure pitch-black event horizon core
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.arc(bhX, bhY, rsVis, 0, Math.PI * 2);
    ctx.fill();

    // 3. Probe gliding closer to & farther from the photon sphere (r = 1.18 r_s <-> 8.0 r_s)
    const osc = 0.5 - 0.5 * Math.cos(t * 0.95); // 0 = far, 1 = close to photon sphere
    const gr = computeSchwarzschildDilation(8.0 - osc * 6.82);
    const rOverRs = gr.rOverRs;
    const dilationRate = gr.stationaryRate; // d(tau)/dt = sqrt(1 - r_s/r)
    const earthHrsPerLocalHr = gr.stationaryFactor;

    // Advance Earth clock at steady rate, Local clock slowed strictly by sqrt(1 - r_s/r)!
    const baseRate = 3.2; // rad/s
    clocksRef.current.earthAng += baseRate * dt;
    clocksRef.current.localAng += baseRate * dilationRate * dt;

    const probeDistVis = rsVis * 1.48 + (1 - osc) * Math.min(w * 0.28, 66);
    const probeX = bhX + probeDistVis;
    const probeY = bhY;

    // Radial tether line showing r / r_s
    ctx.save();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.32)";
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(bhX + rsVis * 1.18, bhY);
    ctx.lineTo(probeX, probeY);
    ctx.stroke();
    ctx.restore();

    // Glowing probe marker
    const pGlow = ctx.createRadialGradient(probeX, probeY, 1, probeX, probeY, 9);
    pGlow.addColorStop(0, "rgba(254, 243, 199, 1)");
    pGlow.addColorStop(0.45, "rgba(245, 158, 11, 0.65)");
    pGlow.addColorStop(1, "rgba(245, 158, 11, 0)");
    ctx.fillStyle = pGlow;
    ctx.beginPath();
    ctx.arc(probeX, probeY, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(probeX, probeY, 2.7, 0, Math.PI * 2);
    ctx.fill();

    // 4. Side-by-side live ticking clock dials (LOCAL vs EARTH) + live 1 hr = X.X hrs
    drawBadge(
      ctx,
      8,
      8,
      `1 hr = ${earthHrsPerLocalHr.toFixed(2)} hrs`,
      "#fef3c7",
      "rgba(7, 11, 20, 0.84)",
      "rgba(245, 158, 11, 0.35)"
    );
    drawBadge(
      ctx,
      8,
      h - 24,
      `r = ${rOverRs.toFixed(2)} rₛ`,
      "#fcd34d",
      "rgba(7, 11, 20, 0.82)",
      "rgba(245, 158, 11, 0.22)"
    );

    const dialR = 11;
    drawClockDial(ctx, w - 50, 22, dialR, clocksRef.current.localAng, "LOCAL", "#f59e0b");
    drawClockDial(ctx, w - 20, 22, dialR, clocksRef.current.earthAng, "EARTH", "#7dd3fc");
  }, []);

  useVisiblePhysicsCanvas(canvasRef, drawFrame);
  return <canvas ref={canvasRef} className="block h-full w-full" />;
}

// ============================================================================
//  3. HABITABLE ZONE PHYSICS (DYNAMIC M4V -> G2V -> F2V GREEN BELT EXPANSION)
// ============================================================================

const HZ_STELLAR_PRESETS = [
  (() => {
    const hz = computeKopparapuHabitableZone(0.012, 3100);
    return {
      label: "M4V · 0.012 L☉",
      innerAu: hz.consInnerAu,
      outerAu: hz.consOuterAu,
      innerR: 18,
      outerR: 28,
      starR: 6.5,
      coreRgb: [255, 210, 185],
      glowRgb: [249, 115, 22],
    };
  })(),
  (() => {
    const hz = computeKopparapuHabitableZone(1.0, 5778);
    return {
      label: "G2V · 1.0 L☉",
      innerAu: hz.consInnerAu,
      outerAu: hz.consOuterAu,
      innerR: 31,
      outerR: 45,
      starR: 9.0,
      coreRgb: [255, 251, 235],
      glowRgb: [251, 191, 36],
    };
  })(),
  (() => {
    const hz = computeKopparapuHabitableZone(4.2, 6800);
    return {
      label: "F2V · 4.2 L☉",
      innerAu: hz.consInnerAu,
      outerAu: hz.consOuterAu,
      innerR: 44,
      outerR: 60,
      starR: 11.2,
      coreRgb: [240, 249, 255],
      glowRgb: [56, 189, 248],
    };
  })(),
];

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function drawHabitableZoneFrame(ctx, w, h, t) {
  ctx.fillStyle = BG_HEX;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.54;

  // Cycle smoothly every 4 seconds through M4V -> G2V -> F2V -> M4V
  const period = 4.0;
  const phase = (t / period) % HZ_STELLAR_PRESETS.length;
  const idxA = Math.floor(phase);
  const idxB = (idxA + 1) % HZ_STELLAR_PRESETS.length;
  const rawFrac = phase - idxA;
  // Hold cleanly on each star class for 65% of its 4s window, then smoothly morph across 35%
  const morphU = rawFrac < 0.65 ? 0 : (rawFrac - 0.65) / 0.35;
  const ease = morphU * morphU * (3 - 2 * morphU);

  const stA = HZ_STELLAR_PRESETS[idxA];
  const stB = HZ_STELLAR_PRESETS[idxB];

  const maxAllow = Math.min(w * 0.44, h * 0.48);
  const scaleK = maxAllow / 62;
  const innerR = lerp(stA.innerR, stB.innerR, ease) * scaleK;
  const outerR = lerp(stA.outerR, stB.outerR, ease) * scaleK;
  const starR = lerp(stA.starR, stB.starR, ease) * scaleK;
  const innerAu = lerp(stA.innerAu, stB.innerAu, ease);
  const outerAu = lerp(stA.outerAu, stB.outerAu, ease);

  const cR = Math.round(lerp(stA.coreRgb[0], stB.coreRgb[0], ease));
  const cG = Math.round(lerp(stA.coreRgb[1], stB.coreRgb[1], ease));
  const cB = Math.round(lerp(stA.coreRgb[2], stB.coreRgb[2], ease));
  const gR = Math.round(lerp(stA.glowRgb[0], stB.glowRgb[0], ease));
  const gG = Math.round(lerp(stA.glowRgb[1], stB.glowRgb[1], ease));
  const gB = Math.round(lerp(stA.glowRgb[2], stB.glowRgb[2], ease));

  // 1. Translucent Emerald Kopparapu Habitable Zone ("Green Belt") annulus
  const midR = (innerR + outerR) * 0.5;
  const bandW = Math.max(4, outerR - innerR);
  ctx.save();
  ctx.strokeStyle = "rgba(16, 185, 129, 0.24)";
  ctx.lineWidth = bandW;
  ctx.beginPath();
  ctx.arc(cx, cy, midR, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp inner & outer emerald boundary hairlines
  ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(16, 185, 129, 0.42)";
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 2. Orbiting rocky planet tracking inside the Green Belt
  const planetR = midR;
  const pAng = t * 1.35;
  const px = cx + Math.cos(pAng) * planetR;
  const py = cy + Math.sin(pAng) * planetR;

  ctx.save();
  ctx.strokeStyle = "rgba(167, 243, 208, 0.3)";
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.arc(cx, cy, planetR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const pGlow = ctx.createRadialGradient(px, py, 1, px, py, 8);
  pGlow.addColorStop(0, "rgba(167, 243, 208, 0.95)");
  pGlow.addColorStop(0.5, "rgba(16, 185, 129, 0.45)");
  pGlow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = pGlow;
  ctx.beginPath();
  ctx.arc(px, py, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ecfdf5";
  ctx.beginPath();
  ctx.arc(px, py, 2.7, 0, Math.PI * 2);
  ctx.fill();

  // 3. Glowing central host star morphing smoothly in color & size
  const starGlow = ctx.createRadialGradient(cx, cy, starR * 0.2, cx, cy, starR * 3.1);
  starGlow.addColorStop(0, `rgba(${cR}, ${cG}, ${cB}, 1)`);
  starGlow.addColorStop(0.35, `rgba(${gR}, ${gG}, ${gB}, 0.65)`);
  starGlow.addColorStop(1, `rgba(${gR}, ${gG}, ${gB}, 0)`);
  ctx.fillStyle = starGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, starR * 3.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgb(${cR}, ${cG}, ${cB})`;
  ctx.beginPath();
  ctx.arc(cx, cy, starR, 0, Math.PI * 2);
  ctx.fill();

  // 4. Corner telemetry badges
  const activeLabel = ease < 0.5 ? stA.label : stB.label;
  drawBadge(
    ctx,
    8,
    8,
    activeLabel,
    "#d1fae5",
    "rgba(7, 11, 20, 0.84)",
    "rgba(16, 185, 129, 0.35)"
  );

  drawBadge(
    ctx,
    w - 8,
    h - 24,
    `${innerAu.toFixed(2)} – ${outerAu.toFixed(2)} AU`,
    "#6ee7b7",
    "rgba(7, 11, 20, 0.84)",
    "rgba(16, 185, 129, 0.28)",
    "right"
  );
}

// ============================================================================
//  4. PRIMARY SCIENTIFIC CATALOGS (POLAR ASTROMETRIC RADAR + LIVE CALLOUTS)
// ============================================================================

const CATALOG_CALLOUTS = [
  { text: "TRAPPIST-1e · 40.7 ly", color: "#6ee7b7" },
  { text: "VOYAGER 1 · 168.5 AU", color: "#bae6fd" },
  { text: "MANGALYAAN · MARS", color: "#fdba74" },
  { text: "CHICXULUB · 66 Ma", color: "#fde68a" },
];

const RADAR_BLIPS = (() => {
  let s = 91827;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const colors = ["#38bdf8", "#34d399", "#fbbf24", "#7dd3fc"];
  return Array.from({ length: 44 }, () => ({
    angle: rand() * Math.PI * 2,
    radiusFrac: 0.16 + Math.pow(rand(), 0.7) * 0.8,
    size: 1.3 + rand() * 1.3,
    color: colors[Math.floor(rand() * colors.length)],
  }));
})();

function drawCatalogRadarFrame(ctx, w, h, t) {
  ctx.fillStyle = BG_HEX;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.54;
  const maxR = Math.min(w * 0.42, h * 0.46);

  // 1. Faint polar coordinate rings & RA/Dec crosshairs
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
  ctx.lineWidth = 0.85;
  for (let i = 1; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, (maxR * i) / 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(56, 189, 248, 0.09)";
  ctx.beginPath();
  ctx.moveTo(cx - maxR - 6, cy);
  ctx.lineTo(cx + maxR + 6, cy);
  ctx.moveTo(cx, cy - maxR - 6);
  ctx.lineTo(cx, cy + maxR + 6);
  ctx.stroke();
  ctx.restore();

  // 2. Rotating cyan scan wedge
  const sweepAng = (t * 1.15) % (Math.PI * 2);
  const wedgeArc = 0.65;

  ctx.save();
  for (let k = 0; k < 10; k += 1) {
    const f0 = k / 10;
    const f1 = (k + 1) / 10;
    const a0 = sweepAng - wedgeArc * (1 - f0);
    const a1 = sweepAng - wedgeArc * (1 - f1);
    ctx.fillStyle = `rgba(56, 189, 248, ${(0.015 + f1 * f1 * 0.14).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, a0, a1);
    ctx.closePath();
    ctx.fill();
  }

  // Leading razor sweep beam
  ctx.strokeStyle = "rgba(125, 211, 252, 0.72)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweepAng) * maxR, cy + Math.sin(sweepAng) * maxR);
  ctx.stroke();
  ctx.restore();

  // 3. Crisp catalog blips illuminating softly as the scan beam sweeps past
  for (let i = 0; i < RADAR_BLIPS.length; i += 1) {
    const b = RADAR_BLIPS[i];
    let diff = sweepAng - b.angle;
    while (diff < 0) diff += Math.PI * 2;
    while (diff >= Math.PI * 2) diff -= Math.PI * 2;

    const decay = Math.exp(-diff * 1.45);
    const alpha = 0.14 + decay * 0.86;
    const bx = cx + Math.cos(b.angle) * b.radiusFrac * maxR;
    const by = cy + Math.sin(b.angle) * b.radiusFrac * maxR;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(bx, by, b.size * (0.85 + decay * 0.55), 0, Math.PI * 2);
    ctx.fill();

    if (decay > 0.65) {
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = (decay - 0.65) * 1.5;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(bx, by, b.size + (1 - decay) * 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Center reticle dot
  ctx.fillStyle = "#bae6fd";
  ctx.beginPath();
  ctx.arc(cx, cy, 2, 0, Math.PI * 2);
  ctx.fill();

  // 4. Cycling verified live catalog callouts every 2.5s
  const calloutIdx = Math.floor(t / 2.5) % CATALOG_CALLOUTS.length;
  const callout = CATALOG_CALLOUTS[calloutIdx];
  drawBadge(
    ctx,
    8,
    8,
    callout.text,
    callout.color,
    "rgba(7, 11, 20, 0.86)",
    "rgba(56, 189, 248, 0.32)"
  );
  drawBadge(
    ctx,
    w - 8,
    h - 24,
    "J2000.0",
    "#94a3b8",
    "rgba(7, 11, 20, 0.8)",
    "rgba(255, 255, 255, 0.1)",
    "right"
  );
}

function VisVivaCanvas() {
  const canvasRef = useRef(null);
  useVisiblePhysicsCanvas(canvasRef, drawVisVivaFrame);
  return <canvas ref={canvasRef} className="block h-full w-full" />;
}

function HabitableZoneCanvas() {
  const canvasRef = useRef(null);
  useVisiblePhysicsCanvas(canvasRef, drawHabitableZoneFrame);
  return <canvas ref={canvasRef} className="block h-full w-full" />;
}

function CatalogRadarCanvas() {
  const canvasRef = useRef(null);
  useVisiblePhysicsCanvas(canvasRef, drawCatalogRadarFrame);
  return <canvas ref={canvasRef} className="block h-full w-full" />;
}

function PhysicsMicroVisual({ id }) {
  switch (id) {
    case "vis-viva":
      return <VisVivaCanvas />;
    case "relativity":
      return <RelativityCanvas />;
    case "habitable-zone":
      return <HabitableZoneCanvas />;
    case "catalogs":
    default:
      return <CatalogRadarCanvas />;
  }
}

export default PhysicsMicroVisual;
