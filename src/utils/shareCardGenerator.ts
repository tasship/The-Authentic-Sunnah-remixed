export type CardTemplateId =
  | 'matte_obsidian'
  | 'velvet_slate'
  | 'emerald_shadow'
  | 'brushed_parchment';

export interface ShareCardPayload {
  categoryLabel: string;
  title: string;
  arabicText?: string;
  translationText: string;
  urduText?: string;
  reference: string;
  filenameSlug?: string;
  templateId?: CardTemplateId;
}

export interface CardTemplateConfig {
  id: CardTemplateId;
  label: string;
  shortLabel: string;
  subtitle: string;
  bgColor: string;
  edgeColor: string;
  borderOuter: string;
  borderInner: string;
  ornamentColor: string;
  categoryTextColor: string;
  titleColor: string;
  arabicColor: string;
  translationColor: string;
  urduColor: string;
  referenceColor: string;
  watermarkColor: string;
  watermarkGold: string;
  dividerColor: string;
  bodyFontFamily: string;
  textureKind: 'oled_obsidian' | 'velvet_charcoal' | 'emerald_jade' | 'antique_manuscript';
  glowGradient?: {
    center: string;
    bottom: string;
  };
}

export const CARD_TEMPLATES: Record<CardTemplateId, CardTemplateConfig> = {
  matte_obsidian: {
    id: 'matte_obsidian',
    label: 'Deep Matte Obsidian',
    shortLabel: 'Matte Obsidian',
    subtitle: 'Pure OLED #09090B with double-nested royal gold vectors',
    bgColor: '#09090B',
    edgeColor: '#040405',
    borderOuter: 'rgba(212, 175, 55, 0.85)',
    borderInner: 'rgba(212, 175, 55, 0.36)',
    ornamentColor: '#E5C665',
    categoryTextColor: '#D4AF37',
    titleColor: '#F6E9B8',
    arabicColor: '#F3E5AB',
    translationColor: '#FFFFFF',
    urduColor: '#E5DEC9',
    referenceColor: '#D4AF37',
    watermarkColor: 'rgba(243, 229, 171, 0.65)',
    watermarkGold: 'rgba(212, 175, 55, 0.68)',
    dividerColor: 'rgba(212, 175, 55, 0.42)',
    bodyFontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
    textureKind: 'oled_obsidian',
    glowGradient: {
      center: 'rgba(212, 175, 55, 0.08)',
      bottom: 'rgba(212, 175, 55, 0.06)',
    },
  },
  velvet_slate: {
    id: 'velvet_slate',
    label: 'Midnight Velvet Slate',
    shortLabel: 'Velvet Slate',
    subtitle: 'Smoky luxury charcoal fabric with platinum accents',
    bgColor: '#171A21',
    edgeColor: '#0B0D12',
    borderOuter: 'rgba(226, 232, 240, 0.72)',
    borderInner: 'rgba(148, 163, 184, 0.34)',
    ornamentColor: '#E2E8F0',
    categoryTextColor: '#CBD5E1',
    titleColor: '#FFFFFF',
    arabicColor: '#F8FAFC',
    translationColor: '#F1F5F9',
    urduColor: '#CBD5E1',
    referenceColor: '#CBD5E1',
    watermarkColor: 'rgba(243, 229, 171, 0.62)',
    watermarkGold: 'rgba(212, 175, 55, 0.62)',
    dividerColor: 'rgba(203, 213, 225, 0.38)',
    bodyFontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
    textureKind: 'velvet_charcoal',
    glowGradient: {
      center: 'rgba(226, 232, 240, 0.08)',
      bottom: 'rgba(148, 163, 184, 0.06)',
    },
  },
  emerald_shadow: {
    id: 'emerald_shadow',
    label: 'Luxurious Emerald Shadow',
    shortLabel: 'Emerald Shadow',
    subtitle: 'Ultra-dark royal forest jade with brand gold trim',
    bgColor: '#051E13',
    edgeColor: '#020A06',
    borderOuter: 'rgba(212, 175, 55, 0.78)',
    borderInner: 'rgba(110, 184, 142, 0.34)',
    ornamentColor: '#E5C665',
    categoryTextColor: '#98CBB0',
    titleColor: '#F6E9B8',
    arabicColor: '#FAF6EB',
    translationColor: '#F0FDF4',
    urduColor: '#CBE6D6',
    referenceColor: '#D4AF37',
    watermarkColor: 'rgba(243, 229, 171, 0.65)',
    watermarkGold: 'rgba(212, 175, 55, 0.68)',
    dividerColor: 'rgba(212, 175, 55, 0.38)',
    bodyFontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
    textureKind: 'emerald_jade',
    glowGradient: {
      center: 'rgba(16, 150, 92, 0.22)',
      bottom: 'rgba(212, 175, 55, 0.08)',
    },
  },
  brushed_parchment: {
    id: 'brushed_parchment',
    label: "Scholar's Antique Manuscript",
    shortLabel: 'Antique Manuscript',
    subtitle: 'Textured sepia parchment with ink-brown serif type',
    bgColor: '#F4EAD6',
    edgeColor: '#DFCEAF',
    borderOuter: 'rgba(112, 70, 32, 0.72)',
    borderInner: 'rgba(139, 90, 43, 0.34)',
    ornamentColor: '#7A4B22',
    categoryTextColor: '#7A4B22',
    titleColor: '#241509',
    arabicColor: '#1B1006',
    translationColor: '#2B1B0E',
    urduColor: '#422B18',
    referenceColor: '#7A4B22',
    watermarkColor: 'rgba(122, 75, 34, 0.68)',
    watermarkGold: 'rgba(154, 108, 30, 0.68)',
    dividerColor: 'rgba(122, 75, 34, 0.36)',
    bodyFontFamily: 'Georgia, "Times New Roman", serif',
    textureKind: 'antique_manuscript',
    glowGradient: {
      center: 'rgba(255, 250, 240, 0.45)',
      bottom: 'rgba(139, 90, 43, 0.09)',
    },
  },
};

const renderMemoryCache = new Map<string, { blob: Blob; dataUrl: string }>();
const MAX_CACHE_ENTRIES = 32;

function getCacheKey(payload: ShareCardPayload): string {
  return JSON.stringify([
    payload.templateId || 'matte_obsidian',
    payload.categoryLabel,
    payload.title,
    payload.arabicText || '',
    payload.translationText,
    payload.urduText || '',
    payload.reference,
  ]);
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  trackingPx: number
) {
  if (!text) return;
  if (trackingPx <= 0.1) {
    ctx.textAlign = 'center';
    ctx.fillText(text, centerX, y);
    return;
  }

  const chars = Array.from(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * trackingPx;

  let cursorX = centerX - totalWidth / 2;
  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + trackingPx;
  }
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const test = current ? `${current} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) {
        lines.push(current);
        current = words[i];
      } else {
        lines.push(words[i]);
        current = '';
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const joined = lines.join(' ');
    if (joined.length < clean.length) {
      lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}…`;
    }
  }
  return lines;
}

function applyCanvasBackdropAndTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cfg: CardTemplateConfig
) {
  // Base rich radial gradient across entire canvas (eliminates flat boxy fills)
  const baseGrad = ctx.createRadialGradient(
    width / 2,
    height * 0.44,
    60,
    width / 2,
    height * 0.5,
    width * 0.92
  );
  baseGrad.addColorStop(0, cfg.bgColor);
  baseGrad.addColorStop(1, cfg.edgeColor);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  if (cfg.glowGradient) {
    const topGlow = ctx.createRadialGradient(width / 2, height * 0.32, 20, width / 2, height * 0.36, 560);
    topGlow.addColorStop(0, cfg.glowGradient.center);
    topGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, width, height);

    const bottomGlow = ctx.createRadialGradient(
      width / 2,
      height - 150,
      20,
      width / 2,
      height - 150,
      520
    );
    bottomGlow.addColorStop(0, cfg.glowGradient.bottom);
    bottomGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = bottomGlow;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  if (cfg.textureKind === 'velvet_charcoal') {
    // Smoky luxury velvet fabric weave & micro-grain
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.022)';
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    for (let x = 0; x < width; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    // Soft smoky diagonal sheen
    for (let i = 0; i < 650; i++) {
      const px = (i * 173 + 31) % width;
      const py = (i * 271 + 19) % height;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(226,232,240,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(px, py, 2, 2);
    }
  } else if (cfg.textureKind === 'antique_manuscript') {
    // Deep organic parchment fibers, soft sepia grain & aged specks
    for (let i = 0; i < 680; i++) {
      const y = (i * 43) % height;
      const x = (i * 197) % (width - 140);
      const len = 35 + ((i * 31) % 140);
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(122, 75, 34, 0.045)' : 'rgba(255, 252, 245, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + ((i % 5) - 2) * 0.7);
      ctx.stroke();
    }
    for (let i = 0; i < 420; i++) {
      const px = (i * 313 + 47) % width;
      const py = (i * 199 + 73) % height;
      const size = (i % 3) + 1;
      ctx.fillStyle = 'rgba(112, 70, 32, 0.045)';
      ctx.fillRect(px, py, size, size);
    }
  } else if (cfg.textureKind === 'emerald_jade') {
    // Royal forest jade diagonal silk striations
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.025)';
    ctx.lineWidth = 1;
    for (let d = -height; d < width; d += 12) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + height * 0.36, height);
      ctx.stroke();
    }
  } else {
    // Deep Matte Obsidian micro-velvet sheen keeping pitch-black OLED #09090B
    for (let i = 0; i < 260; i++) {
      const px = (i * 229 + 17) % width;
      const py = (i * 347 + 41) % height;
      ctx.fillStyle = 'rgba(212, 175, 55, 0.025)';
      ctx.fillRect(px, py, 1.5, 1.5);
    }
  }
  ctx.restore();
}

function drawRoyalCornerFlourish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  color: string,
  secondaryColor: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;

  // Stepped geometric L-bracket
  ctx.beginPath();
  ctx.moveTo(x, y + dy * 46);
  ctx.lineTo(x, y + dy * 14);
  ctx.lineTo(x + dx * 14, y + dy * 14);
  ctx.lineTo(x + dx * 14, y);
  ctx.lineTo(x + dx * 46, y);
  ctx.stroke();

  // Outer fine arc/filigree accent
  ctx.strokeStyle = secondaryColor;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x + dx * 6, y + dy * 34);
  ctx.lineTo(x + dx * 6, y + dy * 6);
  ctx.lineTo(x + dx * 34, y + dy * 6);
  ctx.stroke();

  // Corner 4-point geometric star / diamond
  const cx = x + dx * 22;
  const cy = y + dy * 22;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 2.2, cy - 2.2);
  ctx.lineTo(cx + 6, cy);
  ctx.lineTo(cx + 2.2, cy + 2.2);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx - 2.2, cy + 2.2);
  ctx.lineTo(cx - 6, cy);
  ctx.lineTo(cx - 2.2, cy - 2.2);
  ctx.closePath();
  ctx.fill();

  // Micro tip dots
  ctx.beginPath();
  ctx.arc(x + dx * 52, y, 2, 0, Math.PI * 2);
  ctx.arc(x, y + dy * 52, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawHairlineDivider(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  y: number,
  halfSpan: number,
  lineColor: string,
  accentColor: string
) {
  ctx.save();
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(centerX - halfSpan, y);
  ctx.lineTo(centerX - 18, y);
  ctx.moveTo(centerX + 18, y);
  ctx.lineTo(centerX + halfSpan, y);
  ctx.stroke();

  // Fine center geometric ornament
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(centerX, y - 5.5);
  ctx.lineTo(centerX + 5.5, y);
  ctx.lineTo(centerX, y + 5.5);
  ctx.lineTo(centerX - 5.5, y);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(centerX - 12, y, 1.6, 0, Math.PI * 2);
  ctx.arc(centerX + 12, y, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a crisp vector high-resolution semi-transparent gold Crescent + 8-point Star emblem
 * for the lower-center "The Authentic Sunnah" signature watermark.
 */
function drawCrescentEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
) {
  ctx.save();

  // Subtle outer halo ring
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Vector Crescent Moon via even-odd path
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx - 1.5, cy, radius * 0.56, 0, Math.PI * 2, false);
  ctx.arc(cx + radius * 0.24, cy - radius * 0.12, radius * 0.44, 0, Math.PI * 2, true);
  ctx.fill('evenodd');

  // Tiny 4-point star inside crescent curve
  const sx = cx + radius * 0.3;
  const sy = cy - radius * 0.14;
  const sr = radius * 0.18;
  ctx.beginPath();
  ctx.moveTo(sx, sy - sr);
  ctx.lineTo(sx + sr * 0.32, sy - sr * 0.32);
  ctx.lineTo(sx + sr, sy);
  ctx.lineTo(sx + sr * 0.32, sy + sr * 0.32);
  ctx.lineTo(sx, sy + sr);
  ctx.lineTo(sx - sr * 0.32, sy + sr * 0.32);
  ctx.lineTo(sx - sr, sy);
  ctx.lineTo(sx - sr * 0.32, sy - sr * 0.32);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export async function renderShareCardCanvas(payload: ShareCardPayload): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.allSettled([
        document.fonts.load('400 44px "Amiri Quran"'),
        document.fonts.load('700 32px "Cinzel"'),
        document.fonts.load('500 28px "Plus Jakarta Sans"'),
      ]);
      await document.fonts.ready;
    } catch {
      // continue with available fonts
    }
  }

  const templateId = payload.templateId || 'matte_obsidian';
  const cfg = CARD_TEMPLATES[templateId] || CARD_TEMPLATES.matte_obsidian;

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }

  // 1. Studio Backdrop & Domain-Specific Texture
  applyCanvasBackdropAndTexture(ctx, width, height, cfg);

  // 2. Intricate Thin Double-Nested Border Vectors + Geometric Corner Flourish Points
  const padOuter = 44;
  const padInner = 62;

  ctx.strokeStyle = cfg.borderOuter;
  ctx.lineWidth = 1.75;
  ctx.strokeRect(padOuter, padOuter, width - padOuter * 2, height - padOuter * 2);

  ctx.strokeStyle = cfg.borderInner;
  ctx.lineWidth = 1.0;
  ctx.strokeRect(padInner, padInner, width - padInner * 2, height - padInner * 2);

  const cornerOffset = padInner + 10;
  drawRoyalCornerFlourish(ctx, cornerOffset, cornerOffset, 1, 1, cfg.ornamentColor, cfg.borderInner);
  drawRoyalCornerFlourish(ctx, width - cornerOffset, cornerOffset, -1, 1, cfg.ornamentColor, cfg.borderInner);
  drawRoyalCornerFlourish(ctx, cornerOffset, height - cornerOffset, 1, -1, cfg.ornamentColor, cfg.borderInner);
  drawRoyalCornerFlourish(
    ctx,
    width - cornerOffset,
    height - cornerOffset,
    -1,
    -1,
    cfg.ornamentColor,
    cfg.borderInner
  );

  // 3. Top Editorial Header Zone with Luxurious Letter-Spacing
  const contentMaxWidth = width - 290; // 145px generous breathing margin each side
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = cfg.categoryTextColor;
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  drawTrackedText(ctx, payload.categoryLabel.toUpperCase(), width / 2, 134, 4.2);

  ctx.fillStyle = cfg.titleColor;
  ctx.font = '700 31px "Cinzel", Georgia, serif';
  const titleLines = wrapTextLines(ctx, payload.title, contentMaxWidth, 2);
  let headerY = 188;
  for (const line of titleLines) {
    drawTrackedText(ctx, line, width / 2, headerY, 1.4);
    headerY += 44;
  }

  const topDividerY = headerY + 12;
  drawHairlineDivider(ctx, width / 2, topDividerY, 180, cfg.dividerColor, cfg.ornamentColor);

  // 4. Two-Pass Vertically Centered Editorial Text Block
  const bodyTopY = topDividerY + 50;
  const footerDividerY = height - 224;
  const bodyBottomY = footerDividerY - 40;
  const availableBodyHeight = Math.max(320, bodyBottomY - bodyTopY);

  const hasArabic = Boolean(payload.arabicText && payload.arabicText.trim());
  const hasTranslation = Boolean(payload.translationText && payload.translationText.trim());
  const hasUrdu = Boolean(payload.urduText && payload.urduText.trim());

  let arSize = 52;
  let arLineHeight = 90;
  let arLines: string[] = [];

  if (hasArabic && payload.arabicText) {
    const arLen = payload.arabicText.trim().length;
    arSize = arLen > 280 ? 34 : arLen > 180 ? 40 : arLen > 95 ? 46 : 54;
    arLineHeight = Math.round(arSize * 1.78);
    ctx.font = `400 ${arSize}px "Amiri Quran", "Amiri", "Scheherazade New", "Noto Naskh Arabic", serif`;
    const maxArLines = hasTranslation ? 5 : 9;
    arLines = wrapTextLines(ctx, payload.arabicText, contentMaxWidth, maxArLines);
  }

  let trSize = 30;
  let trLineHeight = 50;
  let trLines: string[] = [];

  if (hasTranslation) {
    const trLen = payload.translationText.trim().length;
    trSize = trLen > 520 ? 23 : trLen > 320 ? 26 : trLen > 160 ? 29 : 33;
    trLineHeight = Math.round(trSize * 1.62);
    ctx.font = `400 ${trSize}px ${cfg.bodyFontFamily}`;
    const arabicUsedHeight = arLines.length > 0 ? arLines.length * arLineHeight + 40 : 0;
    const urduReserve = hasUrdu ? 120 : 0;
    const maxTrLines = Math.max(
      3,
      Math.floor((availableBodyHeight - arabicUsedHeight - urduReserve) / trLineHeight)
    );
    trLines = wrapTextLines(ctx, payload.translationText, contentMaxWidth, Math.min(11, maxTrLines));
  }

  let urLines: string[] = [];
  const urLineHeight = 48;
  if (hasUrdu && payload.urduText) {
    ctx.font = '400 26px "Noto Nastaliq Urdu", Georgia, serif';
    const usedSoFar =
      (arLines.length > 0 ? arLines.length * arLineHeight + 40 : 0) +
      (trLines.length > 0 ? trLines.length * trLineHeight + 28 : 0);
    const remaining = availableBodyHeight - usedSoFar;
    if (remaining >= urLineHeight) {
      const maxUrLines = Math.min(3, Math.floor(remaining / urLineHeight));
      urLines = wrapTextLines(ctx, payload.urduText, contentMaxWidth, maxUrLines);
    }
  }

  const totalContentHeight =
    (arLines.length > 0 ? arLines.length * arLineHeight : 0) +
    (arLines.length > 0 && (trLines.length > 0 || urLines.length > 0) ? 40 : 0) +
    (trLines.length > 0 ? trLines.length * trLineHeight : 0) +
    (trLines.length > 0 && urLines.length > 0 ? 28 : 0) +
    (urLines.length > 0 ? urLines.length * urLineHeight : 0);

  let cursorY = bodyTopY + Math.max(0, (availableBodyHeight - totalContentHeight) / 2);

  if (arLines.length > 0) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = cfg.arabicColor;
    ctx.font = `400 ${arSize}px "Amiri Quran", "Amiri", "Scheherazade New", "Noto Naskh Arabic", serif`;
    cursorY += arSize * 0.9;
    for (let i = 0; i < arLines.length; i++) {
      ctx.fillText(arLines[i], width / 2, cursorY);
      cursorY += i < arLines.length - 1 ? arLineHeight : 0;
    }
    ctx.restore();
    cursorY += 48;
  }

  if (trLines.length > 0) {
    ctx.save();
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = cfg.translationColor;
    ctx.font = `400 ${trSize}px ${cfg.bodyFontFamily}`;
    if (arLines.length === 0) cursorY += trSize;
    for (let i = 0; i < trLines.length; i++) {
      drawTrackedText(ctx, trLines[i], width / 2, cursorY, 0.35);
      cursorY += i < trLines.length - 1 ? trLineHeight : 0;
    }
    ctx.restore();
    cursorY += 38;
  }

  if (urLines.length > 0) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = cfg.urduColor;
    ctx.font = '400 26px "Noto Nastaliq Urdu", Georgia, serif';
    for (const line of urLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += urLineHeight;
    }
    ctx.restore();
  }

  // 5. Crisp Source Reference & Lower-Center Semi-Transparent Gold Crescent Emblem Watermark
  drawHairlineDivider(ctx, width / 2, footerDividerY, 200, cfg.dividerColor, cfg.ornamentColor);

  ctx.textAlign = 'center';
  ctx.fillStyle = cfg.referenceColor;
  ctx.font = `600 20px ${cfg.bodyFontFamily}`;
  const refLines = wrapTextLines(ctx, payload.reference, contentMaxWidth, 2);
  let refY = footerDividerY + 46;
  for (const rLine of refLines) {
    drawTrackedText(ctx, rLine, width / 2, refY, 0.9);
    refY += 30;
  }

  // Lower-Center Semi-Transparent Gold Crescent Emblem Watermark
  const watermarkLabel = 'THE AUTHENTIC SUNNAH';
  const tracking = 3.2;
  ctx.font = '600 15px "Cinzel", Georgia, serif';
  const chars = Array.from(watermarkLabel);
  const labelWidth =
    chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) +
    Math.max(0, chars.length - 1) * tracking;

  const emblemRadius = 15;
  const emblemGap = 14;
  const totalLockupWidth = emblemRadius * 2 + emblemGap + labelWidth;
  const lockupLeftX = (width - totalLockupWidth) / 2;
  const watermarkY = height - 104;

  ctx.save();
  drawCrescentEmblem(ctx, lockupLeftX + emblemRadius, watermarkY, emblemRadius, cfg.watermarkGold);

  ctx.fillStyle = cfg.watermarkColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let wx = lockupLeftX + emblemRadius * 2 + emblemGap;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], wx, watermarkY + 1);
    wx += ctx.measureText(chars[i]).width + tracking;
  }
  ctx.restore();

  return canvas;
}

export async function generateShareCardAssets(payload: ShareCardPayload): Promise<{
  blob: Blob;
  dataUrl: string;
}> {
  const key = getCacheKey(payload);
  const cached = renderMemoryCache.get(key);
  if (cached) {
    return cached;
  }

  const canvas = await renderShareCardCanvas(payload);
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Unable to export PNG image'));
    }, 'image/png');
  });

  if (renderMemoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = renderMemoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      renderMemoryCache.delete(oldestKey);
    }
  }
  const result = { blob, dataUrl };
  renderMemoryCache.set(key, result);
  return result;
}
