/**
 * Procedural animated studio preview streams for Front and Back slots.
 * Used gracefully when a device has only one camera or no camera permission yet,
 * so the user can still compose, apply filters, fire live transitions, and record real video.
 */

export interface StudioSim {
  frontCanvas: HTMLCanvasElement;
  backCanvas: HTMLCanvasElement;
  drawFrame: (timeMs: number) => void;
  dispose: () => void;
}

const SIM_W = 960;
const SIM_H = 540;

function seeded(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function createStudioSim(): StudioSim {
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = SIM_W;
  frontCanvas.height = SIM_H;
  const fCtx = frontCanvas.getContext('2d')!;

  const backCanvas = document.createElement('canvas');
  backCanvas.width = SIM_W;
  backCanvas.height = SIM_H;
  const bCtx = backCanvas.getContext('2d')!;

  // Precompute skyline buildings for the "Back" outdoor golden-hour view
  const buildings = Array.from({ length: 18 }, (_, i) => {
    const bw = 42 + seeded(i + 1) * 68;
    const bh = 95 + seeded(i + 20) * 195;
    const x = (i / 17) * (SIM_W + 80) - 40;
    const litRows = Math.floor(bh / 20);
    return { x, w: bw, h: bh, litRows, seed: i };
  });

  // Bokeh orbs for back lens
  const bokeh = Array.from({ length: 16 }, (_, i) => ({
    x: seeded(i + 60) * SIM_W,
    y: SIM_H * (0.28 + seeded(i + 90) * 0.62),
    r: 14 + seeded(i + 120) * 44,
    speed: 0.012 + seeded(i + 150) * 0.025,
    hue: i % 3 === 0 ? '255, 198, 126' : i % 3 === 1 ? '120, 178, 224' : '240, 148, 118',
    alpha: 0.06 + seeded(i + 180) * 0.14,
  }));

  function drawBackScene(t: number) {
    const s = t * 0.001;
    // Gentle handheld pan
    const panX = Math.sin(s * 0.35) * 18;
    const panY = Math.cos(s * 0.28) * 8;

    bCtx.save();
    // Sky gradient: twilight slate to warm amber horizon
    const sky = bCtx.createLinearGradient(0, 0, 0, SIM_H);
    sky.addColorStop(0, '#101824');
    sky.addColorStop(0.42, '#243447');
    sky.addColorStop(0.68, '#7a584d');
    sky.addColorStop(0.84, '#d98f55');
    sky.addColorStop(1, '#261d1c');
    bCtx.fillStyle = sky;
    bCtx.fillRect(0, 0, SIM_W, SIM_H);

    // Sun glow near horizon
    const sunX = SIM_W * 0.64 + panX * 0.4;
    const sunY = SIM_H * 0.66 + panY * 0.4;
    const sunGrad = bCtx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
    sunGrad.addColorStop(0, 'rgba(255, 224, 172, 0.92)');
    sunGrad.addColorStop(0.28, 'rgba(240, 152, 92, 0.45)');
    sunGrad.addColorStop(1, 'rgba(240, 152, 92, 0)');
    bCtx.fillStyle = sunGrad;
    bCtx.fillRect(0, 0, SIM_W, SIM_H);

    // Soft drifting cloud bands
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 290 + s * (10 + i * 3)) % (SIM_W + 320)) - 160;
      const cy = 92 + i * 44 + panY * 0.3;
      const cg = bCtx.createRadialGradient(cx, cy, 10, cx, cy, 160);
      cg.addColorStop(0, 'rgba(255, 214, 178, 0.14)');
      cg.addColorStop(1, 'rgba(255, 214, 178, 0)');
      bCtx.fillStyle = cg;
      bCtx.beginPath();
      bCtx.ellipse(cx, cy, 190, 32, 0, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Distant mountain ridge
    bCtx.fillStyle = '#1d222c';
    bCtx.beginPath();
    bCtx.moveTo(0, SIM_H);
    for (let x = -20; x <= SIM_W + 40; x += 60) {
      const h =
        SIM_H * 0.68 -
        Math.sin(x * 0.008 + 1.2) * 32 -
        Math.cos(x * 0.017) * 18;
      bCtx.lineTo(x + panX * 0.35, h + panY * 0.35);
    }
    bCtx.lineTo(SIM_W, SIM_H);
    bCtx.closePath();
    bCtx.fill();

    // City silhouette + warm lit windows
    bCtx.save();
    bCtx.translate(panX, panY * 0.6);
    for (const b of buildings) {
      const y = SIM_H * 0.86 - b.h;
      bCtx.fillStyle = b.seed % 2 === 0 ? '#11151b' : '#161b23';
      bCtx.fillRect(b.x, y, b.w, b.h + 100);

      // Rim light facing sun
      bCtx.fillStyle = 'rgba(245, 178, 112, 0.18)';
      bCtx.fillRect(b.x + b.w - 3, y, 3, b.h);

      // Sparse windows
      const cols = Math.max(2, Math.floor(b.w / 14));
      for (let r = 1; r < b.litRows - 1; r++) {
        for (let c = 0; c < cols; c++) {
          const hash = seeded(b.seed * 100 + r * 11 + c * 3);
          if (hash > 0.66) {
            const flicker = Math.sin(s * 0.8 + hash * 20) > 0.94 ? 0.35 : 0.78;
            bCtx.fillStyle =
              hash > 0.86
                ? `rgba(255, 212, 138, ${flicker})`
                : `rgba(182, 210, 232, ${flicker * 0.5})`;
            bCtx.fillRect(b.x + 7 + c * 12, y + 12 + r * 18, 5, 7);
          }
        }
      }
    }
    bCtx.restore();

    // Foreground water / road reflection band
    const refGrad = bCtx.createLinearGradient(0, SIM_H * 0.82, 0, SIM_H);
    refGrad.addColorStop(0, '#13161b');
    refGrad.addColorStop(1, '#0b0c0e');
    bCtx.fillStyle = refGrad;
    bCtx.fillRect(0, SIM_H * 0.82, SIM_W, SIM_H * 0.2);

    // Moving light streaks along foreground horizon
    for (let i = 0; i < 6; i++) {
      const lx = ((i * 210 + s * (75 + i * 18)) % (SIM_W + 240)) - 120;
      const ly = SIM_H * 0.865 + (i % 3) * 18;
      const lg = bCtx.createLinearGradient(lx - 70, ly, lx + 70, ly);
      const col = i % 2 === 0 ? '255, 206, 146' : '229, 98, 72';
      lg.addColorStop(0, `rgba(${col}, 0)`);
      lg.addColorStop(0.5, `rgba(${col}, 0.58)`);
      lg.addColorStop(1, `rgba(${col}, 0)`);
      bCtx.fillStyle = lg;
      bCtx.fillRect(lx - 70, ly, 140, 4);
    }

    // Drifting soft lens bokeh
    for (const o of bokeh) {
      const ox = (o.x + Math.sin(s * 0.4 + o.y) * 28) + panX * 1.1;
      const oy = o.y + Math.cos(s * 0.3 + o.x * 0.02) * 14;
      const bg = bCtx.createRadialGradient(ox, oy, 0, ox, oy, o.r);
      bg.addColorStop(0, `rgba(${o.hue}, ${o.alpha})`);
      bg.addColorStop(0.8, `rgba(${o.hue}, ${o.alpha * 0.5})`);
      bg.addColorStop(1, `rgba(${o.hue}, 0)`);
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(ox, oy, o.r, 0, Math.PI * 2);
      bCtx.fill();
    }

    bCtx.restore();
  }

  function drawFrontScene(t: number) {
    const s = t * 0.001;
    const swayX = Math.sin(s * 0.6) * 10;
    const swayY = Math.cos(s * 0.45) * 6;

    fCtx.save();
    // Warm architectural interior loft backdrop
    const wall = fCtx.createLinearGradient(0, 0, SIM_W, SIM_H);
    wall.addColorStop(0, '#2a2625');
    wall.addColorStop(0.48, '#3b332f');
    wall.addColorStop(1, '#1a1818');
    fCtx.fillStyle = wall;
    fCtx.fillRect(0, 0, SIM_W, SIM_H);

    // Diagonal window light beam on studio wall
    fCtx.save();
    fCtx.translate(swayX * 0.3, 0);
    const beam = fCtx.createLinearGradient(120, 0, 720, SIM_H);
    beam.addColorStop(0, 'rgba(255, 224, 186, 0.24)');
    beam.addColorStop(0.6, 'rgba(232, 188, 148, 0.1)');
    beam.addColorStop(1, 'rgba(232, 188, 148, 0)');
    fCtx.fillStyle = beam;
    fCtx.beginPath();
    fCtx.moveTo(80, 0);
    fCtx.lineTo(440, 0);
    fCtx.lineTo(740, SIM_H);
    fCtx.lineTo(290, SIM_H);
    fCtx.closePath();
    fCtx.fill();
    fCtx.restore();

    // Subtle slatted architectural paneling on left
    fCtx.fillStyle = 'rgba(18, 15, 14, 0.32)';
    for (let i = 0; i < 8; i++) {
      fCtx.fillRect(42 + i * 26 + swayX * 0.15, 0, 10, SIM_H);
    }

    // Soft studio key-light rim behind subject
    const cx = SIM_W * 0.5 + swayX;
    const cy = SIM_H * 0.54 + swayY;
    const halo = fCtx.createRadialGradient(cx, cy - 30, 30, cx, cy, 290);
    halo.addColorStop(0, 'rgba(255, 212, 174, 0.28)');
    halo.addColorStop(0.55, 'rgba(218, 146, 112, 0.08)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    fCtx.fillStyle = halo;
    fCtx.fillRect(0, 0, SIM_W, SIM_H);

    // Subtle floating accent plant/shelf silhouette on right
    fCtx.fillStyle = 'rgba(24, 22, 20, 0.65)';
    fCtx.fillRect(SIM_W - 210 + swayX * 0.25, 195, 220, 10);
    fCtx.fillStyle = 'rgba(58, 86, 68, 0.55)';
    fCtx.beginPath();
    fCtx.ellipse(SIM_W - 140 + swayX * 0.25, 170, 26, 46, -0.35 + Math.sin(s * 0.8) * 0.04, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.fillStyle = 'rgba(72, 104, 82, 0.45)';
    fCtx.beginPath();
    fCtx.ellipse(SIM_W - 108 + swayX * 0.25, 178, 20, 38, 0.3 + Math.sin(s * 0.9) * 0.04, 0, Math.PI * 2);
    fCtx.fill();

    // Stylized clean silhouette portrait bust (subtle motion breathing)
    const breathe = Math.sin(s * 1.4) * 3;
    const headX = cx;
    const headY = SIM_H * 0.43 + breathe * 0.6;

    // Shoulders
    const coatGrad = fCtx.createLinearGradient(cx - 160, SIM_H * 0.58, cx + 160, SIM_H);
    coatGrad.addColorStop(0, '#2a2e35');
    coatGrad.addColorStop(0.5, '#191c21');
    coatGrad.addColorStop(1, '#101215');
    fCtx.fillStyle = coatGrad;
    fCtx.beginPath();
    fCtx.ellipse(cx, SIM_H * 0.98 + breathe, 185, 205, 0, Math.PI, 0, false);
    fCtx.fill();

    // Shoulder warm rim highlight
    fCtx.strokeStyle = 'rgba(255, 214, 176, 0.36)';
    fCtx.lineWidth = 3;
    fCtx.beginPath();
    fCtx.ellipse(cx, SIM_H * 0.98 + breathe, 184, 204, 0, Math.PI * 1.08, Math.PI * 1.45, false);
    fCtx.stroke();

    // Neck
    fCtx.fillStyle = '#a37a64';
    fCtx.fillRect(headX - 24, headY + 50, 48, 62);

    // Head with soft portrait shading
    const skinGrad = fCtx.createRadialGradient(headX - 22, headY - 18, 12, headX, headY, 88);
    skinGrad.addColorStop(0, '#dfc0a8');
    skinGrad.addColorStop(0.55, '#b88c72');
    skinGrad.addColorStop(1, '#6f4e3f');
    fCtx.fillStyle = skinGrad;
    fCtx.beginPath();
    fCtx.ellipse(headX, headY, 64, 79, 0, 0, Math.PI * 2);
    fCtx.fill();

    // Hair cap silhouette
    fCtx.fillStyle = '#1b1716';
    fCtx.beginPath();
    fCtx.ellipse(headX, headY - 22, 68, 58, 0, Math.PI * 0.92, Math.PI * 2.08);
    fCtx.fill();
    fCtx.beginPath();
    fCtx.ellipse(headX + 54, headY - 16, 16, 36, 0.15, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.beginPath();
    fCtx.ellipse(headX - 54, headY - 16, 16, 36, -0.15, 0, Math.PI * 2);
    fCtx.fill();

    // Gentle key-light catch on cheekbone & subtle collar
    fCtx.fillStyle = 'rgba(255, 224, 198, 0.12)';
    fCtx.beginPath();
    fCtx.arc(headX - 22, headY - 8, 22, 0, Math.PI * 2);
    fCtx.fill();

    // Soft floating foreground studio light dust motes
    for (let i = 0; i < 10; i++) {
      const mx = ((seeded(i + 21) * SIM_W) + Math.sin(s * 0.4 + i) * 35);
      const my = ((seeded(i + 41) * SIM_H) - s * 10) % SIM_H;
      const py = my < 0 ? my + SIM_H : my;
      const mr = 2 + seeded(i + 61) * 3.5;
      fCtx.fillStyle = 'rgba(255, 228, 192, 0.18)';
      fCtx.beginPath();
      fCtx.arc(mx, py, mr, 0, Math.PI * 2);
      fCtx.fill();
    }

    // Subtle soft cool fill vignette on edges
    const vig = fCtx.createRadialGradient(cx, SIM_H * 0.48, 160, cx, SIM_H * 0.5, 560);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(10,12,16,0.48)');
    fCtx.fillStyle = vig;
    fCtx.fillRect(0, 0, SIM_W, SIM_H);

    fCtx.restore();
  }

  return {
    frontCanvas,
    backCanvas,
    drawFrame(timeMs: number) {
      drawBackScene(timeMs);
      drawFrontScene(timeMs);
    },
    dispose() {
      frontCanvas.width = 0;
      frontCanvas.height = 0;
      backCanvas.width = 0;
      backCanvas.height = 0;
    },
  };
}
