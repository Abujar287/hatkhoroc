import { BajarListItem } from '../types';
import { formatDateShortDemo, formatNumberLocale } from './dateUtils';
import { isDirectTakaQuantity, parseBajarAmount } from './bajarUtils';

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  Vegetables: { bg: 'rgba(16, 185, 129, 0.16)', text: '#6ee7b7', border: 'rgba(16, 185, 129, 0.35)' },
  Fish: { bg: 'rgba(14, 165, 233, 0.16)', text: '#7dd3fc', border: 'rgba(14, 165, 233, 0.35)' },
  Meat: { bg: 'rgba(244, 63, 94, 0.16)', text: '#fda4af', border: 'rgba(244, 63, 94, 0.35)' },
  Grocery: { bg: 'rgba(245, 158, 11, 0.16)', text: '#fcd34d', border: 'rgba(245, 158, 11, 0.35)' }
};

function drawRoundRect(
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

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [''];
  if (ctx.measureText(clean).width <= maxWidth) return [clean];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        // Hard-split single long word
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [clean];
}

export async function renderBajarMemoToBlob(params: {
  date: string;
  items: BajarListItem[];
  totalAmount: number;
  boughtCount: number;
  pendingCount: number;
  boughtAmount: number;
  lang: 'en' | 'bn';
}): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas not supported');
  }

  // Let web fonts settle briefly if still loading
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 350))]);
    }
  } catch {}

  const { date, items, totalAmount, boughtCount, pendingCount, boughtAmount, lang } = params;
  const fontStack = '"Hind Siliguri", system-ui, -apple-system, sans-serif';

  const pad = 12;
  const cardWidth = 440;
  const innerWidth = cardWidth - pad * 2;
  const scale = 2.5;

  // Column widths inside card
  const colCatW = 86;
  const colQtyW = 68;
  const colAmtW = 72;
  const colBoughtW = 48;
  const colProdW = cardWidth - colCatW - colQtyW - colAmtW - colBoughtW;

  // Measure row heights first
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Canvas 2D context unavailable');
  mCtx.font = `600 11.5px ${fontStack}`;

  const rowLayouts = items.map(it => {
    const prodLines = wrapTextLines(mCtx, it.product, colProdW - 12);
    const lineHeight = 15;
    const rowH = Math.max(28, prodLines.length * lineHeight + 12);
    return { item: it, prodLines, rowH };
  });

  const accentH = 3;
  const headerH = 42;
  const tableHeadH = 26;
  const rowsTotalH = rowLayouts.reduce((s, r) => s + r.rowH, 0);
  const footerH = 46;
  const cardHeight = accentH + headerH + tableHeadH + rowsTotalH + footerH;

  const totalW = cardWidth + pad * 2;
  const totalH = cardHeight + pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalW * scale);
  canvas.height = Math.round(totalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.scale(scale, scale);

  // Outer canvas backdrop
  ctx.fillStyle = '#121417';
  ctx.fillRect(0, 0, totalW, totalH);

  // Card surface with clip
  ctx.save();
  drawRoundRect(ctx, pad, pad, cardWidth, cardHeight, 12);
  ctx.fillStyle = '#171A21';
  ctx.fill();
  ctx.clip();

  // Top gradient accent strip
  const grad = ctx.createLinearGradient(pad, pad, pad + cardWidth, pad);
  grad.addColorStop(0, 'rgba(52, 211, 153, 0.85)');
  grad.addColorStop(0.5, 'rgba(252, 211, 77, 0.85)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.85)');
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, cardWidth, accentH);

  let y = pad + accentH;

  // Header band
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.fillRect(pad, y, cardWidth, headerH);

  const shortDate = formatDateShortDemo(date, 'en');
  ctx.font = `800 13px ${fontStack}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(shortDate, pad + 14, y + headerH / 2);

  // Subtle center app/memo label
  ctx.font = `700 10px ${fontStack}`;
  ctx.fillStyle = '#9CA3AF';
  ctx.textAlign = 'center';
  ctx.fillText('হাত খরচ · Bajar Memo', pad + cardWidth / 2, y + headerH / 2);

  // Total amount on right
  ctx.font = `800 14px ${fontStack}`;
  ctx.fillStyle = '#FCD34D';
  ctx.textAlign = 'right';
  ctx.fillText(formatNumberLocale(totalAmount, lang), pad + cardWidth - 14, y + headerH / 2);

  y += headerH;

  // Dashed divider below header
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(pad, y);
  ctx.lineTo(pad + cardWidth, y);
  ctx.stroke();
  ctx.restore();

  // Table Header
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.fillRect(pad, y, cardWidth, tableHeadH);

  ctx.font = `800 9px ${fontStack}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textBaseline = 'middle';

  let xCat = pad + 12;
  let xProd = pad + colCatW + 6;
  let xQtyCenter = pad + colCatW + colProdW + colQtyW / 2;
  let xAmtRight = pad + colCatW + colProdW + colQtyW + colAmtW - 6;
  let xBoughtCenter = pad + colCatW + colProdW + colQtyW + colAmtW + colBoughtW / 2;

  ctx.textAlign = 'left';
  ctx.fillText('CATEGORY', xCat, y + tableHeadH / 2);
  ctx.fillText('PRODUCTS', xProd, y + tableHeadH / 2);
  ctx.textAlign = 'center';
  ctx.fillText('QTY', xQtyCenter, y + tableHeadH / 2);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT', xAmtRight, y + tableHeadH / 2);
  ctx.textAlign = 'center';
  ctx.fillText('BOUGHT', xBoughtCenter, y + tableHeadH / 2);

  y += tableHeadH;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, y);
  ctx.lineTo(pad + cardWidth, y);
  ctx.stroke();

  // Table Rows
  rowLayouts.forEach((row, idx) => {
    const { item, prodLines, rowH } = row;
    const isBought = Boolean(item.bought);

    if (isBought) {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.05)';
      ctx.fillRect(pad, y, cardWidth, rowH);
    }

    const rowMidY = y + rowH / 2;

    // Category pill
    const catStyle = CATEGORY_COLORS[item.category] || {
      bg: 'rgba(255, 255, 255, 0.1)',
      text: '#E4E4E7',
      border: 'rgba(255, 255, 255, 0.18)'
    };
    ctx.font = `700 9.5px ${fontStack}`;
    const catMetrics = ctx.measureText(item.category);
    const pillW = Math.min(colCatW - 14, catMetrics.width + 12);
    const pillH = 17;
    const pillY = rowMidY - pillH / 2;

    drawRoundRect(ctx, xCat, pillY, pillW, pillH, 4);
    ctx.fillStyle = catStyle.bg;
    ctx.fill();
    ctx.strokeStyle = catStyle.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = catStyle.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.category, xCat + 6, rowMidY, pillW - 10);

    // Product lines
    ctx.font = `600 11.5px ${fontStack}`;
    ctx.fillStyle = isBought ? '#A1A1AA' : '#F4F4F5';
    ctx.textAlign = 'left';
    const textBlockH = prodLines.length * 15;
    let textY = rowMidY - textBlockH / 2 + 7.5;
    prodLines.forEach(line => {
      ctx.fillText(line, xProd, textY);
      if (isBought) {
        const lw = Math.min(colProdW - 12, ctx.measureText(line).width);
        ctx.strokeStyle = '#A1A1AA';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(xProd, textY);
        ctx.lineTo(xProd + lw, textY);
        ctx.stroke();
      }
      textY += 15;
    });

    // Qty
    ctx.font = `600 11px ${fontStack}`;
    ctx.fillStyle = isBought ? '#71717A' : '#D4D4D8';
    ctx.textAlign = 'center';
    const qtyDisplay = isDirectTakaQuantity(item.quantity) ? '৳' : (item.quantity || '-');
    ctx.fillText(qtyDisplay, xQtyCenter, rowMidY, colQtyW - 6);

    // Amount
    const itemAmt = parseBajarAmount(item.amount);
    ctx.font = `700 11.5px ${fontStack}`;
    ctx.fillStyle = '#FCD34D';
    ctx.textAlign = 'right';
    ctx.fillText(
      itemAmt > 0 ? formatNumberLocale(itemAmt, lang) : '0',
      xAmtRight,
      rowMidY,
      colAmtW - 8
    );

    // Bought checkmark box
    const boxSize = 15;
    const boxX = xBoughtCenter - boxSize / 2;
    const boxY = rowMidY - boxSize / 2;
    drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 4);
    if (isBought) {
      ctx.fillStyle = '#10B981';
      ctx.fill();
      ctx.strokeStyle = '#09090B';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(boxX + 3.5, boxY + 7.8);
      ctx.lineTo(boxX + 6.5, boxY + 10.8);
      ctx.lineTo(boxX + 11.5, boxY + 4.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    y += rowH;

    if (idx < rowLayouts.length - 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(pad + cardWidth, y);
      ctx.stroke();
    }
  });

  // Dashed divider above footer
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(pad, y);
  ctx.lineTo(pad + cardWidth, y);
  ctx.stroke();
  ctx.restore();

  // Receipt Footer
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.fillRect(pad, y, cardWidth, footerH);

  const footerCols = [
    { label: 'TOTAL ITEMS', val: formatNumberLocale(items.length, lang), color: '#F4F4F5' },
    { label: 'BOUGHT', val: formatNumberLocale(boughtCount, lang), color: '#34D399' },
    { label: 'PENDING', val: formatNumberLocale(pendingCount, lang), color: '#FB7185' },
    { label: 'BOUGHT AMT', val: formatNumberLocale(boughtAmount, lang), color: '#FCD34D' }
  ];
  const fColW = (cardWidth - 24) / 4;
  footerCols.forEach((col, i) => {
    const cx = pad + 12 + fColW * i + fColW / 2;
    ctx.font = `700 8.5px ${fontStack}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(col.label, cx, y + 15);

    ctx.font = `800 12px ${fontStack}`;
    ctx.fillStyle = col.color;
    ctx.fillText(col.val, cx, y + 32);
  });

  ctx.restore();

  // Outer card border
  drawRoundRect(ctx, pad, pad, cardWidth, cardHeight, 12);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode memo image'));
      },
      'image/png',
      1.0
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function copyBajarMemoAsImage(params: {
  date: string;
  items: BajarListItem[];
  totalAmount: number;
  boughtCount: number;
  pendingCount: number;
  boughtAmount: number;
  lang: 'en' | 'bn';
}): Promise<'clipboard' | 'shared' | 'downloaded'> {
  const blob = await renderBajarMemoToBlob(params);
  const shortDate = formatDateShortDemo(params.date, 'en').replace(/[^a-zA-Z0-9_-]/g, '-');
  const fileName = `bajar-memo-${shortDate}.png`;

  // 1. Primary: copy PNG directly to clipboard so user can paste anywhere
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'clipboard';
    } catch {
      // Fall through cleanly if browser/iframe restricts clipboard image write
    }
  }

  // 2. Mobile / Share Sheet fallback
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: `Bajar Memo (${formatDateShortDemo(params.date, 'en')})`
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // 3. Universal download fallback using base64 data URL (prevents "unknown protocol: blob" in Android/Capacitor)
  const dataUrl = await blobToDataUrl(blob);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return 'downloaded';
}

export async function downloadBajarMemoAsImage(params: {
  date: string;
  items: BajarListItem[];
  totalAmount: number;
  boughtCount: number;
  pendingCount: number;
  boughtAmount: number;
  lang: 'en' | 'bn';
}): Promise<void> {
  const blob = await renderBajarMemoToBlob(params);
  const shortDate = formatDateShortDemo(params.date, 'en').replace(/[^a-zA-Z0-9_-]/g, '-');
  const fileName = `bajar-memo-${shortDate}.png`;

  // 1. Try native Capacitor Share / Filesystem if running in Capacitor native app
  try {
    const isCapacitor =
      Boolean((window as any).Capacitor?.isNativePlatform?.()) ||
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:';

    if (isCapacitor) {
      const { Share } = await import('@capacitor/share');
      const { Filesystem, Directory } = await import('@capacitor/filesystem');

      const reader = new FileReader();
      const base64Data = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const res = reader.result as string;
          const base64 = res.split(',')[1] || res;
          resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const savedFile = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true
      });

      if (savedFile?.uri) {
        await Share.share({
          title: `Bajar Memo - ${shortDate}`,
          url: savedFile.uri,
          dialogTitle: 'Save or Share Bajar Memo'
        });
        return;
      }
    }
  } catch (err) {
    console.warn('Capacitor native share/save error:', err);
  }

  // 2. Web Share API fallback for mobile/modern browsers
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Bajar Memo (${shortDate})`
        });
        return;
      }
    } catch {}
  }

  // 3. Standard Web Browser download fallback using data URL anchor (safe in iframes/Android WebView)
  const dataUrl = await blobToDataUrl(blob);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}


