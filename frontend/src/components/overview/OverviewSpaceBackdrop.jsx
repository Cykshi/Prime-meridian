import { useEffect, useRef } from "react";

/**
 * Pure Canvas2D Deep-Space Observatory Backdrop (Zero WebGL overhead, 60fps).
 * Renders a `#03060c` void with blackbody-tinted drifting stars, subtle mouse parallax,
 * ultra-faint astronomical meridian/declination coordinate arcs, and a soft bottom
 * Rayleigh atmospheric horizon limb glow.
 */
function OverviewSpaceBackdrop() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return undefined;

    let rafId = null;
    let width = 1;
    let height = 1;
    let dpr = 1;

    // Deterministic blackbody-tinted starfield (warm amber-white -> pure white -> cool blue-white)
    const STAR_COUNT = 220;
    const BLACKBODY_PALETTE = [
      [255, 224, 184], // K-type warm white
      [255, 241, 218], // G-type solar white
      [244, 248, 255], // F/A-type pure white
      [212, 232, 255], // B-type pale blue-white
      [182, 216, 255], // O-type cool blue-white
    ];

    let seed = 48271;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const stars = Array.from({ length: STAR_COUNT }, () => {
      const layer = rand(); // 0 = far, 1 = near (parallax & size)
      const tint =
        BLACKBODY_PALETTE[Math.floor(rand() * BLACKBODY_PALETTE.length)];
      return {
        x: rand(),
        y: rand(),
        r: 0.45 + layer * 1.15,
        baseAlpha: 0.18 + layer * 0.52,
        vx: (0.0008 + layer * 0.0022) * (rand() < 0.7 ? 1 : -0.6),
        vy: -0.0005 - layer * 0.0012,
        parallax: 8 + layer * 24,
        phase: rand() * Math.PI * 2,
        freq: 0.35 + rand() * 0.9,
        rgb: tint,
      };
    });

    const pointer = { targetX: 0, targetY: 0, x: 0, y: 0 };

    let cachedZenithGrad = null;
    let cachedLimbGrad = null;
    let cachedLimbTopY = 0;

    const handleResize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Cache heavy full-viewport radial gradients on resize instead of reallocating every frame
      cachedZenithGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.08,
        20,
        width * 0.5,
        height * 0.35,
        Math.max(width, height) * 0.85
      );
      cachedZenithGrad.addColorStop(0, "rgba(18, 34, 62, 0.24)");
      cachedZenithGrad.addColorStop(0.55, "rgba(7, 13, 26, 0.08)");
      cachedZenithGrad.addColorStop(1, "rgba(3, 6, 12, 0)");

      const limbCx = width * 0.5;
      const limbRadius = Math.max(width * 1.15, 1150);
      const limbCy = height + limbRadius - Math.min(96, height * 0.11);
      cachedLimbTopY = Math.max(0, height - 290);
      cachedLimbGrad = ctx.createRadialGradient(
        limbCx,
        limbCy,
        limbRadius - 12,
        limbCx,
        limbCy,
        limbRadius + 165
      );
      cachedLimbGrad.addColorStop(0.0, "rgba(186, 226, 255, 0.22)");
      cachedLimbGrad.addColorStop(0.18, "rgba(56, 152, 232, 0.14)");
      cachedLimbGrad.addColorStop(0.52, "rgba(18, 68, 138, 0.06)");
      cachedLimbGrad.addColorStop(1.0, "rgba(3, 6, 12, 0)");
    };

    const handlePointerMove = (e) => {
      pointer.targetX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      pointer.targetY = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    let lastMs = performance.now();
    let lastDrawMs = 0;

    const draw = (nowMs) => {
      if (document.hidden) {
        lastMs = nowMs;
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      // Smooth 30fps cap for slow-drifting ambient starfield backdrop (cuts compositor work in half)
      if (nowMs - lastDrawMs < 32) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      lastDrawMs = nowMs;
      const dt = Math.min(0.08, Math.max(0.001, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;
      const tSec = nowMs * 0.001;

      pointer.x += (pointer.targetX - pointer.x) * Math.min(1, dt * 3.2);
      pointer.y += (pointer.targetY - pointer.y) * Math.min(1, dt * 3.2);

      // 1. Deep-space obsidian base (#03060c)
      ctx.fillStyle = "#03060c";
      ctx.fillRect(0, 0, width, height);

      // 2. Subtle deep-sky zenith atmospheric depth (cached gradient)
      if (cachedZenithGrad) {
        ctx.fillStyle = cachedZenithGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // 3. Ultra-faint astronomical meridian / declination coordinate arcs (opacity ~0.06)
      ctx.save();
      ctx.strokeStyle = "rgba(148, 178, 214, 0.055)";
      ctx.lineWidth = 1;
      const arcCx = width * 0.5 - pointer.x * 10;
      const arcCy = height * 1.48 - pointer.y * 8;
      const baseR = Math.max(width, height) * 0.92;

      for (let i = 0; i < 4; i += 1) {
        const rad = baseR + i * Math.min(180, height * 0.22);
        ctx.beginPath();
        ctx.arc(arcCx, arcCy, rad, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }

      // Faint meridian right-ascension radial lines converging toward south celestial pole
      ctx.strokeStyle = "rgba(148, 178, 214, 0.04)";
      const rayAngles = [-0.46, -0.28, -0.14, 0, 0.14, 0.28, 0.46];
      for (let i = 0; i < rayAngles.length; i += 1) {
        const a = -Math.PI * 0.5 + rayAngles[i];
        const rInner = baseR * 0.72;
        const rOuter = baseR * 1.75;
        ctx.beginPath();
        ctx.moveTo(arcCx + Math.cos(a) * rInner, arcCy + Math.sin(a) * rInner);
        ctx.lineTo(arcCx + Math.cos(a) * rOuter, arcCy + Math.sin(a) * rOuter);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Slow-drifting, parallax-reactive blackbody starfield
      for (let i = 0; i < STAR_COUNT; i += 1) {
        const s = stars[i];
        s.x = (s.x + s.vx * dt + 1) % 1;
        s.y = (s.y + s.vy * dt + 1) % 1;

        const sx = s.x * width - pointer.x * s.parallax;
        const sy = s.y * height - pointer.y * s.parallax;
        if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;

        const shimmer = 0.84 + 0.16 * Math.sin(tSec * s.freq + s.phase);
        const alpha = s.baseAlpha * shimmer;
        const [r, g, b] = s.rgb;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Realistic Rayleigh atmospheric horizon limb glow along the bottom edge (cached gradient)
      const limbCx = width * 0.5 - pointer.x * 14;
      const limbRadius = Math.max(width * 1.15, 1150);
      const limbCy = height + limbRadius - Math.min(96, height * 0.11);

      if (cachedLimbGrad) {
        ctx.fillStyle = cachedLimbGrad;
        ctx.fillRect(0, cachedLimbTopY, width, height - cachedLimbTopY);
      }

      // Razor-thin luminous horizon rim arc
      ctx.save();
      ctx.strokeStyle = "rgba(148, 210, 255, 0.18)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(limbCx, limbCy, limbRadius, Math.PI * 1.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.restore();

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}

export default OverviewSpaceBackdrop;
