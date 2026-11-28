import type {
  CartoonAction,
  CartoonCamera,
  CartoonEmotion,
  CartoonEnvironment,
  CartoonProp,
  CartoonSceneDirection,
  StoryCharacter,
  VideoScene,
  VideoScript,
} from '../types/workflow';

const BENGALI_FONT = '"Noto Sans Bengali", "Hind Siliguri", sans-serif';
const BENGALI_DISPLAY = '"Hind Siliguri", "Noto Sans Bengali", sans-serif';
const UI_MONO = '"JetBrains Mono", monospace';
const INK = '#1E1B18';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const c = clamp(t, 0, 1);
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function roundRect(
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

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    } else {
      current = candidate;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawSubtlePaperTexture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  darkMode: boolean
) {
  ctx.save();
  ctx.fillStyle = darkMode ? '#FFFFFF' : '#1E1B18';
  ctx.globalAlpha = darkMode ? 0.035 : 0.035;
  const step = 28;
  for (let x = 14; x < w; x += step) {
    for (let y = 14; y < h; y += step) {
      if ((x + y) % 56 === 0) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  ctx.restore();
}

function drawCartoonEnvironment(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  env: CartoonEnvironment,
  elapsedSec: number,
  sceneProgress: number,
  scene: VideoScene,
  script: VideoScript
) {
  const dir = scene.cartoon;

  if (env === 'night-study') {
    // Late-night study room with starry window, glowing desk lamp, book stack & floating '?'
    ctx.fillStyle = scene.theme.bg || '#182235';
    ctx.fillRect(0, 0, w, h);
    drawSubtlePaperTexture(ctx, w, h, true);

    // Night window on top-left
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3;
    roundRect(ctx, 56, 155, 190, 210, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(195, 210, 24, 0, Math.PI * 2);
    ctx.fill();
    // Window crossbars
    ctx.beginPath();
    ctx.moveTo(151, 155);
    ctx.lineTo(151, 365);
    ctx.moveTo(56, 260);
    ctx.lineTo(246, 260);
    ctx.stroke();

    // Desk lamp + warm cone on right
    const lampCone = ctx.createRadialGradient(545, 290, 20, 480, 620, 360);
    lampCone.addColorStop(0, 'rgba(251, 191, 36, 0.36)');
    lampCone.addColorStop(1, 'transparent');
    ctx.fillStyle = lampCone;
    ctx.fillRect(140, 250, 560, 560);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(610, 740);
    ctx.lineTo(630, 430);
    ctx.lineTo(545, 310);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(500, 325);
    ctx.lineTo(590, 325);
    ctx.lineTo(565, 275);
    ctx.lineTo(525, 275);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Floating animated question marks showing exam tension
    ctx.font = `800 44px ${BENGALI_DISPLAY}`;
    ctx.textAlign = 'center';
    ['?', '?', '?'].forEach((q, qi) => {
      const qx = 135 + qi * 115;
      const qy = 435 + Math.sin(elapsedSec * 3.2 + qi * 1.4) * 14;
      ctx.fillStyle = qi === 1 ? '#F59E0B' : '#F8FAFC';
      ctx.globalAlpha = 0.75;
      ctx.fillText(q, qx, qy);
    });
    ctx.globalAlpha = 1;

    // Study desk + stacked books
    ctx.fillStyle = '#78350F';
    ctx.fillRect(0, 740, w, h - 740);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 740);
    ctx.lineTo(w, 740);
    ctx.stroke();

    const bookColors = ['#DC2626', '#2563EB', '#D97706'];
    bookColors.forEach((bc, bi) => {
      ctx.fillStyle = bc;
      roundRect(ctx, 70 + bi * 6, 702 - bi * 32, 130, 30, 5);
      ctx.fill();
      ctx.stroke();
    });
    return;
  }

  if (env === 'exam-analytics') {
    // Clean editorial data-board with animated 10-year WBBSE trend chart & 98% accuracy ring
    ctx.fillStyle = scene.theme.bg || '#E8DFD1';
    ctx.fillRect(0, 0, w, h);
    drawSubtlePaperTexture(ctx, w, h, false);

    // Floor
    ctx.fillStyle = '#C9B398';
    ctx.fillRect(0, 770, w, h - 770);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 770);
    ctx.lineTo(w, 770);
    ctx.stroke();

    // Large Analytics Board
    ctx.fillStyle = '#0F172A';
    roundRect(ctx, 44, 128, w - 88, 355, 22);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 24px ${BENGALI_DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.fillText('১০ বছরের বোর্ড প্রশ্ন বিশ্লেষণ', 74, 174);

    // Animated Bar Chart
    const bars = [0.45, 0.62, 0.58, 0.78, 0.86, 0.98];
    const years = ['২০১৮', '২০২০', '২০২২', '২০২৪', '২০২৫', '২০২৭'];
    const barReveal = easeOutCubic(Math.min(1, sceneProgress * 2.1));
    bars.forEach((val, bi) => {
      const bx = 82 + bi * 60;
      const maxH = 175;
      const bh = maxH * val * barReveal;
      const by = 415 - bh;
      ctx.fillStyle = bi === bars.length - 1 ? '#F59E0B' : '#38BDF8';
      roundRect(ctx, bx, by, 38, bh, 6);
      ctx.fill();
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 14px ${BENGALI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(years[bi], bx + 19, 442);
    });

    // Circular Accuracy Ring on Right of Board
    const prob = dir?.probabilityPct || 98;
    const ringX = w - 150;
    const ringY = 305;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(ringX, ringY, 64, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#22C55E';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(
      ringX,
      ringY,
      64,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * (prob / 100) * barReveal
    );
    ctx.stroke();

    ctx.fillStyle = '#FFFBEB';
    ctx.font = `800 28px ${BENGALI_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${prob}%`, ringX, ringY - 4);
    ctx.fillStyle = '#86EFAC';
    ctx.font = `600 16px ${BENGALI_FONT}`;
    ctx.fillText('কমন গ্যারান্টি', ringX, ringY + 24);
    return;
  }

  if (env === 'question-stage') {
    // High-contrast Question Reveal Stage using each scene's distinct theme palette
    const bgCol = scene.theme.bg || '#1E293B';
    const accentCol = scene.theme.accent || '#F59E0B';
    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, w, h);
    drawSubtlePaperTexture(ctx, w, h, true);

    const glow = ctx.createRadialGradient(w / 2, 390, 30, w / 2, 390, 440);
    glow.addColorStop(0, `${accentCol}40`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Animated rotating geometric burst behind question card
    ctx.save();
    ctx.translate(w / 2, 235);
    ctx.rotate(elapsedSec * 0.35);
    for (let r = 0; r < 10; r++) {
      ctx.save();
      ctx.rotate((r * Math.PI) / 5);
      ctx.fillStyle = accentCol;
      ctx.globalAlpha = 0.25;
      roundRect(ctx, -5, -108, 10, 28, 5);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Animated circular probability meter at top center
    const prob = dir?.probabilityPct || 97;
    const fillT = easeOutCubic(Math.min(1, sceneProgress * 2.2));
    ctx.save();
    ctx.translate(w / 2, 235);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = accentCol;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (prob / 100) * fillT);
    ctx.stroke();

    ctx.fillStyle = '#FFFBEB';
    ctx.font = `800 32px ${BENGALI_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${prob}%`, 0, -8);
    ctx.font = `700 16px ${BENGALI_FONT}`;
    ctx.fillStyle = accentCol;
    ctx.fillText('কমন', 0, 22);
    ctx.restore();

    // Subtle floor band for character silhouette
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(0, 825, w, h - 825);
    return;
  }

  if (env === 'moral-card') {
    const isExam = script.storyMode === 'madhyamik-imp';
    ctx.fillStyle = isExam ? '#1E1B2E' : '#2D1216';
    ctx.fillRect(0, 0, w, h);
    drawSubtlePaperTexture(ctx, w, h, true);

    const glow = ctx.createRadialGradient(w / 2, h * 0.42, 30, w / 2, h * 0.42, 420);
    glow.addColorStop(0, isExam ? 'rgba(245, 158, 11, 0.22)' : 'rgba(194, 65, 12, 0.28)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Editorial double frame
    ctx.strokeStyle = '#EBD9C1';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    roundRect(ctx, 42, 130, w - 84, h - 410, 26);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (isExam) {
      // Rich DM "PAPER" CTA graphic card for Madhyamik 2027
      const pulse = 1 + Math.sin(elapsedSec * 4.5) * 0.035;
      ctx.save();
      ctx.translate(w / 2, h * 0.36);
      ctx.scale(pulse, pulse);

      // Exam paper stack illustration
      ctx.fillStyle = '#F5ECD7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.save();
      ctx.rotate(-0.06);
      roundRect(ctx, -135, -155, 270, 310, 18);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#FFFBEB';
      roundRect(ctx, -130, -160, 270, 310, 18);
      ctx.fill();
      ctx.stroke();

      // Stamp header
      ctx.fillStyle = '#C2410C';
      roundRect(ctx, -95, -132, 200, 44, 10);
      ctx.fill();
      ctx.fillStyle = '#FFFBEB';
      ctx.font = `700 22px ${BENGALI_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('মাধ্যমিক ২০২৭', 5, -110);

      // Decorative answer lines
      ctx.fillStyle = '#CBD5E1';
      for (let i = 0; i < 4; i++) {
        roundRect(ctx, -92, -62 + i * 28, i === 3 ? 130 : 190, 10, 5);
        ctx.fill();
      }

      // Pulsing DM "PAPER" CTA button
      ctx.fillStyle = '#1E293B';
      roundRect(ctx, -110, 62, 230, 62, 14);
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#FBBF24';
      ctx.font = `800 28px ${BENGALI_DISPLAY}`;
      ctx.fillText('DM করো "PAPER"', 5, 94);
      ctx.restore();
    } else {
      // Illustrated open book / psychology card
      const pop = easeOutBack(Math.min(1, sceneProgress * 2.2));
      ctx.save();
      ctx.translate(w / 2, h * 0.36);
      ctx.scale(pop, pop);

      // Book shadow & cover
      ctx.fillStyle = '#17080A';
      roundRect(ctx, -172, -118, 344, 236, 18);
      ctx.fill();

      ctx.fillStyle = '#FAF3E7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      roundRect(ctx, -166, -124, 332, 226, 16);
      ctx.fill();
      ctx.stroke();

      // Center spine
      ctx.beginPath();
      ctx.moveTo(0, -124);
      ctx.lineTo(0, 102);
      ctx.strokeStyle = '#C8B8A2';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Left page emblem (scale / eye / heart)
      ctx.fillStyle = '#C2410C';
      ctx.beginPath();
      ctx.arc(-83, -38, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#FAF3E7';
      ctx.font = `800 28px ${BENGALI_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('শিক্ষা', -83, -36);

      // Right page text lines
      ctx.fillStyle = '#D6C7B2';
      for (let i = 0; i < 4; i++) {
        roundRect(ctx, 22, -78 + i * 24, i === 3 ? 85 : 118, 9, 4);
        ctx.fill();
      }

      // Moral Law Title banner below book
      const law = dir?.lawTitle || dir?.bookTitle || scene.statCallout || 'জীবনের শিক্ষা';
      ctx.fillStyle = '#F5ECD7';
      ctx.font = `700 32px ${BENGALI_DISPLAY}`;
      const lawLines = wrapLines(ctx, law, w - 140, 2);
      lawLines.forEach((line, i) => {
        ctx.fillText(line, 0, 165 + i * 44);
      });
      ctx.restore();
    }
    return;
  }

  if (env === 'night-pond' || env === 'night-street') {
    // Starry indigo sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, '#141B2D');
    sky.addColorStop(1, '#26334D');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Stars
    ctx.fillStyle = '#F8FAFC';
    for (let s = 0; s < 26; s++) {
      const sx = (s * 137 + 40) % w;
      const sy = 50 + ((s * 83) % 340);
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(elapsedSec * 2 + s));
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(sx, sy, s % 3 === 0 ? 2.5 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Moon
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(w - 130, 185, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (env === 'night-pond') {
      // Distant trees silhouette
      ctx.fillStyle = '#1B2823';
      ctx.beginPath();
      ctx.moveTo(0, 490);
      for (let x = 0; x <= w; x += 65) {
        ctx.quadraticCurveTo(x + 32, 410 - (x % 3) * 18, x + 65, 490);
      }
      ctx.lineTo(w, 550);
      ctx.lineTo(0, 550);
      ctx.closePath();
      ctx.fill();

      // Pond water
      ctx.fillStyle = '#1E3A4C';
      ctx.fillRect(0, 490, w, 260);
      // Animated water ripples
      ctx.strokeStyle = '#64748B';
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 2;
      for (let r = 0; r < 6; r++) {
        const rx = 80 + ((r * 110 + elapsedSec * 15) % (w - 160));
        const ry = 530 + r * 28;
        ctx.beginPath();
        ctx.moveTo(rx - 35, ry);
        ctx.lineTo(rx + 35, ry);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Muddy bank & stone ghat steps
      ctx.fillStyle = '#3E362E';
      ctx.fillRect(0, 720, w, h - 720);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 720);
      ctx.lineTo(w, 720);
      ctx.stroke();

      // Stone steps on left
      ctx.fillStyle = '#6E665C';
      for (let st = 0; st < 3; st++) {
        roundRect(ctx, 20, 675 + st * 26, 220 - st * 22, 26, 4);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Night street buildings with warm lit windows
      const buildings = [
        { x: 0, bw: 185, bh: 410, col: '#252B3B' },
        { x: 185, bw: 170, bh: 470, col: '#1F2433' },
        { x: 355, bw: 185, bh: 390, col: '#282F40' },
        { x: 540, bw: 180, bh: 440, col: '#1D2230' },
      ];
      buildings.forEach((b, bi) => {
        const by = 735 - b.bh;
        ctx.fillStyle = b.col;
        ctx.fillRect(b.x, by, b.bw, b.bh);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(b.x, by, b.bw, b.bh);

        for (let wy = by + 34; wy < 660; wy += 64) {
          for (let wx = b.x + 26; wx < b.x + b.bw - 34; wx += 52) {
            const lit = (wx + wy + bi) % 3 !== 0;
            ctx.fillStyle = lit ? '#FBBF24' : '#111827';
            ctx.fillRect(wx, wy, 26, 34);
          }
        }
      });

      // Streetlamp + glowing cone
      ctx.fillStyle = '#475569';
      ctx.fillRect(118, 360, 12, 375);
      ctx.beginPath();
      ctx.arc(124, 355, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#FDE68A';
      ctx.fill();

      const lampCone = ctx.createRadialGradient(124, 355, 10, 124, 620, 290);
      lampCone.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
      lampCone.addColorStop(1, 'transparent');
      ctx.fillStyle = lampCone;
      ctx.fillRect(0, 350, w, 450);

      // Road
      ctx.fillStyle = '#2B2D33';
      ctx.fillRect(0, 735, w, h - 735);
      ctx.fillStyle = '#94A3B8';
      for (let dx = 40; dx < w; dx += 110) {
        ctx.fillRect(dx, 830, 56, 8);
      }
    }
    return;
  }

  if (env === 'classroom-board') {
    // Warm cream classroom wall
    ctx.fillStyle = '#EFE6D5';
    ctx.fillRect(0, 0, w, h);
    drawSubtlePaperTexture(ctx, w, h, false);

    // Floor
    ctx.fillStyle = '#C9B398';
    ctx.fillRect(0, 760, w, h - 760);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 760);
    ctx.lineTo(w, 760);
    ctx.stroke();

    // Large Green Slate Chalkboard
    ctx.fillStyle = '#7C5338'; // Wooden frame
    roundRect(ctx, 48, 175, w - 96, 330, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E3F35'; // Chalkboard surface
    roundRect(ctx, 64, 191, w - 128, 298, 8);
    ctx.fill();
    ctx.stroke();

    // Chalk diagrams & Bengali notes on board
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 2.5;
    // Geometry triangle & circle diagram
    ctx.beginPath();
    ctx.moveTo(110, 415);
    ctx.lineTo(195, 295);
    ctx.lineTo(255, 415);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(560, 345, 52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 24px ${BENGALI_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText('মাধ্যমিক ২০২৭ · লক্ষ্য ৯০%+', w / 2, 240);

    ctx.fillStyle = '#FDE68A';
    ctx.font = `600 20px ${BENGALI_FONT}`;
    ctx.fillText('সবচেয়ে গুরুত্বপূর্ণ ৩টি প্রশ্ন', w / 2, 280);

    // Animated probability bar graphic inside board if question scene
    const prob = dir?.probabilityPct ?? 97;
    if (scene.visualMotif === 'question-reveal' || dir?.questionText) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      roundRect(ctx, 290, 325, 200, 72, 10);
      ctx.fill();
      ctx.fillStyle = '#FBBF24';
      ctx.font = `700 18px ${BENGALI_FONT}`;
      ctx.fillText(`${prob}% কমন সম্ভাবনা`, 390, 348);
      ctx.fillStyle = '#334155';
      roundRect(ctx, 310, 368, 160, 12, 6);
      ctx.fill();
      const fillFrac = easeOutCubic(Math.min(1, sceneProgress * 2.2)) * (prob / 100);
      ctx.fillStyle = '#22C55E';
      roundRect(ctx, 310, 368, 160 * fillFrac, 12, 6);
      ctx.fill();
    }

    // Wall clock
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(w - 115, 125, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w - 115, 125);
    ctx.lineTo(w - 115, 105);
    ctx.moveTo(w - 115, 125);
    ctx.lineTo(w - 100, 130);
    ctx.stroke();
    return;
  }

  // Warm muted earthy daytime/indoor environments
  const skyOrWall =
    env === 'tea-stall'
      ? '#DCE3DC'
      : env === 'office-room'
      ? '#E5DDD0'
      : env === 'alleyway'
      ? '#C8BFB2'
      : env === 'village-veranda'
      ? '#E7DAC7'
      : '#E8DFD1';

  ctx.fillStyle = skyOrWall;
  ctx.fillRect(0, 0, w, h);
  drawSubtlePaperTexture(ctx, w, h, false);

  // Ground / Floor
  ctx.fillStyle = env === 'office-room' ? '#B99E82' : '#BFA98E';
  ctx.fillRect(0, 740, w, h - 740);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 740);
  ctx.lineTo(w, 740);
  ctx.stroke();

  if (env === 'club-porch') {
    // Porch building facade & pillars
    ctx.fillStyle = '#D5C7B4';
    ctx.fillRect(40, 190, w - 80, 550);
    ctx.strokeRect(40, 190, w - 80, 550);

    // Doorway
    ctx.fillStyle = '#5C4332';
    ctx.fillRect(285, 390, 150, 350);
    ctx.strokeRect(285, 390, 150, 350);

    // Pillars
    ctx.fillStyle = '#EDE4D6';
    ctx.fillRect(72, 230, 56, 510);
    ctx.strokeRect(72, 230, 56, 510);
    ctx.fillRect(w - 128, 230, 56, 510);
    ctx.strokeRect(w - 128, 230, 56, 510);

    // Festive colorful triangular buntings
    const buntColors = ['#C2410C', '#D97706', '#2F6F6D', '#B91C1C'];
    ctx.beginPath();
    ctx.moveTo(40, 235);
    ctx.quadraticCurveTo(w / 2, 275, w - 40, 235);
    ctx.stroke();
    for (let i = 0; i < 11; i++) {
      const bx = 75 + i * 56;
      const by = 248 + Math.sin((i / 10) * Math.PI) * 14;
      ctx.fillStyle = buntColors[i % buntColors.length];
      ctx.beginPath();
      ctx.moveTo(bx - 16, by);
      ctx.lineTo(bx + 16, by);
      ctx.lineTo(bx, by + 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Signboard
    ctx.fillStyle = '#2A4D48';
    roundRect(ctx, 185, 155, 350, 62, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FAF3E7';
    ctx.font = `700 26px ${BENGALI_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('পাড়ার ক্লাব ও লাইব্রেরি', w / 2, 187);
  } else if (env === 'tea-stall') {
    // Striped red & cream awning
    const stripes = 8;
    const sw = (w - 80) / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#B91C1C' : '#FAF3E7';
      ctx.fillRect(40 + i * sw, 180, sw, 82);
      ctx.strokeRect(40 + i * sw, 180, sw, 82);
    }

    // Wooden counter & steaming tea kettle
    ctx.fillStyle = '#7C5338';
    ctx.fillRect(65, 580, 260, 160);
    ctx.strokeRect(65, 580, 260, 160);

    // Kettle
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(165, 555, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Rising steam curls
    ctx.strokeStyle = '#FFFFFF';
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 3;
    for (let st = 0; st < 2; st++) {
      const syOff = ((elapsedSec * 28 + st * 22) % 45);
      ctx.beginPath();
      ctx.moveTo(155 + st * 18, 525 - syOff);
      ctx.quadraticCurveTo(145 + st * 18, 505 - syOff, 162 + st * 18, 490 - syOff);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK;
  } else if (env === 'office-room') {
    // Barred green-shuttered window
    ctx.fillStyle = '#3F6251';
    ctx.fillRect(95, 220, 175, 220);
    ctx.strokeRect(95, 220, 175, 220);
    ctx.fillStyle = '#BFD6D8';
    ctx.fillRect(115, 240, 135, 180);
    ctx.strokeRect(115, 240, 135, 180);
    for (let bx = 145; bx <= 220; bx += 35) {
      ctx.beginPath();
      ctx.moveTo(bx, 240);
      ctx.lineTo(bx, 420);
      ctx.stroke();
    }

    // Wall clock
    ctx.fillStyle = '#FAF3E7';
    ctx.beginPath();
    ctx.arc(540, 250, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(540, 250);
    ctx.lineTo(540, 228);
    ctx.moveTo(540, 250);
    ctx.lineTo(558, 254);
    ctx.stroke();

    // Desk
    ctx.fillStyle = '#6E4730';
    ctx.fillRect(420, 585, 245, 155);
    ctx.strokeRect(420, 585, 245, 155);
  } else if (env === 'alleyway') {
    // Brick alleyway walls converging
    ctx.fillStyle = '#9D7B68';
    ctx.fillRect(0, 160, 145, 580);
    ctx.strokeRect(0, 160, 145, 580);
    ctx.fillRect(w - 145, 160, 145, 580);
    ctx.strokeRect(w - 145, 160, 145, 580);

    // Warm overhead hanging bulb
    ctx.beginPath();
    ctx.moveTo(w / 2, 120);
    ctx.lineTo(w / 2, 230);
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(w / 2, 242, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // village-veranda
    ctx.fillStyle = '#8B5E3C'; // Slanted tiled veranda roof
    ctx.beginPath();
    ctx.moveTo(0, 220);
    ctx.lineTo(w, 160);
    ctx.lineTo(w, 250);
    ctx.lineTo(0, 290);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wooden door
    ctx.fillStyle = '#6E4730';
    ctx.fillRect(280, 380, 160, 360);
    ctx.strokeRect(280, 380, 160, 360);

    // Clay pots on right
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.arc(585, 708, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: CartoonProp,
  hx: number,
  hy: number,
  facing: 1 | -1,
  elapsedSec: number
) {
  if (prop === 'none') return;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.scale(facing, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;

  if (prop === 'phone') {
    ctx.fillStyle = '#1E293B';
    roundRect(ctx, -8, -22, 16, 28, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-5, -18, 10, 18);
  } else if (prop === 'tea-cup') {
    ctx.fillStyle = '#C2410C';
    roundRect(ctx, -10, -10, 20, 22, 4);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'torch') {
    ctx.fillStyle = '#475569';
    roundRect(ctx, -6, -8, 28, 14, 4);
    ctx.fill();
    ctx.stroke();
    // Glowing flashlight cone
    const cone = ctx.createRadialGradient(24, 0, 4, 150, 0, 180);
    cone.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
    cone.addColorStop(1, 'transparent');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(22, -6);
    ctx.lineTo(240, -90);
    ctx.lineTo(240, 90);
    ctx.lineTo(22, 6);
    ctx.closePath();
    ctx.fill();
  } else if (prop === 'notebook' || prop === 'book') {
    ctx.fillStyle = prop === 'book' ? '#1D4ED8' : '#D97706';
    roundRect(ctx, -14, -18, 28, 36, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FAF3E7';
    ctx.fillRect(-10, -14, 20, 28);
  } else if (prop === 'milk-can') {
    ctx.fillStyle = '#CBD5E1';
    roundRect(ctx, -16, 0, 32, 44, 6);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'bag') {
    ctx.fillStyle = '#78350F';
    roundRect(ctx, -18, 0, 36, 36, 6);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'mic') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(-3, -10, 6, 24);
    ctx.beginPath();
    ctx.arc(0, -16, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.stroke();
  }
  void elapsedSec;
  ctx.restore();
}

function drawCartoonCharacter(
  ctx: CanvasRenderingContext2D,
  char: StoryCharacter,
  x: number,
  y: number,
  scale: number,
  facing: 1 | -1,
  action: CartoonAction,
  emotion: CartoonEmotion,
  prop: CartoonProp,
  isSpeaking: boolean,
  elapsedSec: number,
  audioAmplitude: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);

  if (action === 'collapse') {
    ctx.translate(0, -35);
    ctx.rotate(-Math.PI / 2.2);
  }

  const walkSwing = action === 'walk' ? Math.sin(elapsedSec * 7) * 14 : 0;
  const breathe = Math.sin(elapsedSec * 2.6) * 2.5;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Ground shadow
  ctx.fillStyle = 'rgba(30, 27, 24, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 48, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  const pantColor = char.outfitStyle === 'sari' ? char.outfitColor : '#334155';
  ctx.fillStyle = pantColor;
  // Left leg
  ctx.save();
  ctx.translate(-14, -95);
  ctx.rotate((walkSwing * Math.PI) / 180);
  roundRect(ctx, -10, 0, 20, 88, 8);
  ctx.fill();
  ctx.stroke();
  // Shoe
  ctx.fillStyle = '#1E1B18';
  roundRect(ctx, -10, 80, 28, 12, 6);
  ctx.fill();
  ctx.restore();

  // Right leg
  ctx.save();
  ctx.translate(14, -95);
  ctx.rotate((-walkSwing * Math.PI) / 180);
  ctx.fillStyle = pantColor;
  roundRect(ctx, -10, 0, 20, 88, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1E1B18';
  roundRect(ctx, -10, 80, 28, 12, 6);
  ctx.fill();
  ctx.restore();

  // Torso / Outfit
  ctx.save();
  ctx.translate(0, breathe);
  ctx.fillStyle = char.outfitColor;
  const torsoH = char.outfitStyle === 'kurta' || char.outfitStyle === 'sari' ? 128 : 108;
  roundRect(ctx, -34, -200, 68, torsoH, 20);
  ctx.fill();
  ctx.stroke();

  // Outfit details (collar, sari pallu, student tie)
  if (char.outfitStyle === 'sari') {
    ctx.fillStyle = char.accentColor;
    ctx.beginPath();
    ctx.moveTo(-34, -198);
    ctx.lineTo(30, -105);
    ctx.lineTo(30, -80);
    ctx.lineTo(-34, -172);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (char.outfitStyle === 'student-uniform') {
    ctx.fillStyle = char.accentColor;
    ctx.beginPath();
    ctx.moveTo(-6, -198);
    ctx.lineTo(6, -198);
    ctx.lineTo(8, -145);
    ctx.lineTo(0, -134);
    ctx.lineTo(-8, -145);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (char.outfitStyle === 'kurta') {
    ctx.beginPath();
    ctx.moveTo(0, -198);
    ctx.lineTo(0, -155);
    ctx.stroke();
  } else {
    // Shirt collar
    ctx.fillStyle = '#FAF7F2';
    ctx.beginPath();
    ctx.moveTo(-14, -200);
    ctx.lineTo(0, -182);
    ctx.lineTo(14, -200);
    ctx.stroke();
  }

  // Back arm
  ctx.fillStyle = char.outfitColor;
  ctx.save();
  ctx.translate(-32, -184);
  ctx.rotate(action === 'walk' ? (-walkSwing * Math.PI) / 180 : 0.16);
  roundRect(ctx, -10, 0, 18, 74, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = char.skinTone;
  ctx.beginPath();
  ctx.arc(-1, 76, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Head + Neck
  ctx.fillStyle = char.skinTone;
  ctx.fillRect(-10, -216, 20, 22);
  ctx.strokeRect(-10, -216, 20, 22);

  const headTilt =
    emotion === 'sad' || emotion === 'guilty'
      ? 0.08
      : action === 'confront'
      ? -0.05
      : 0;

  ctx.save();
  ctx.translate(0, -248);
  ctx.rotate(headTilt);

  // Back bun / braid for female hair
  if (char.hairStyle === 'bun') {
    ctx.fillStyle = char.hairColor;
    ctx.beginPath();
    ctx.arc(-34, -8, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (char.hairStyle === 'braid') {
    ctx.fillStyle = char.hairColor;
    roundRect(ctx, -36, 0, 14, 58, 7);
    ctx.fill();
    ctx.stroke();
  }

  // Head shape
  ctx.fillStyle = char.skinTone;
  ctx.beginPath();
  ctx.ellipse(0, 0, 35, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ear
  ctx.beginPath();
  ctx.arc(-34, 4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = char.hairColor;
  ctx.beginPath();
  ctx.ellipse(0, -20, 36, 23, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(35, -10);
  ctx.quadraticCurveTo(10, -24, -18, -14);
  ctx.lineTo(-36, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Blinking & Eyes
  const isBlink = Math.floor(elapsedSec * 10) % 36 === 0;
  const eyeY = -4;
  [-6, 16].forEach((ex) => {
    if (isBlink) {
      ctx.beginPath();
      ctx.moveTo(ex - 5, eyeY);
      ctx.lineTo(ex + 5, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 6, emotion === 'shocked' ? 8 : 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex + 2, eyeY, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Eyebrows based on emotion
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (emotion === 'angry' || emotion === 'suspicious') {
    ctx.moveTo(-12, -16);
    ctx.lineTo(-1, -12);
    ctx.moveTo(10, -12);
    ctx.lineTo(22, -17);
  } else if (emotion === 'sad' || emotion === 'guilty') {
    ctx.moveTo(-12, -12);
    ctx.lineTo(-1, -17);
    ctx.moveTo(10, -17);
    ctx.lineTo(22, -12);
  } else {
    ctx.moveTo(-12, -15);
    ctx.lineTo(-1, -16);
    ctx.moveTo(10, -16);
    ctx.lineTo(22, -15);
  }
  ctx.stroke();

  // Teardrop if sad
  if (emotion === 'sad') {
    const tearY = 6 + ((elapsedSec * 22) % 16);
    ctx.fillStyle = '#60A5FA';
    ctx.beginPath();
    ctx.arc(16, tearY, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glasses
  if (char.glasses) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-14, -11, 16, 13);
    ctx.strokeRect(8, -11, 16, 13);
    ctx.beginPath();
    ctx.moveTo(2, -5);
    ctx.lineTo(8, -5);
    ctx.stroke();
  }

  // Facial hair
  if (char.facialHair === 'mustache') {
    ctx.fillStyle = char.hairColor;
    ctx.beginPath();
    ctx.ellipse(6, 11, 13, 4.5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  } else if (char.facialHair === 'beard') {
    ctx.fillStyle = char.hairColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(4, 16, 22, 0.15, Math.PI - 0.15);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Lip-synced Mouth
  const mouthOpen = isSpeaking ? clamp(audioAmplitude * 11, 2, 10) : 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  if (mouthOpen > 2.2) {
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(6, 20, 7, mouthOpen * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    if (emotion === 'happy') {
      ctx.arc(6, 17, 9, 0.15, Math.PI - 0.15);
    } else if (emotion === 'sad' || emotion === 'angry') {
      ctx.arc(6, 25, 8, Math.PI + 0.3, -0.3);
    } else {
      ctx.moveTo(-2, 20);
      ctx.lineTo(13, 20);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Front arm + animated gesture + prop
  let armAngle = -0.15;
  if (action === 'confront') {
    armAngle = -1.25 + Math.sin(elapsedSec * 7) * 0.14;
  } else if (action === 'phone-call') {
    armAngle = -2.1;
  } else if (action === 'flashlight' || action === 'handover' || action === 'handshake') {
    armAngle = -1.05;
  } else if (action === 'talk' && isSpeaking) {
    armAngle = -0.65 + Math.sin(elapsedSec * 6) * 0.2;
  } else if (action === 'study') {
    armAngle = -0.85;
  } else if (action === 'walk') {
    armAngle = (walkSwing * Math.PI) / 180;
  }

  ctx.save();
  ctx.translate(22, -180);
  ctx.rotate(armAngle);
  ctx.fillStyle = char.outfitColor;
  roundRect(ctx, -9, 0, 18, 72, 9);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = char.skinTone;
  ctx.beginPath();
  ctx.arc(0, 76, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (prop !== 'none') {
    drawProp(ctx, prop, 0, 76, 1, elapsedSec);
  }
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  w: number,
  speakerX: number,
  dialogueLine: string,
  highlightWord?: string
) {
  ctx.save();
  ctx.font = `700 24px ${BENGALI_FONT}`;
  const maxW = Math.min(470, w - 120);
  const lines = wrapLines(ctx, dialogueLine, maxW - 44, 3);
  if (!lines.length) {
    ctx.restore();
    return;
  }

  const longest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const bw = Math.max(210, Math.min(maxW, longest + 46));
  const bh = 28 + lines.length * 34;
  const bx = clamp(speakerX - bw / 2, 36, w - bw - 36);
  const by = 225;

  // Drop shadow
  ctx.fillStyle = 'rgba(30, 27, 24, 0.16)';
  roundRect(ctx, bx + 4, by + 5, bw, bh, 20);
  ctx.fill();

  // Bubble body
  ctx.fillStyle = '#FFFDF9';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  roundRect(ctx, bx, by, bw, bh, 20);
  ctx.fill();
  ctx.stroke();

  // Tail pointing down toward speaker
  const tailX = clamp(speakerX, bx + 35, bx + bw - 35);
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.moveTo(tailX - 14, by + bh - 2);
  ctx.lineTo(tailX, by + bh + 22);
  ctx.lineTo(tailX + 16, by + bh - 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tailX - 14, by + bh);
  ctx.lineTo(tailX, by + bh + 22);
  ctx.lineTo(tailX + 16, by + bh);
  ctx.stroke();

  // Text with selective terracotta highlight
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const targetClean = (highlightWord || '').trim();

  lines.forEach((line, li) => {
    const words = line.split(/\s+/);
    const totalW = ctx.measureText(line).width;
    let cx = bx + (bw - totalW) / 2;
    const cy = by + 28 + li * 34;

    words.forEach((word) => {
      const isHi = Boolean(targetClean && word.includes(targetClean));
      ctx.fillStyle = isHi ? '#C2410C' : INK;
      ctx.fillText(word, cx, cy);
      cx += ctx.measureText(word + ' ').width;
    });
  });

  ctx.restore();
}

function drawQuestionOverlayCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  dir: CartoonSceneDirection,
  sceneProgress: number,
  accentColor = '#C2410C'
) {
  if (!dir.questionText) return;
  const pop = easeOutBack(Math.min(1, sceneProgress * 2.4));

  ctx.save();
  ctx.translate(w / 2, 525);
  ctx.scale(0.9 + 0.1 * pop, 0.9 + 0.1 * pop);

  const cw = w - 76;
  ctx.font = `700 28px ${BENGALI_DISPLAY}`;
  const lines = wrapLines(ctx, dir.questionText, cw - 60, 5);
  const ch = Math.max(220, 128 + lines.length * 40);

  // Drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  roundRect(ctx, -cw / 2 + 8, -ch / 2 + 10, cw, ch, 24);
  ctx.fill();

  // Card body
  ctx.fillStyle = '#FFFDF7';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  roundRect(ctx, -cw / 2, -ch / 2, cw, ch, 24);
  ctx.fill();
  ctx.stroke();

  // Accent top header strip
  ctx.fillStyle = accentColor;
  roundRect(ctx, -cw / 2 + 18, -ch / 2 + 18, 175, 42, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFBEB';
  ctx.font = `800 22px ${BENGALI_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dir.questionNumber || 'গুরুত্বপূর্ণ প্রশ্ন', -cw / 2 + 105, -ch / 2 + 40);

  // Mark weight pill
  ctx.fillStyle = '#1E293B';
  roundRect(ctx, cw / 2 - 154, -ch / 2 + 18, 136, 42, 12);
  ctx.fill();
  ctx.fillStyle = '#FBBF24';
  ctx.fillText(dir.markWeight || '৫ নম্বর', cw / 2 - 86, -ch / 2 + 40);

  // Divider line
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-cw / 2 + 24, -ch / 2 + 76);
  ctx.lineTo(cw / 2 - 24, -ch / 2 + 76);
  ctx.stroke();

  // Crisp Bengali Question Text
  ctx.fillStyle = INK;
  ctx.font = `700 28px ${BENGALI_DISPLAY}`;
  const startY = -ch / 2 + 114;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 0, startY + idx * 40);
  });

  ctx.restore();
}

function drawBengaliSubtitlePill(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  narration: string,
  sceneProgress: number,
  elapsedSec: number,
  audioAmplitude: number,
  highlightWord?: string,
  speakerBadge?: string
) {
  const words = narration.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return;

  // Snappy 5-word chunks so captions update dynamically with narration
  const chunkSize = 5;
  const currentIdx = Math.min(words.length - 1, Math.floor(sceneProgress * words.length));
  const chunkIndex = Math.floor(Math.max(0, currentIdx) / chunkSize);
  const chunkStart = chunkIndex * chunkSize;
  const chunk = words.slice(chunkStart, chunkStart + chunkSize);
  const activeInChunk = currentIdx - chunkStart;

  // Local chunk pop-in animation
  const wordsPerUnit = chunkSize / Math.max(1, words.length);
  const chunkStartProg = chunkIndex * wordsPerUnit;
  const localChunkT = clamp((sceneProgress - chunkStartProg) / Math.max(0.05, wordsPerUnit * 0.45), 0, 1);
  const pop = 0.94 + 0.06 * easeOutBack(localChunkT);

  ctx.save();
  ctx.font = `800 29px ${BENGALI_FONT}`;
  const boxW = w - 68;
  const rows = wrapLines(ctx, chunk.join(' '), boxW - 56, 2);
  const boxH = rows.length <= 1 ? 84 : 122;
  const bx = 34;
  const by = h - boxH - 52;

  ctx.translate(bx + boxW / 2, by + boxH / 2);
  ctx.scale(pop, pop);
  ctx.translate(-(bx + boxW / 2), -(by + boxH / 2));

  // Crisp offset shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  roundRect(ctx, bx + 4, by + 6, boxW, boxH, 22);
  ctx.fill();

  // Tactile cream card with dark ink outline
  ctx.fillStyle = '#FFFDF8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  roundRect(ctx, bx, by, boxW, boxH, 22);
  ctx.fill();
  ctx.stroke();

  // Attached top-left speaker / beat tag pill
  if (speakerBadge) {
    ctx.save();
    ctx.font = `700 15px ${BENGALI_DISPLAY}`;
    const tagW = Math.min(200, Math.max(90, ctx.measureText(speakerBadge).width + 26));
    ctx.fillStyle = '#C2410C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    roundRect(ctx, bx + 18, by - 16, tagW, 28, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFBEB';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(speakerBadge, bx + 18 + tagW / 2, by - 1);
    ctx.restore();
  }

  // Mini animated 3-bar speaking indicator on top-right edge
  for (let b = 0; b < 3; b++) {
    const bh = 6 + Math.abs(Math.sin(elapsedSec * 10 + b * 1.1)) * (6 + audioAmplitude * 12);
    ctx.fillStyle = '#EA580C';
    roundRect(ctx, bx + boxW - 34 + b * 7, by + 18 - bh / 2, 4, bh, 2);
    ctx.fill();
  }

  // Render words with active inline karaoke pill highlight
  const target = (highlightWord || '').trim();
  ctx.font = `800 29px ${BENGALI_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  let runningWordIdx = 0;
  rows.forEach((row, rIdx) => {
    const rowWords = row.split(/\s+/).filter(Boolean);
    const spaceW = ctx.measureText(' ').width + 4;
    const totalW =
      rowWords.reduce((sum, rw) => sum + ctx.measureText(rw).width, 0) +
      Math.max(0, rowWords.length - 1) * spaceW;

    let cx = bx + (boxW - totalW) / 2;
    const cy = by + (rows.length === 1 ? boxH / 2 + 2 : 38 + rIdx * 46);

    rowWords.forEach((rw) => {
      const ww = ctx.measureText(rw).width;
      const isActive = runningWordIdx === activeInChunk;
      const isKeyword = Boolean(target && rw.includes(target));
      const isSpoken = runningWordIdx < activeInChunk;

      if (isActive) {
        // Vibrant active spoken word pill
        ctx.fillStyle = '#EA580C';
        roundRect(ctx, cx - 8, cy - 20, ww + 16, 40, 10);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
      } else if (isKeyword) {
        ctx.fillStyle = '#C2410C';
        // Subtle underline for keyword emphasis
        ctx.fillRect(cx, cy + 16, ww, 3);
      } else {
        ctx.fillStyle = isSpoken ? INK : '#57534E';
      }

      ctx.fillText(rw, cx, cy);
      cx += ww + spaceW;
      runningWordIdx++;
    });
  });

  ctx.restore();
}

export function drawBengaliCartoonFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  script: VideoScript;
  scene: VideoScene;
  activeIdx: number;
  sceneElapsed: number;
  sceneDuration: number;
  elapsedSec: number;
  totalDurationSec: number;
  audioAmplitude: number;
}) {
  const {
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
  } = params;

  const sceneProgress = clamp(sceneElapsed / Math.max(0.1, sceneDuration), 0, 1);
  const dir: CartoonSceneDirection = scene.cartoon || {
    environment: 'club-porch',
    camera: 'medium',
    action: 'talk',
    emotion: 'calm',
    prop: 'none',
    characterIds: (script.characters || []).slice(0, 2).map((c) => c.id),
  };

  // Smooth camera zoom / pan transform
  let camScale = 1;
  let camOffsetX = 0;
  let camOffsetY = 0;
  const cam: CartoonCamera = dir.camera || 'medium';

  if (cam === 'zoom-in') {
    camScale = 1 + 0.08 * easeOutCubic(sceneProgress);
  } else if (cam === 'closeup-left') {
    camScale = 1.12;
    camOffsetX = 48;
    camOffsetY = -10;
  } else if (cam === 'closeup-right') {
    camScale = 1.12;
    camOffsetX = -48;
    camOffsetY = -10;
  } else if (cam === 'pan-slow') {
    camScale = 1.05;
    camOffsetX = -20 + 40 * sceneProgress;
  } else if (cam === 'wide') {
    camScale = 0.96 + 0.03 * sceneProgress;
  } else {
    camScale = 1 + 0.025 * sceneProgress;
  }

  ctx.save();
  ctx.translate(width / 2 + camOffsetX, height / 2 + camOffsetY);
  ctx.scale(camScale, camScale);
  ctx.translate(-width / 2, -height / 2);

  // 1. Illustrated Background
  drawCartoonEnvironment(
    ctx,
    width,
    height,
    dir.environment,
    elapsedSec,
    sceneProgress,
    scene,
    script
  );

  // 2. Consistent 2D Cartoon Characters (skip during editorial moral-card; place smaller corner mentor on question-stage)
  let speakerScreenX = width / 2;
  if (dir.environment !== 'moral-card') {
    const allChars = script.characters || [];
    const present = dir.characterIds
      .map((id) => allChars.find((c) => c.id === id))
      .filter((c): c is StoryCharacter => Boolean(c));
    const cast = present.length > 0 ? present : allChars.slice(0, 2);

    const isNight =
      dir.environment === 'night-pond' ||
      dir.environment === 'night-street' ||
      dir.environment === 'night-study';
    const isQuestionStage = dir.environment === 'question-stage';
    const baseCharY = isQuestionStage ? 995 : isNight ? 805 : 795;

    if (isQuestionStage && cast.length > 0) {
      const char = cast[0];
      drawCartoonCharacter(
        ctx,
        char,
        width * 0.8,
        baseCharY,
        0.88,
        -1,
        dir.action,
        dir.emotion,
        dir.prop,
        true,
        elapsedSec,
        audioAmplitude
      );
      speakerScreenX = width * 0.8;
    } else if (cast.length === 1) {
      const char = cast[0];
      const speaking = !dir.dialogue || dir.dialogue.speakerId === char.id;
      drawCartoonCharacter(
        ctx,
        char,
        width * 0.5,
        baseCharY,
        1.18,
        1,
        dir.action,
        dir.emotion,
        dir.prop,
        speaking,
        elapsedSec,
        audioAmplitude
      );
      speakerScreenX = width * 0.5;
    } else if (cast.length >= 2) {
      const leftChar = cast[0];
      const rightChar = cast[1];
      const leftSpeaks = dir.dialogue ? dir.dialogue.speakerId === leftChar.id : true;
      const rightSpeaks = dir.dialogue ? dir.dialogue.speakerId === rightChar.id : false;

      drawCartoonCharacter(
        ctx,
        leftChar,
        width * 0.31,
        baseCharY,
        1.08,
        1,
        leftSpeaks ? dir.action : 'talk',
        dir.emotion,
        leftSpeaks ? dir.prop : 'none',
        leftSpeaks,
        elapsedSec,
        audioAmplitude
      );
      drawCartoonCharacter(
        ctx,
        rightChar,
        width * 0.69,
        baseCharY,
        1.08,
        -1,
        rightSpeaks ? dir.action : 'reflect',
        dir.emotion === 'angry' && !rightSpeaks ? 'shocked' : dir.emotion,
        rightSpeaks ? dir.prop : 'none',
        rightSpeaks,
        elapsedSec,
        audioAmplitude
      );
      speakerScreenX = rightSpeaks ? width * 0.69 : width * 0.31;
    }
  }

  ctx.restore();

  // 3. Top Header Pill (Time Badge & Brand Handle)
  ctx.save();
  const topPillText = dir.timeBadge || scene.captionBadge || scene.label;
  ctx.font = `700 20px ${BENGALI_DISPLAY}`;
  const pillW = Math.min(width - 90, Math.max(190, ctx.measureText(topPillText).width + 44));
  ctx.fillStyle = 'rgba(250, 247, 242, 0.94)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  roundRect(ctx, 36, 42, pillW, 42, 21);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topPillText, 36 + pillW / 2, 64);

  if (script.brandHandle) {
    const darkBg =
      dir.environment === 'moral-card' ||
      dir.environment === 'night-study' ||
      dir.environment === 'night-pond' ||
      dir.environment === 'night-street' ||
      dir.environment === 'question-stage';
    ctx.font = `600 18px ${UI_MONO}`;
    ctx.fillStyle = darkBg ? '#E2D5C1' : '#3E362E';
    ctx.textAlign = 'right';
    ctx.fillText(`@${script.brandHandle}`, width - 38, 64);
  }
  ctx.restore();

  // 4. Dialogue Speech Bubble OR Madhyamik Question Card Overlay
  if (dir.questionText && script.storyMode === 'madhyamik-imp') {
    drawQuestionOverlayCard(
      ctx,
      width,
      dir,
      sceneProgress,
      scene.theme.accent || '#C2410C'
    );
  } else if (dir.dialogue?.line && dir.environment !== 'moral-card') {
    drawSpeechBubble(
      ctx,
      width,
      speakerScreenX,
      dir.dialogue.line,
      dir.dialogue.highlightWord
    );
  }

  // 5. Dynamic Karaoke Bengali Subtitle Pill
  drawBengaliSubtitlePill(
    ctx,
    width,
    height,
    scene.narration,
    sceneProgress,
    elapsedSec,
    audioAmplitude,
    dir.highlightSubtitleWord || scene.highlightWord,
    dir.dialogue?.speakerName || scene.captionBadge
  );

  // 6. Quick Scene Transition Fade (0.18s)
  if (sceneElapsed < 0.18 && activeIdx > 0) {
    ctx.fillStyle = `rgba(30, 27, 24, ${(1 - sceneElapsed / 0.18) * 0.35})`;
    ctx.fillRect(0, 0, width, height);
  }

  // 7. Subtle Bottom Progress Bar
  const totalFrac = clamp(elapsedSec / Math.max(1, totalDurationSec), 0, 1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(38, height - 24, width - 76, 5);
  ctx.fillStyle = '#C2410C';
  ctx.fillRect(38, height - 24, (width - 76) * totalFrac, 5);
}
