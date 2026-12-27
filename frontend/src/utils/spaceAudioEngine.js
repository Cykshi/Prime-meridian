/**
 * Procedural NASA-Style Deep-Space Web Audio Synthesizer (Zero External Assets)
 * - NEVER auto-plays: AudioContext is created lazily ONLY on explicit user unmute.
 * - Warm, restrained deep-space harmonic drone (~46-92 Hz through gentle low-pass filter).
 * - Dynamic Black Hole gravitational sub-bass rumble (28-55 Hz + filtered brown noise)
 *   whose gain and filter cutoff swell smoothly with camera proximity (r / r_s).
 * - Smooth 0.4s gain ramps on mute/unmute (zero clicks/pops) and full cleanup on dispose().
 */

function createBrownNoiseBuffer(ctx, durationSec = 4) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.02 * white) / 1.02;
    data[i] = lastOut * 2.6;
  }
  return buffer;
}

export function createSpaceAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let droneFilter = null;
  let rumbleGain = null;
  let rumbleFilter = null;
  let nodes = [];
  let isMuted = true;
  let isDisposed = false;
  let currentProximity = 0;

  function ensureInitialized() {
    if (ctx || isDisposed || typeof window === "undefined") return Boolean(ctx);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      const now = ctx.currentTime;

      // Master output gain (starts strictly silent at 0.0)
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0, now);
      masterGain.connect(ctx.destination);

      // === 1. DEEP-SPACE HARMONIC DRONE (~46 - 92 Hz warm meditative pad) ===
      droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.setValueAtTime(145, now);
      droneFilter.Q.setValueAtTime(0.7, now);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.14, now);
      droneFilter.connect(droneGain);
      droneGain.connect(masterGain);

      // Slow organic filter breathing LFO (0.055 Hz)
      const droneLfo = ctx.createOscillator();
      const droneLfoGain = ctx.createGain();
      droneLfo.type = "sine";
      droneLfo.frequency.setValueAtTime(0.055, now);
      droneLfoGain.gain.setValueAtTime(28, now);
      droneLfo.connect(droneLfoGain);
      droneLfoGain.connect(droneFilter.frequency);
      droneLfo.start(now);

      const droneVoices = [
        { type: "sine", freq: 46.25, gain: 0.48 }, // F#1 warm sub-fundamental
        { type: "sine", freq: 69.3, gain: 0.30 },  // C#2 pure fifth
        { type: "triangle", freq: 92.65, gain: 0.14 }, // Subtle detuned octave overtone
      ];
      const activeOscs = [droneLfo];

      for (const v of droneVoices) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = v.type;
        osc.frequency.setValueAtTime(v.freq, now);
        g.gain.setValueAtTime(v.gain, now);
        osc.connect(g);
        g.connect(droneFilter);
        osc.start(now);
        activeOscs.push(osc);
      }

      // === 2. BLACK HOLE GRAVITATIONAL SUB-BASS RUMBLE (28 - 55 Hz + filtered noise) ===
      rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = "lowpass";
      rumbleFilter.frequency.setValueAtTime(48, now);
      rumbleFilter.Q.setValueAtTime(1.1, now);

      rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.0, now);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(masterGain);

      const subA = ctx.createOscillator();
      const subAGain = ctx.createGain();
      subA.type = "sine";
      subA.frequency.setValueAtTime(31.0, now);
      subAGain.gain.setValueAtTime(0.55, now);
      subA.connect(subAGain);
      subAGain.connect(rumbleFilter);
      subA.start(now);

      const subB = ctx.createOscillator();
      const subBGain = ctx.createGain();
      subB.type = "triangle";
      subB.frequency.setValueAtTime(46.0, now);
      subBGain.gain.setValueAtTime(0.24, now);
      subB.connect(subBGain);
      subBGain.connect(rumbleFilter);
      subB.start(now);

      const noiseSrc = ctx.createBufferSource();
      const noiseGain = ctx.createGain();
      noiseSrc.buffer = createBrownNoiseBuffer(ctx, 4);
      noiseSrc.loop = true;
      noiseGain.gain.setValueAtTime(0.42, now);
      noiseSrc.connect(noiseGain);
      noiseGain.connect(rumbleFilter);
      noiseSrc.start(now);

      activeOscs.push(subA, subB, noiseSrc);
      nodes = activeOscs;
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function applyRumbleTarget(prox) {
    if (!ctx || !rumbleGain || !rumbleFilter || isDisposed) return;
    const p = Math.max(0, Math.min(1, Number(prox) || 0));
    const curved = p * p; // Swells deeply as camera approaches the photon sphere
    const now = ctx.currentTime;
    rumbleGain.gain.setTargetAtTime(curved * 0.28, now, 0.16);
    rumbleFilter.frequency.setTargetAtTime(48 + curved * 92, now, 0.18);
  }

  function setMuted(nextMuted) {
    isMuted = Boolean(nextMuted);
    if (isDisposed) return;

    if (!isMuted) {
      if (!ensureInitialized()) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0.75, now + 0.4);
      applyRumbleTarget(currentProximity);
    } else if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0.0, now + 0.4);
    }
  }

  function setBlackHoleProximity(proximity01) {
    currentProximity = Math.max(0, Math.min(1, Number(proximity01) || 0));
    if (!isMuted && ctx) {
      applyRumbleTarget(currentProximity);
    }
  }

  function dispose() {
    if (isDisposed) return;
    isDisposed = true;
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      if (masterGain) {
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(0.0, now + 0.08);
      }
      const closingCtx = ctx;
      const closingNodes = nodes;
      ctx = null;
      nodes = [];
      window.setTimeout(() => {
        for (const n of closingNodes) {
          try {
            n.stop();
            n.disconnect();
          } catch {
            // ignore already stopped nodes
          }
        }
        closingCtx.close().catch(() => {});
      }, 100);
    } catch {
      ctx = null;
      nodes = [];
    }
  }

  return {
    setMuted,
    setBlackHoleProximity,
    isMuted: () => isMuted,
    dispose,
  };
}
