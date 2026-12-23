import {
  formatNumberLocale
} from './dateUtils';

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

export async function renderMonthlyStatementMemoToBlob(params: {
  monthLabel: string;
  dateRangeText: string;
  dayCount: number;
  savingsRate: string;
  incomeTotal: number;
  expenseTotal: number;
  balance: number;
  incomeCategories: Array<{ category: string; amount: number; ratio: string }>;
  expenseCategories: Array<{ category: string; amount: number; ratio: string }>;
  lang: 'en' | 'bn';
}): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas not supported');
  }

  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 350))]);
    }
  } catch {}

  const {
    monthLabel,
    dateRangeText,
    dayCount,
    savingsRate,
    incomeTotal,
    expenseTotal,
    balance,
    incomeCategories,
    expenseCategories,
    lang
  } = params;
  const fontStack = '"Hind Siliguri", system-ui, -apple-system, sans-serif';

  const pad = 16;
  const cardWidth = 540;
  const scale = 2.5;

  const maxRows = Math.max(incomeCategories.length, expenseCategories.length, 1);
  const rowH = 22;
  const tableRowsH = maxRows * rowH + 30;
  const cardHeight = 3 + 46 + 120 + tableRowsH + 20;
  const totalW = cardWidth + pad * 2;
  const totalH = cardHeight + pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalW * scale);
  canvas.height = Math.round(totalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.scale(scale, scale);

  // Outer backdrop
  ctx.fillStyle = '#121417';
  ctx.fillRect(0, 0, totalW, totalH);

  // Card background
  ctx.save();
  drawRoundRect(ctx, pad, pad, cardWidth, cardHeight, 14);
  ctx.fillStyle = '#171A21';
  ctx.fill();
  ctx.clip();

  // Top accent strip
  const grad = ctx.createLinearGradient(pad, pad, pad + cardWidth, pad);
  grad.addColorStop(0, 'rgba(52, 211, 153, 0.9)');
  grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.9)');
  grad.addColorStop(1, 'rgba(252, 211, 77, 0.9)');
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, cardWidth, 3);

  let y = pad + 3;

  // 1st Row: Month Name, Range, Day, Save
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.fillRect(pad, y, cardWidth, 44);

  // Month Name & Range
  ctx.font = `800 13.5px ${fontStack}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(monthLabel, pad + 14, y + 22);

  const monthLabelWidth = ctx.measureText(monthLabel).width;
  ctx.font = `600 10.5px ${fontStack}`;
  ctx.fillStyle = '#38BDF8';
  ctx.fillText(`(${dateRangeText})`, pad + 14 + monthLabelWidth + 8, y + 22);

  // Right badges: Day count & Save %
  const saveText = `Save ${savingsRate}%`;
  const dayText = dayCount > 0 ? `${dayCount} Days` : '';

  ctx.font = `700 10px ${fontStack}`;
  ctx.textAlign = 'right';

  // Save badge pill
  const saveW = ctx.measureText(saveText).width + 12;
  const saveX = pad + cardWidth - 14 - saveW;
  const saveH = 20;
  const saveY = y + 22 - saveH / 2;

  drawRoundRect(ctx, saveX, saveY, saveW, saveH, 5);
  ctx.fillStyle = Number(savingsRate) < 0 ? 'rgba(244, 63, 94, 0.18)' : 'rgba(16, 185, 129, 0.16)';
  ctx.fill();
  ctx.strokeStyle = Number(savingsRate) < 0 ? 'rgba(244, 63, 94, 0.35)' : 'rgba(16, 185, 129, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = Number(savingsRate) < 0 ? '#FB7185' : '#34D399';
  ctx.textAlign = 'center';
  ctx.fillText(saveText, saveX + saveW / 2, y + 22);

  // Day badge pill
  if (dayText) {
    const dayW = ctx.measureText(dayText).width + 12;
    const dayX = saveX - 6 - dayW;
    drawRoundRect(ctx, dayX, saveY, dayW, saveH, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    ctx.fillStyle = '#D4D4D8';
    ctx.fillText(dayText, dayX + dayW / 2, y + 22);
  }

  y += 44;

  // Dashed divider below 1st row
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(pad, y);
  ctx.lineTo(pad + cardWidth, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 10;

  // 2nd & 3rd Row: Financial Summary Box (Balance, Income, Expense like Summary Tab)
  const heroH = 100;
  const heroW = cardWidth - 20;
  const heroX = pad + 10;

  drawRoundRect(ctx, heroX, y, heroW, heroH, 10);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.stroke();

  // Balance section inside Hero
  ctx.font = `600 10px ${fontStack}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('BALANCE', heroX + 12, y + 10);

  ctx.font = `800 22px ${fontStack}`;
  ctx.fillStyle = balance < 0 ? '#FF8066' : '#FFFFFF';
  const balPrefix = balance < 0 ? '-' : '';
  ctx.fillText(`${balPrefix}৳${formatNumberLocale(Math.abs(balance), lang)}`, heroX + 12, y + 24);

  // Inset row for Income & Expense
  const insetY = y + 54;
  const insetH = 36;
  const insetW = heroW - 20;
  const insetX = heroX + 10;

  drawRoundRect(ctx, insetX, insetY, insetW, insetH, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.stroke();

  // Divider line inside inset
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(insetX + insetW / 2, insetY + 4);
  ctx.lineTo(insetX + insetW / 2, insetY + insetH - 4);
  ctx.stroke();

  // Income item
  ctx.font = `600 9px ${fontStack}`;
  ctx.fillStyle = '#9CA3AF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('INCOME', insetX + 12, insetY + 11);

  ctx.font = `800 13px ${fontStack}`;
  ctx.fillStyle = '#38BDF8';
  ctx.fillText(`+৳${formatNumberLocale(incomeTotal, lang)}`, insetX + 12, insetY + 25);

  // Expense item
  ctx.font = `600 9px ${fontStack}`;
  ctx.fillStyle = '#9CA3AF';
  ctx.fillText('EXPENSE', insetX + insetW / 2 + 12, insetY + 11);

  ctx.font = `800 13px ${fontStack}`;
  ctx.fillStyle = '#FF6B4A';
  ctx.fillText(`-৳${formatNumberLocale(expenseTotal, lang)}`, insetX + insetW / 2 + 12, insetY + 25);

  y += heroH + 12;

  // Bottom 2 Columns: Income (Left) & Expense (Right)
  const colW = (cardWidth - 26) / 2;
  const colH = tableRowsH;

  [
    {
      title: 'INCOME',
      items: incomeCategories,
      color: '#38BDF8',
      headerBg: 'rgba(56, 189, 248, 0.12)',
      borderBg: 'rgba(56, 189, 248, 0.25)',
      valColor: '#38BDF8'
    },
    {
      title: 'EXPENSE',
      items: expenseCategories,
      color: '#FF6B4A',
      headerBg: 'rgba(255, 107, 74, 0.12)',
      borderBg: 'rgba(255, 107, 74, 0.25)',
      valColor: '#FF6B4A'
    }
  ].forEach((col, colIdx) => {
    const cx = pad + 10 + colIdx * (colW + 6);

    drawRoundRect(ctx, cx, y, colW, colH, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.stroke();

    // Column Header Band
    ctx.fillStyle = col.headerBg;
    ctx.fillRect(cx, y, colW, 24);
    ctx.strokeStyle = col.borderBg;
    ctx.beginPath();
    ctx.moveTo(cx, y + 24);
    ctx.lineTo(cx + colW, y + 24);
    ctx.stroke();

    ctx.font = `800 9.5px ${fontStack}`;
    ctx.fillStyle = col.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${col.title} BREAKDOWN`, cx + 8, y + 12);

    // Table Header Row: Category | Amount | Ratio
    let rowY = y + 25;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.fillRect(cx, rowY, colW, 16);

    ctx.font = `700 8px ${fontStack}`;
    ctx.fillStyle = '#71717A';
    ctx.textAlign = 'left';
    ctx.fillText('CATEGORY', cx + 8, rowY + 8);

    ctx.textAlign = 'right';
    ctx.fillText('AMOUNT', cx + colW - 48, rowY + 8);
    ctx.fillText('RATIO', cx + colW - 8, rowY + 8);

    rowY += 16;

    if (col.items.length === 0) {
      ctx.font = `600 10px ${fontStack}`;
      ctx.fillStyle = '#71717A';
      ctx.textAlign = 'center';
      ctx.fillText('— No entries —', cx + colW / 2, rowY + 16);
    } else {
      col.items.forEach(it => {
        ctx.font = `600 10px ${fontStack}`;
        ctx.fillStyle = '#E4E4E7';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.category, cx + 8, rowY + 11, colW - 110);

        ctx.font = `700 10px ${fontStack}`;
        ctx.fillStyle = col.valColor;
        ctx.textAlign = 'right';
        ctx.fillText(formatNumberLocale(it.amount, lang), cx + colW - 48, rowY + 11);

        ctx.font = `600 9.5px ${fontStack}`;
        ctx.fillStyle = '#A1A1AA';
        ctx.fillText(`${it.ratio}%`, cx + colW - 8, rowY + 11);

        rowY += rowH;
      });
    }
  });

  ctx.restore();

  // Outer border
  drawRoundRect(ctx, pad, pad, cardWidth, cardHeight, 14);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode monthly statement image'));
      },
      'image/png',
      1.0
    );
  });
}

export async function copyMonthlyStatementAsImage(params: any): Promise<'clipboard' | 'shared' | 'downloaded'> {
  const blob = await renderMonthlyStatementMemoToBlob(params);
  const fileName = `monthly-statement-${params.monthLabel.replace(/[^a-zA-Z0-9_-]/g, '-')}.png`;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'clipboard';
    } catch {}
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Monthly Statement (${params.monthLabel})` });
        return 'shared';
      }
    } catch {}
  }

  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
  return 'downloaded';
}

export async function downloadMonthlyStatementAsImage(params: any): Promise<void> {
  const blob = await renderMonthlyStatementMemoToBlob(params);
  const fileName = `monthly-statement-${params.monthLabel.replace(/[^a-zA-Z0-9_-]/g, '-')}.png`;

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
          title: `Monthly Statement - ${params.monthLabel}`,
          url: savedFile.uri,
          dialogTitle: 'Save or Share Monthly Statement'
        });
        return;
      }
    }
  } catch (err) {
    console.warn('Capacitor native share/save error:', err);
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Monthly Statement (${params.monthLabel})` });
        return;
      }
    } catch {}
  }

  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}
