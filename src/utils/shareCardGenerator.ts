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
  surfaceColor: string;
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
  dividerColor: string;
  textureKind: 'matte' | 'velvet_charcoal' | 'emerald_jade' | 'parchment';
  glowGradient?: {
    top: string;
    bottom: string;
  };
}

export const CARD_TEMPLATES: Record<CardTemplateId, CardTemplateConfig> = {
  matte_obsidian: {
    id: 'matte_obsidian',
    label: 'Deep Matte Obsidian',
    shortLabel: 'Matte Obsidian',
    subtitle: 'Flat near-black canvas with clean royal gold borders',
    bgColor: '#070709',
    surfaceColor: '#0B0B0E',
    borderOuter: 'rgba(212, 175, 55, 0.72)',
    borderInner: 'rgba(212, 175, 55, 0.28)',
    ornamentColor: '#E5C665',
    categoryTextColor: '#D4AF37',
    titleColor: '#F3E5AB',
    arabicColor: '#F6E9B8',
    translationColor: '#FAF6EB',
    urduColor: '#D6CEB8',
    referenceColor: '#D4AF37',
    watermarkColor: 'rgba(243, 229, 171, 0.78)',
    dividerColor: 'rgba(212, 175, 55, 0.34)',
    textureKind: 'matte',
    glowGradient: {
      top: 'rgba(212, 175, 55, 0.11)',
      bottom: 'rgba(212, 175, 55, 0.08)',
    },
  },
  velvet_slate: {
    id: 'velvet_slate',
    label: 'Midnight Velvet Slate',
    shortLabel: 'Velvet Slate',
    subtitle: 'Deep dark scholarly royal charcoal texture',
    bgColor: '#12151C',
    surfaceColor: '#161A23',
    borderOuter: 'rgba(203, 213, 225, 0.56)',
    borderInner: 'rgba(212, 175, 55, 0.30)',
    ornamentColor: '#CBD5E1',
    categoryTextColor: '#94A3B8',
    titleColor: '#F1F5F9',
    arabicColor: '#F8FAFC',
    translationColor: '#E2E8F0',
    urduColor: '#CBD5E1',
    referenceColor: '#D4AF37',
    watermarkColor: 'rgba(226, 232, 240, 0.78)',
    dividerColor: 'rgba(148, 163, 184, 0.32)',
    textureKind: 'velvet_charcoal',
    glowGradient: {
      top: 'rgba(148, 163, 184, 0.10)',
      bottom: 'rgba(212, 175, 55, 0.06)',
    },
  },
  emerald_shadow: {
    id: 'emerald_shadow',
    label: 'Luxurious Emerald Shadow',
    shortLabel: 'Emerald Shadow',
    subtitle: 'Ultra-dark forest jade canvas with warm gold trim',
    bgColor: '#03130B',
    surfaceColor: '#051B10',
    borderOuter: 'rgba(212, 175, 55, 0.65)',
    borderInner: 'rgba(110, 168, 134, 0.30)',
    ornamentColor: '#E5C665',
    categoryTextColor: '#86B89A',
    titleColor: '#F3E5AB',
    arabicColor: '#FAF6EB',
    translationColor: '#ECFDF5',
    urduColor: '#C5DFCE',
    referenceColor: '#D4AF37',
    watermarkColor: 'rgba(236, 253, 245, 0.78)',
    dividerColor: 'rgba(212, 175, 55, 0.32)',
    textureKind: 'emerald_jade',
    glowGradient: {
      top: 'rgba(16, 120, 74, 0.18)',
      bottom: 'rgba(212, 175, 55, 0.08)',
    },
  },
  brushed_parchment: {
    id: 'brushed_parchment',
    label: "Scholar's Brushed Parchment",
    shortLabel: 'Brushed Parchment',
    subtitle: 'Minimalist soft antique textured light canvas',
    bgColor: '#F3ECE0',
    surfaceColor: '#F8F3E9',
    borderOuter: 'rgba(139, 90, 43, 0.56)',
    borderInner: 'rgba(139, 90, 43, 0.24)',
    ornamentColor: '#8B5A2B',
    categoryTextColor: '#8B5A2B',
    titleColor: '#2A1B0E',
    arabicColor: '#1E1309',
    translationColor: '#2E2013',
    urduColor: '#4A3623',
    referenceColor: '#8B5A2B',
    watermarkColor: 'rgba(61, 43, 31, 0.78)',
    dividerColor: 'rgba(139, 90, 43, 0.28)',
    textureKind: 'parchment',
    glowGradient: {
      top: 'rgba(139, 90, 43, 0.05)',
      bottom: 'rgba(176, 137, 30, 0.06)',
    },
  },
};

function loadLogoImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

function applyCanvasTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  kind: CardTemplateConfig['textureKind']
) {
  ctx.save();
  if (kind === 'velvet_charcoal') {
    // Subtle cross-hatched scholarly slate weave
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.018)';
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.09)';
    for (let x = 0; x < width; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
  } else if (kind === 'parchment') {
    // Soft horizontal brushed antique paper fibers
    for (let i = 0; i < 420; i++) {
      const y = (i * 37) % height;
      const x = (i * 193) % (width - 180);
      const len = 45 + ((i * 29) % 120);
      ctx.strokeStyle =
        i % 2 === 0 ? 'rgba(139, 90, 43, 0.032)' : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + ((i % 3) - 1) * 0.8);
      ctx.stroke();
    }
  } else if (kind === 'emerald_jade') {
    // Deep forest jade diagonal shimmer lines (ultra-subtle)
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.02)';
    ctx.lineWidth = 1;
    for (let d = -height; d < width; d += 14) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + height * 0.35, height);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCornerOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  ornamentColor: string
) {
  ctx.save();
  ctx.strokeStyle = ornamentColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + dy * 32);
  ctx.lineTo(x, y);
  ctx.lineTo(x + dx * 32, y);
  ctx.stroke();

  ctx.fillStyle = ornamentColor;
  const cx = x + dx * 12;
  const cy = y + dy * 12;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 4.5);
  ctx.lineTo(cx + 4.5, cy);
  ctx.lineTo(cx, cy + 4.5);
  ctx.lineTo(cx - 4.5, cy);
  ctx.closePath();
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
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - halfSpan, y);
  ctx.lineTo(centerX - 14, y);
  ctx.moveTo(centerX + 14, y);
  ctx.lineTo(centerX + halfSpan, y);
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(centerX, y - 5);
  ctx.lineTo(centerX + 5, y);
  ctx.lineTo(centerX, y + 5);
  ctx.lineTo(centerX - 5, y);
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

  // 1. Canvas Backdrop & Subtle Texture
  ctx.fillStyle = cfg.bgColor;
  ctx.fillRect(0, 0, width, height);

  if (cfg.glowGradient) {
    const topGlow = ctx.createRadialGradient(width / 2, 220, 30, width / 2, 240, 620);
    topGlow.addColorStop(0, cfg.glowGradient.top);
    topGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, width, height);

    const bottomGlow = ctx.createRadialGradient(
      width / 2,
      height - 160,
      20,
      width / 2,
      height - 140,
      540
    );
    bottomGlow.addColorStop(0, cfg.glowGradient.bottom);
    bottomGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = bottomGlow;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Inner Editorial Frame with Generous Margins
  const padOuter = 48;
  const padInner = 68;
  ctx.fillStyle = cfg.surfaceColor;
  ctx.fillRect(padOuter, padOuter, width - padOuter * 2, height - padOuter * 2);

  applyCanvasTexture(ctx, width, height, cfg.textureKind);

  ctx.strokeStyle = cfg.borderOuter;
  ctx.lineWidth = 2.25;
  ctx.strokeRect(padOuter, padOuter, width - padOuter * 2, height - padOuter * 2);

  ctx.strokeStyle = cfg.borderInner;
  ctx.lineWidth = 1.25;
  ctx.strokeRect(padInner, padInner, width - padInner * 2, height - padInner * 2);

  drawCornerOrnament(ctx, padInner + 10, padInner + 10, 1, 1, cfg.ornamentColor);
  drawCornerOrnament(ctx, width - padInner - 10, padInner + 10, -1, 1, cfg.ornamentColor);
  drawCornerOrnament(ctx, padInner + 10, height - padInner - 10, 1, -1, cfg.ornamentColor);
  drawCornerOrnament(
    ctx,
    width - padInner - 10,
    height - padInner - 10,
    -1,
    -1,
    cfg.ornamentColor
  );

  // 3. Top Header Zone: Category Kicker & Clean Title
  const contentMaxWidth = width - 250; // 125px generous inner horizontal padding on each side
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = cfg.categoryTextColor;
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(payload.categoryLabel.toUpperCase(), width / 2, 138);

  ctx.fillStyle = cfg.titleColor;
  ctx.font = '700 32px "Cinzel", Georgia, serif';
  const titleLines = wrapTextLines(ctx, payload.title, contentMaxWidth, 2);
  let headerY = 190;
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, headerY);
    headerY += 42;
  }

  const topDividerY = headerY + 10;
  drawHairlineDivider(ctx, width / 2, topDividerY, 170, cfg.dividerColor, cfg.ornamentColor);

  // 4. Two-Pass Vertically Centered Editorial Content Block (Arabic + English + Optional Urdu)
  const bodyTopY = topDividerY + 46;
  const footerDividerY = height - 216;
  const bodyBottomY = footerDividerY - 36;
  const availableBodyHeight = Math.max(320, bodyBottomY - bodyTopY);

  const hasArabic = Boolean(payload.arabicText && payload.arabicText.trim());
  const hasTranslation = Boolean(payload.translationText && payload.translationText.trim());
  const hasUrdu = Boolean(payload.urduText && payload.urduText.trim());

  let arSize = 50;
  let arLineHeight = 86;
  let arLines: string[] = [];

  if (hasArabic && payload.arabicText) {
    const arLen = payload.arabicText.trim().length;
    arSize = arLen > 280 ? 34 : arLen > 180 ? 40 : arLen > 95 ? 46 : 54;
    arLineHeight = Math.round(arSize * 1.75);
    ctx.font = `400 ${arSize}px "Amiri Quran", "Amiri", "Scheherazade New", "Noto Naskh Arabic", serif`;
    const maxArLines = hasTranslation ? 5 : 9;
    arLines = wrapTextLines(ctx, payload.arabicText, contentMaxWidth, maxArLines);
  }

  let trSize = 31;
  let trLineHeight = 48;
  let trLines: string[] = [];

  if (hasTranslation) {
    const trLen = payload.translationText.trim().length;
    trSize = trLen > 520 ? 24 : trLen > 320 ? 27 : trLen > 160 ? 30 : 34;
    trLineHeight = Math.round(trSize * 1.56);
    ctx.font = `400 ${trSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const arabicUsedHeight = arLines.length > 0 ? arLines.length * arLineHeight + 34 : 0;
    const urduReserve = hasUrdu ? 120 : 0;
    const maxTrLines = Math.max(
      3,
      Math.floor((availableBodyHeight - arabicUsedHeight - urduReserve) / trLineHeight)
    );
    trLines = wrapTextLines(ctx, payload.translationText, contentMaxWidth, Math.min(11, maxTrLines));
  }

  let urLines: string[] = [];
  const urLineHeight = 46;
  if (hasUrdu && payload.urduText) {
    ctx.font = '400 26px "Noto Nastaliq Urdu", Georgia, serif';
    const usedSoFar =
      (arLines.length > 0 ? arLines.length * arLineHeight + 34 : 0) +
      (trLines.length > 0 ? trLines.length * trLineHeight + 26 : 0);
    const remaining = availableBodyHeight - usedSoFar;
    if (remaining >= urLineHeight) {
      const maxUrLines = Math.min(3, Math.floor(remaining / urLineHeight));
      urLines = wrapTextLines(ctx, payload.urduText, contentMaxWidth, maxUrLines);
    }
  }

  const totalContentHeight =
    (arLines.length > 0 ? arLines.length * arLineHeight : 0) +
    (arLines.length > 0 && (trLines.length > 0 || urLines.length > 0) ? 34 : 0) +
    (trLines.length > 0 ? trLines.length * trLineHeight : 0) +
    (trLines.length > 0 && urLines.length > 0 ? 26 : 0) +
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
    cursorY += 44;
  }

  if (trLines.length > 0) {
    ctx.save();
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = cfg.translationColor;
    ctx.font = `400 ${trSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    if (arLines.length === 0) cursorY += trSize;
    for (let i = 0; i < trLines.length; i++) {
      ctx.fillText(trLines[i], width / 2, cursorY);
      cursorY += i < trLines.length - 1 ? trLineHeight : 0;
    }
    ctx.restore();
    cursorY += 36;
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

  // 5. Source Citation & Subtle Lower-Center Signature Watermark Logo
  drawHairlineDivider(ctx, width / 2, footerDividerY, 190, cfg.dividerColor, cfg.ornamentColor);

  ctx.textAlign = 'center';
  ctx.fillStyle = cfg.referenceColor;
  ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
  const refLines = wrapTextLines(ctx, payload.reference, contentMaxWidth, 2);
  let refY = footerDividerY + 46;
  for (const rLine of refLines) {
    ctx.fillText(rLine, width / 2, refY);
    refY += 28;
  }

  // Centered Lower-Margin Signature Watermark Lockup
  const logoImg =
    (await loadLogoImage('/assets/aistudio/tas_logo_b0f8b87c.jpeg')) ||
    (await loadLogoImage('/pwa-192x192.png'));

  const watermarkText = 'The Authentic Sunnah';
  ctx.font = '600 17px "Cinzel", Georgia, serif';
  const textWidth = ctx.measureText(watermarkText).width;
  const logoRadius = 17;
  const logoDiameter = logoRadius * 2;
  const gapBetweenLogoAndText = 12;
  const totalLockupWidth = (logoImg ? logoDiameter + gapBetweenLogoAndText : 0) + textWidth;
  const lockupStartX = (width - totalLockupWidth) / 2;
  const watermarkY = height - 102;

  ctx.save();
  ctx.globalAlpha = 0.88;
  if (logoImg) {
    const logoCenterX = lockupStartX + logoRadius;
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, watermarkY, logoRadius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      logoImg,
      logoCenterX - logoRadius,
      watermarkY - logoRadius,
      logoDiameter,
      logoDiameter
    );
    ctx.restore();

    ctx.beginPath();
    ctx.arc(logoCenterX, watermarkY, logoRadius, 0, Math.PI * 2);
    ctx.strokeStyle = cfg.ornamentColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  const textStartX = lockupStartX + (logoImg ? logoDiameter + gapBetweenLogoAndText : 0);
  ctx.fillStyle = cfg.watermarkColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(watermarkText, textStartX, watermarkY + 1);
  ctx.restore();

  return canvas;
}

export async function generateShareCardAssets(payload: ShareCardPayload): Promise<{
  blob: Blob;
  dataUrl: string;
}> {
  const canvas = await renderShareCardCanvas(payload);
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Unable to export PNG image'));
    }, 'image/png');
  });
  return { blob, dataUrl };
}
