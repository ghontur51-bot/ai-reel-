import type { VideoScene, VideoScript, VisualMotif } from '../types/workflow';
import { drawBengaliCartoonFrame } from './bengaliCartoonRenderer';

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const clamped = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(clamped - 1, 3) + c1 * Math.pow(clamped - 1, 2);
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: VisualMotif,
  cx: number,
  cy: number,
  sceneTime: number,
  sceneProgress: number,
  scene: VideoScene
) {
  const { accent, ink, secondary } = scene.theme;
  ctx.save();
  ctx.translate(cx, cy);

  if (motif === 'kinetic-burst') {
    for (let i = 0; i < 4; i++) {
      const phase = ((sceneTime * 0.65 + i * 0.25) % 1);
      const radius = 50 + phase * 175;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = i % 2 === 0 ? accent : secondary;
      ctx.globalAlpha = (1 - phase) * 0.55;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.rotate(sceneTime * 0.45);
    for (let j = 0; j < 8; j++) {
      ctx.save();
      ctx.rotate((j * Math.PI) / 4);
      ctx.fillStyle = j % 2 === 0 ? accent : secondary;
      drawRoundedRect(ctx, -6, -118, 12, 34, 6);
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 56 * easeOutBack(Math.min(1, sceneProgress * 3)), 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
  } else if (motif === 'neural-nodes') {
    const nodes = [
      { x: 0, y: -110 },
      { x: 115, y: -35 },
      { x: 80, y: 95 },
      { x: -80, y: 95 },
      { x: -115, y: -35 },
      { x: 0, y: 5 },
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 0],
      [5, 0], [5, 1], [5, 2], [5, 3], [5, 4],
    ];
    const pop = easeOutCubic(Math.min(1, sceneProgress * 2.5));

    ctx.lineWidth = 2.5;
    for (let e = 0; e < edges.length; e++) {
      const [aIdx, bIdx] = edges[e];
      const a = nodes[aIdx];
      const b = nodes[bIdx];
      ctx.beginPath();
      ctx.moveTo(a.x * pop, a.y * pop);
      ctx.lineTo(b.x * pop, b.y * pop);
      ctx.strokeStyle = secondary;
      ctx.globalAlpha = 0.45;
      ctx.stroke();

      const pulseT = (sceneTime * 0.9 + e * 0.17) % 1;
      const px = (a.x + (b.x - a.x) * pulseT) * pop;
      const py = (a.y + (b.y - a.y) * pulseT) * pop;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.95;
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    for (let n = 0; n < nodes.length; n++) {
      const node = nodes[n];
      const isCenter = n === 5;
      const pulse = 1 + Math.sin(sceneTime * 4 + n) * 0.08;
      ctx.beginPath();
      ctx.arc(node.x * pop, node.y * pop, (isCenter ? 28 : 16) * pulse, 0, Math.PI * 2);
      ctx.fillStyle = isCenter ? accent : ink;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = isCenter ? ink : accent;
      ctx.stroke();
    }
  } else if (motif === 'trend-chart') {
    const w = 360;
    const h = 210;
    const left = -w / 2;
    const top = -h / 2;

    ctx.strokeStyle = secondary;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.5;
    for (let g = 0; g <= 4; g++) {
      const gy = top + (h / 4) * g;
      ctx.beginPath();
      ctx.moveTo(left, gy);
      ctx.lineTo(left + w, gy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const pts = [
      { x: left + 10, y: top + h - 25 },
      { x: left + 85, y: top + h - 55 },
      { x: left + 165, y: top + h - 42 },
      { x: left + 245, y: top + h - 125 },
      { x: left + 340, y: top + 18 },
    ];

    const drawT = easeOutCubic(Math.min(1, sceneProgress * 1.9));
    const maxVisible = drawT * (pts.length - 1);

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      if (i <= maxVisible) {
        ctx.lineTo(pts[i].x, pts[i].y);
      } else if (i - 1 < maxVisible) {
        const frac = maxVisible - (i - 1);
        ctx.lineTo(
          pts[i - 1].x + (pts[i].x - pts[i - 1].x) * frac,
          pts[i - 1].y + (pts[i].y - pts[i - 1].y) * frac
        );
      }
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    for (let i = 0; i < pts.length; i++) {
      if (i <= maxVisible + 0.05) {
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, i === pts.length - 1 ? 13 : 8, 0, Math.PI * 2);
        ctx.fillStyle = i === pts.length - 1 ? ink : accent;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = accent;
        ctx.stroke();
      }
    }
  } else if (motif === 'terminal-card') {
    const scale = easeOutBack(Math.min(1, sceneProgress * 2.8));
    ctx.scale(scale, scale);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.1;
    drawRoundedRect(ctx, -180, -108, 370, 226, 22);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0B1220';
    drawRoundedRect(ctx, -185, -115, 370, 226, 22);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accent;
    ctx.stroke();

    const dots = ['#EF4444', '#F59E0B', '#10B981'];
    dots.forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(-152 + i * 22, -85, 6, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    const barWidths = [220, 175, 260, 140];
    barWidths.forEach((bw, idx) => {
      const reveal = easeOutCubic(Math.min(1, Math.max(0, sceneProgress * 3 - idx * 0.35)));
      ctx.fillStyle = idx === 2 ? accent : '#334155';
      drawRoundedRect(ctx, -152, -45 + idx * 34, bw * reveal, 16, 8);
      ctx.fill();
    });

    if (Math.floor(sceneTime * 3) % 2 === 0) {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, 2, 57, 14, 18, 3);
      ctx.fill();
    }
  } else if (motif === 'versus-split') {
    const slide = easeOutBack(Math.min(1, sceneProgress * 2.5));
    ctx.globalAlpha = slide;

    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.22;
    drawRoundedRect(ctx, -195 * slide, -95, 165, 190, 20);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, -195 * slide, -95, 165, 190, 20);
    ctx.stroke();

    ctx.fillStyle = accent;
    drawRoundedRect(ctx, 30 * slide, -95, 165, 190, 20);
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.font = '700 22px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BEFORE', -112 * slide, -15);
    ctx.fillText('NOW', 112 * slide, -15);

    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText('SLOW', -112 * slide, 24);
    ctx.fillText('INSTANT', 112 * slide, 24);

    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.font = '800 20px "Outfit", sans-serif';
    ctx.fillText('VS', 0, 7);
  } else if (motif === 'orbital-badges') {
    for (let r = 1; r <= 2; r++) {
      ctx.beginPath();
      ctx.setLineDash([8, 10]);
      ctx.arc(0, 0, r * 72, 0, Math.PI * 2);
      ctx.strokeStyle = secondary;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    for (let s = 0; s < 3; s++) {
      const ang = sceneTime * 1.4 + (s * Math.PI * 2) / 3;
      const dist = s % 2 === 0 ? 144 : 72;
      const sx = Math.cos(ang) * dist;
      const sy = Math.sin(ang) * dist;
      ctx.beginPath();
      ctx.arc(sx, sy, 16, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = accent;
      ctx.stroke();
    }
  } else if (motif === 'culinary-prep') {
    // Wooden chopping board + animated chef knife + diced veggies + ingredient chips
    const pop = easeOutBack(Math.min(1, sceneProgress * 2.5));
    ctx.scale(0.9 + 0.1 * pop, 0.9 + 0.1 * pop);

    // Chopping board
    ctx.fillStyle = '#92400E';
    ctx.strokeStyle = '#1E1B18';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -165, -48, 330, 155, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#B45309';
    drawRoundedRect(ctx, -150, -35, 300, 128, 16);
    ctx.fill();

    // Board handle hole
    ctx.fillStyle = scene.theme.bg;
    ctx.beginPath();
    ctx.arc(-125, 28, 11, 0, Math.PI * 2);
    ctx.fill();

    // Colorful chopped veggies / garlic blocks
    const vegColors = ['#22C55E', '#EF4444', '#FDE047', '#FB923C', '#FAF7F2'];
    for (let v = 0; v < 8; v++) {
      const vx = -68 + (v % 4) * 44;
      const vy = 4 + Math.floor(v / 4) * 34 + Math.sin(sceneTime * 4 + v) * 2;
      ctx.fillStyle = vegColors[v % vegColors.length];
      drawRoundedRect(ctx, vx, vy, 22, 16, 4);
      ctx.fill();
      ctx.stroke();
    }

    // Animated slicing chef knife
    const chopCycle = Math.abs(Math.sin(sceneTime * 5.2));
    ctx.save();
    ctx.translate(22, -32 - chopCycle * 28);
    ctx.rotate(-0.18 + chopCycle * 0.16);
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(-88, -14);
    ctx.lineTo(44, -14);
    ctx.quadraticCurveTo(68, 18, -88, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wooden handle
    ctx.fillStyle = '#1C1917';
    drawRoundedRect(ctx, -138, -14, 52, 18, 6);
    ctx.fill();
    ctx.restore();

    // Orbiting ingredient chips
    const ingredients = scene.recipeStep?.ingredients?.slice(0, 3) || [];
    ingredients.forEach((ing, i) => {
      const chipX = -125 + i * 125;
      const chipY = -98 + Math.sin(sceneTime * 2.5 + i) * 5;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      const cw = Math.min(130, ctx.measureText(ing.toUpperCase()).width + 22);
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, chipX - cw / 2, chipY - 15, cw, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#1C1917';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ing.toUpperCase(), chipX, chipY + 1);
    });
  } else if (motif === 'culinary-simmer') {
    // Skillet pan over glowing flame rings + sizzling bubbles + rising steam
    ctx.strokeStyle = '#1E1B18';
    ctx.lineWidth = 3;

    // Burner flame pulses beneath pan
    for (let f = -2; f <= 2; f++) {
      const flameH = 22 + Math.sin(sceneTime * 11 + f) * 7;
      ctx.fillStyle = f % 2 === 0 ? '#F97316' : '#FACC15';
      ctx.beginPath();
      ctx.moveTo(f * 36 - 14, 86);
      ctx.quadraticCurveTo(f * 36, 86 - flameH, f * 36 + 14, 86);
      ctx.closePath();
      ctx.fill();
    }

    // Skillet handle + pan body
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, 118, 6, 102, 22, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(-140, -6);
    ctx.lineTo(132, -6);
    ctx.lineTo(108, 64);
    ctx.lineTo(-116, 64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sizzling golden sauce surface & bubbles
    ctx.fillStyle = '#EA580C';
    drawRoundedRect(ctx, -124, -14, 240, 16, 8);
    ctx.fill();

    for (let b = 0; b < 6; b++) {
      const rise = ((sceneTime * 42 + b * 17) % 58);
      const bx = -90 + b * 36;
      const by = -18 - rise;
      ctx.fillStyle = b % 2 === 0 ? '#FDE047' : '#FB923C';
      ctx.globalAlpha = 1 - rise / 64;
      ctx.beginPath();
      ctx.arc(bx, by, 5 + (b % 3) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Steam ribbons
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 3;
    for (let s = -1; s <= 1; s++) {
      const drift = (sceneTime * 30 + s * 18) % 55;
      ctx.beginPath();
      ctx.moveTo(s * 54, -36 - drift);
      ctx.quadraticCurveTo(s * 54 - 16, -64 - drift, s * 54 + 12, -88 - drift);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (scene.recipeStep?.tempOrTime) {
      ctx.font = '700 16px "JetBrains Mono", monospace';
      const label = scene.recipeStep.tempOrTime.toUpperCase();
      const tw = Math.min(260, ctx.measureText(label).width + 28);
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, -tw / 2, -126, tw, 32, 16);
      ctx.fill();
      ctx.fillStyle = '#1C1917';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -109);
    }
  } else if (motif === 'culinary-plate') {
    // Ceramic plate + plated hero dish + radiant flavor bursts
    const pop = easeOutBack(Math.min(1, sceneProgress * 2.6));
    ctx.scale(pop, pop);

    // Radiant sparkle rays
    for (let r = 0; r < 8; r++) {
      const ang = sceneTime * 0.45 + (r * Math.PI) / 4;
      ctx.strokeStyle = r % 2 === 0 ? accent : secondary;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 124, Math.sin(ang) * 124);
      ctx.lineTo(Math.cos(ang) * 150, Math.sin(ang) * 150);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Plate outer & inner rim
    ctx.fillStyle = '#FAF7F2';
    ctx.strokeStyle = '#1E1B18';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 8, 108, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 8, 82, 0, Math.PI * 2);
    ctx.stroke();

    // Gourmet dish mound + garnish
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(0, 10, 62, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E1B18';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Sauce swirl & herb dots
    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 10, 26, 0, Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#22C55E';
    [
      { x: -24, y: -6 },
      { x: 22, y: 12 },
      { x: -6, y: 26 },
    ].forEach((dot) => {
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // alert-pulse
    const pulse = (Math.sin(sceneTime * 5) + 1) * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, 88 + pulse * 30, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(86, 66);
    ctx.lineTo(-86, 66);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.font = '800 58px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 42);
  }

  ctx.restore();
}

export function drawVideoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  script: VideoScript,
  elapsedSec: number,
  totalDurationSec: number,
  audioAmplitude = 0.45
): { activeSceneIndex: number } {
  const scenes = script.scenes;
  if (!scenes.length) return { activeSceneIndex: 0 };

  const durations =
    script.sceneDurationsSec && script.sceneDurationsSec.length === scenes.length
      ? script.sceneDurationsSec
      : scenes.map((s) => s.durationSec);
  const rawTotal = durations.reduce((sum, d) => sum + d, 0) || 1;
  const scaleFactor = totalDurationSec / rawTotal;

  let acc = 0;
  let activeIdx = scenes.length - 1;
  let sceneElapsed = 0;
  let sceneDuration = durations[activeIdx] * scaleFactor;

  for (let i = 0; i < scenes.length; i++) {
    const dur = durations[i] * scaleFactor;
    if (elapsedSec < acc + dur || i === scenes.length - 1) {
      activeIdx = i;
      sceneElapsed = Math.max(0, elapsedSec - acc);
      sceneDuration = Math.max(0.1, dur);
      break;
    }
    acc += dur;
  }

  const scene = scenes[activeIdx];
  if (
    script.storyMode === 'bengali-cartoon' ||
    script.storyMode === 'madhyamik-imp' ||
    scene.visualMotif === 'cartoon-story' ||
    scene.visualMotif === 'exam-board' ||
    scene.visualMotif === 'question-reveal'
  ) {
    drawBengaliCartoonFrame({
      ctx,
      width,
      height,
      script,
      scene,
      activeIdx,
      sceneElapsed,
      sceneDuration,
      elapsedSec,
      totalDurationSec,
      audioAmplitude,
    });
    return { activeSceneIndex: activeIdx };
  }

  const sceneProgress = Math.min(1, sceneElapsed / sceneDuration);
  const { bg, accent, ink, secondary } = scene.theme;

  // 1. Background Fill + Subtle Radial Glow
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.32,
    30,
    width * 0.5,
    height * 0.32,
    width * 0.78
  );
  glow.addColorStop(0, accent + '30');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle animated geometric dot grid
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.06;
  const gridStep = 44;
  const driftY = (elapsedSec * 14) % gridStep;
  for (let gx = 22; gx < width; gx += gridStep) {
    for (let gy = -gridStep + driftY; gy < height; gy += gridStep) {
      ctx.fillRect(gx, gy, 2.5, 2.5);
    }
  }
  ctx.globalAlpha = 1;

  // 2. Top Story Segment Progress Bars
  const padX = 36;
  const topBarY = 38;
  const gap = 8;
  const segW = (width - padX * 2 - gap * (scenes.length - 1)) / scenes.length;
  for (let i = 0; i < scenes.length; i++) {
    const sx = padX + i * (segW + gap);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.2;
    drawRoundedRect(ctx, sx, topBarY, segW, 6, 3);
    ctx.fill();

    let fillFrac = 0;
    if (i < activeIdx) fillFrac = 1;
    else if (i === activeIdx) fillFrac = sceneProgress;

    if (fillFrac > 0) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, sx, topBarY, segW * fillFrac, 6, 3);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 3. Kicker & Scene Index
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  const badgeText = (scene.captionBadge || scene.label).toUpperCase();
  const badgeWidth = Math.min(340, ctx.measureText(badgeText).width + 36);
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, padX, 72, badgeWidth, 40, 10);
  ctx.fill();

  ctx.fillStyle = bg;
  ctx.textAlign = 'left';
  ctx.fillText(badgeText, padX + 18, 93);

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.65;
  ctx.textAlign = 'right';
  ctx.fillText(`0${activeIdx + 1} / 0${scenes.length}`, width - padX, 93);
  ctx.globalAlpha = 1;

  // 4. Centerpiece 2D Animated Vector Motif
  drawMotif(
    ctx,
    scene.visualMotif,
    width / 2,
    height * 0.29,
    elapsedSec,
    sceneProgress,
    scene
  );

  // 5. Stat Callout Tag
  if (scene.statCallout) {
    const statSlide = easeOutBack(Math.min(1, sceneProgress * 2.6));
    ctx.save();
    ctx.translate(width / 2, height * 0.455 + (1 - statSlide) * 18);
    ctx.globalAlpha = Math.min(1, sceneProgress * 4);
    ctx.font = '700 22px "JetBrains Mono", monospace';
    const statStr = scene.statCallout.toUpperCase();
    const sw = Math.min(width - 96, ctx.measureText(statStr).width + 44);
    ctx.fillStyle = ink;
    drawRoundedRect(ctx, -sw / 2, -23, sw, 46, 12);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(statStr, 0, 1);
    ctx.restore();
  }

  // 6. Bold Kinetic Typography Block
  const words = scene.headlineWords.length
    ? scene.headlineWords
    : scene.label.split(' ');
  const highlightLower = (scene.highlightWord || '').toLowerCase();

  ctx.font = '800 56px "Outfit", sans-serif';
  const maxLineWidth = width - 88;
  const lines: Array<Array<{ word: string; isHighlight: boolean; globalIdx: number }>> = [];
  let currentLine: Array<{ word: string; isHighlight: boolean; globalIdx: number }> = [];
  let currentW = 0;

  words.forEach((rawWord, idx) => {
    const word = rawWord.toUpperCase();
    const wWidth = ctx.measureText(word + '  ').width;
    const isHighlight =
      highlightLower.length > 0 &&
      word.toLowerCase().replace(/[^a-z0-9]/g, '') ===
        highlightLower.replace(/[^a-z0-9]/g, '');

    if (currentW + wWidth > maxLineWidth && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = [{ word, isHighlight, globalIdx: idx }];
      currentW = wWidth;
    } else {
      currentLine.push({ word, isHighlight, globalIdx: idx });
      currentW += wWidth;
    }
  });
  if (currentLine.length > 0) lines.push(currentLine);

  const lineHeight = 76;
  const blockStartY = height * 0.56;

  lines.forEach((line, lIdx) => {
    const totalLineW = line.reduce(
      (sum, item) => sum + ctx.measureText(item.word).width + 26,
      -26
    );
    let cursorX = (width - totalLineW) / 2;
    const lineY = blockStartY + lIdx * lineHeight;

    line.forEach((item) => {
      const wordW = ctx.measureText(item.word).width;
      const delay = item.globalIdx * 0.08;
      const localT = Math.max(0, Math.min(1, (sceneElapsed - delay) / 0.28));
      const pop = easeOutBack(localT);

      ctx.save();
      ctx.translate(cursorX + wordW / 2, lineY);
      ctx.scale(0.82 + 0.18 * pop, 0.82 + 0.18 * pop);
      ctx.globalAlpha = Math.min(1, localT * 2);

      if (item.isHighlight) {
        ctx.fillStyle = accent;
        drawRoundedRect(ctx, -wordW / 2 - 14, -34, wordW + 28, 66, 12);
        ctx.fill();
        ctx.fillStyle = bg;
      } else {
        ctx.fillStyle = ink;
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.word, 0, 2);
      ctx.restore();

      cursorX += wordW + 26;
    });
  });

  // 7. Synchronized Spoken Captions (Punchy Karaoke-style bottom panel)
  const spokenWords = scene.narration.trim().split(/\s+/).filter(Boolean);
  const currentWordIdx = Math.min(
    spokenWords.length - 1,
    Math.floor(sceneProgress * spokenWords.length)
  );
  const windowSize = 5;
  const chunkIdx = Math.floor(Math.max(0, currentWordIdx) / windowSize);
  const chunkWords = spokenWords.slice(
    chunkIdx * windowSize,
    chunkIdx * windowSize + windowSize
  );

  const captionBoxY = height - 220;
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.12;
  drawRoundedRect(ctx, 42, captionBoxY, width - 84, 118, 20);
  ctx.fill();
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 42, captionBoxY, width - 84, 118, 20);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
  const captionStr = chunkWords.join(' ');
  const capWordsArr = chunkWords;
  const activeInChunk = currentWordIdx - chunkIdx * windowSize;

  // Render caption centered in up to 2 rows
  const capMaxW = width - 130;
  const capRows: Array<Array<{ text: string; active: boolean }>> = [[]];
  let capW = 0;
  capWordsArr.forEach((w, idx) => {
    const ww = ctx.measureText(w + '  ').width;
    if (capW + ww > capMaxW && capRows[capRows.length - 1].length > 0) {
      capRows.push([]);
      capW = 0;
    }
    capRows[capRows.length - 1].push({ text: w, active: idx === activeInChunk });
    capW += ww;
  });

  capRows.slice(0, 2).forEach((row, rIdx) => {
    const gapW = ctx.measureText(' ').width + 6;
    const rowW =
      row.reduce((sum, r) => sum + ctx.measureText(r.text).width, 0) +
      Math.max(0, row.length - 1) * gapW;
    let rx = (width - rowW) / 2;
    const ry = captionBoxY + (capRows.length === 1 ? 58 : 38 + rIdx * 42);
    row.forEach((token) => {
      const tw = ctx.measureText(token.text).width;
      if (token.active) {
        ctx.fillStyle = accent;
        drawRoundedRect(ctx, rx - 8, ry - 18, tw + 16, 36, 9);
        ctx.fill();
        ctx.fillStyle = bg;
      } else {
        ctx.fillStyle = ink;
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(token.text, rx, ry);
      rx += tw + gapW;
    });
  });

  // 8. Reactive Audio Waveform Strip at Bottom
  const bars = 24;
  const barW = 10;
  const barGap = 12;
  const waveStartX = (width - (bars * barW + (bars - 1) * barGap)) / 2;
  const waveBaseY = height - 62;

  for (let b = 0; b < bars; b++) {
    const wave =
      0.25 +
      0.75 *
        Math.abs(Math.sin(elapsedSec * 9 + b * 0.55)) *
        (0.45 + audioAmplitude * 0.85);
    const bh = 8 + wave * 28;
    ctx.fillStyle = b % 3 === 0 ? accent : secondary;
    ctx.globalAlpha = 0.85;
    drawRoundedRect(
      ctx,
      waveStartX + b * (barW + barGap),
      waveBaseY - bh / 2,
      barW,
      bh,
      5
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Keep captionStr referenced cleanly
  void captionStr;
  return { activeSceneIndex: activeIdx };
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export interface RenderedVideoOutput {
  videoBlob: Blob;
  wavBlob: Blob;
  durationSec: number;
}

export async function renderScriptToVideo(params: {
  canvas: HTMLCanvasElement;
  script: VideoScript;
  audioBase64: string;
  mutePreview?: boolean;
  audioContext?: AudioContext;
  signal?: AbortSignal;
  onProgress?: (progress: number, elapsedSec: number, totalSec: number) => void;
}): Promise<RenderedVideoOutput> {
  const {
    canvas,
    script,
    audioBase64,
    mutePreview = false,
    audioContext,
    signal,
    onProgress,
  } = params;
  if (signal?.aborted) {
    throw new DOMException('Workflow cancelled.', 'AbortError');
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context.');
  }
  if (document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready.catch(() => {}),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
    ]);
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = audioContext ?? new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await Promise.race([
      audioCtx.resume().catch(() => {}),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1000)),
    ]);
  }

  const rawAudioBuffer = base64ToArrayBuffer(audioBase64);
  const wavBlob = new Blob([rawAudioBuffer], { type: 'audio/wav' });
  const decodedAudio = await audioCtx.decodeAudioData(rawAudioBuffer.slice(0));
  const totalDurationSec = Math.max(4, decodedAudio.duration + 0.45);

  const destination = audioCtx.createMediaStreamDestination();
  const source = audioCtx.createBufferSource();
  source.buffer = decodedAudio;

  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  const freqData = new Uint8Array(analyser.frequencyBinCount);

  const monitorGain = audioCtx.createGain();
  monitorGain.gain.value = mutePreview ? 0 : 0.75;

  source.connect(analyser);
  analyser.connect(destination);
  analyser.connect(monitorGain);
  monitorGain.connect(audioCtx.destination);

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ]);

  const preferredMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const chosenMime =
    preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';

  const recorder = chosenMime
    ? new MediaRecorder(combinedStream, {
        mimeType: chosenMime,
        videoBitsPerSecond: 3_500_000,
      })
    : new MediaRecorder(combinedStream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return await new Promise<RenderedVideoOutput>((resolve, reject) => {
    let rafId = 0;
    let timerId: number | undefined;
    let finished = false;
    const startPerf = performance.now();

    const onAbort = () => {
      if (!finished) {
        finished = true;
        cleanup();
        if (recorder.state === 'recording') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
        reject(new DOMException('Workflow cancelled.', 'AbortError'));
      }
    };

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      if (timerId !== undefined) window.clearInterval(timerId);
      signal?.removeEventListener('abort', onAbort);
      try {
        source.stop();
      } catch {
        // ignore if not started or already ended
      }
      source.disconnect();
      analyser.disconnect();
      monitorGain.disconnect();
      audioCtx.close().catch(() => {});
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      if (!finished) {
        finished = true;
        cleanup();
        reject(new Error('Browser video recorder encountered an error.'));
      }
    };

    recorder.onstop = () => {
      if (!finished) {
        finished = true;
        cleanup();
        const videoBlob = new Blob(chunks, {
          type: chosenMime || 'video/webm',
        });
        resolve({
          videoBlob,
          wavBlob,
          durationSec: totalDurationSec,
        });
      }
    };

    const tick = () => {
      if (finished) return;
      const elapsedSec = (performance.now() - startPerf) / 1000;
      analyser.getByteFrequencyData(freqData);
      let avg = 0;
      for (let i = 0; i < freqData.length; i++) avg += freqData[i];
      const amp = freqData.length ? avg / (freqData.length * 255) : 0.4;

      drawVideoFrame(
        ctx,
        canvas.width,
        canvas.height,
        script,
        elapsedSec,
        totalDurationSec,
        amp
      );

      const pct = Math.min(100, (elapsedSec / totalDurationSec) * 100);
      onProgress?.(pct, elapsedSec, totalDurationSec);

      if (elapsedSec >= totalDurationSec) {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    recorder.start(250);
    source.start(0);
    rafId = requestAnimationFrame(tick);
    timerId = window.setInterval(() => {
      const elapsedSec = (performance.now() - startPerf) / 1000;
      if (elapsedSec >= totalDurationSec + 0.1 && recorder.state === 'recording') {
        recorder.stop();
      }
    }, 200);
  });
}
