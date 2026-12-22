import { formatYen } from '../../shared/constants';
import type { ReceiptData } from '../../shared/types';
import { formatDateJst, formatTimeJst } from './format';

// A4縦 200DPI 相当の高解像度キャンバス（210mm x 297mm）
const PAGE_W_PX = 1654;
const PAGE_H_PX = 2339;
// A4縦 PDF ポイントサイズ（595.28 x 841.89 pt）
const PAGE_W_PT = 595.28;
const PAGE_H_PT = 841.89;

const SERIF_FONT = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Hiragino Sans", "Noto Sans JP", serif';
const SANS_FONT = '"Hiragino Sans", "Noto Sans JP", "Yu Gothic", -apple-system, sans-serif';

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const chars = Array.from(text);
  let line = '';
  let curY = y;
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, curY);
      line = ch;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/** 朱色の「大塚」丸印を Canvas へベクター描画 */
function drawOtsukaSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, issuerName: string): void {
  const clean = issuerName.replace(/\s+/g, '');
  const chars = Array.from(clean.slice(0, 2) || '大塚');
  const topChar = chars[0] ?? '大';
  const bottomChar = chars[1] ?? '';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-2.5 * Math.PI) / 180);

  // うっすら朱肉の背景
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(201, 42, 34, 0.04)';
  ctx.fill();

  // 外周リング
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = radius * 0.11;
  ctx.strokeStyle = '#c92a22';
  ctx.stroke();

  // 内側の繊細な補助リング
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.89, 0, Math.PI * 2);
  ctx.lineWidth = radius * 0.022;
  ctx.strokeStyle = 'rgba(201, 42, 34, 0.45)';
  ctx.stroke();

  ctx.fillStyle = '#c92a22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (bottomChar) {
    ctx.font = `900 ${Math.round(radius * 0.78)}px ${SERIF_FONT}`;
    ctx.save();
    ctx.scale(1.04, 0.94);
    ctx.fillText(topChar, 0, -radius * 0.37);
    ctx.fillText(bottomChar, 0, radius * 0.4);
    ctx.restore();
  } else {
    ctx.font = `900 ${Math.round(radius * 1.0)}px ${SERIF_FONT}`;
    ctx.fillText(topChar, 0, 2);
  }

  ctx.restore();
}

function formatHoursLabel(minutes: number): string {
  if (minutes <= 0) return '1回';
  const hrs = minutes / 60;
  const hrsText = Number.isInteger(hrs) ? `${hrs}時間` : `${hrs.toFixed(1)}時間`;
  return `${minutes}分（${hrsText}）`;
}

/** 領収書を A4 縦 Canvas に描画し JPEG バイト列を返す */
async function renderReceiptToJpegBytes(receipt: ReceiptData): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W_PX;
  canvas.height = PAGE_H_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PDF描画キャンバスの初期化に失敗しました');

  // 白紙背景
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W_PX, PAGE_H_PX);

  const marginX = 135;
  const contentW = PAGE_W_PX - marginX * 2;
  let y = 130;

  // 上部太線
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(marginX, y, contentW, 10);
  y += 46;

  // ヘッダー左右（ラベル・領収書番号・発行日）
  ctx.fillStyle = '#475569';
  ctx.font = `700 22px ${SANS_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('WELL_KAZU OFFICIAL RECEIPT', marginX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = `700 26px ${SERIF_FONT}`;
  ctx.fillText(`領収書番号：${receipt.receiptNumber ?? '発行待ち'}`, PAGE_W_PX - marginX, y);
  ctx.fillText(`発行日：${formatDateJst(receipt.issuedAt)}`, PAGE_W_PX - marginX, y + 40);

  // タイトル「領 収 書」
  y += 145;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 76px ${SERIF_FONT}`;
  ctx.fillText('領　収　書', PAGE_W_PX / 2, y);

  // タイトル下線
  ctx.fillRect(PAGE_W_PX / 2 - 190, y + 26, 380, 5);
  y += 145;

  // 宛名
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 48px ${SERIF_FONT}`;
  ctx.fillText(receipt.recipientName, marginX, y);
  const nameLineW = Math.min(contentW * 0.68, Math.max(580, ctx.measureText(receipt.recipientName).width + 130));
  ctx.textAlign = 'right';
  ctx.font = `700 40px ${SERIF_FONT}`;
  ctx.fillText('様', marginX + nameLineW, y);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(marginX, y + 18, nameLineW, 4);

  y += 72;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e293b';
  ctx.font = `700 30px ${SERIF_FONT}`;
  ctx.fillText('下記正に領収いたしました。', marginX, y);

  // 領収金額ボックス
  y += 70;
  const boxH = 148;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(marginX, y, contentW, boxH);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeRect(marginX, y, contentW, boxH);

  ctx.fillStyle = '#334155';
  ctx.font = `900 30px ${SERIF_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('金額（税込）', marginX + 46, y + boxH / 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = `900 68px ${SERIF_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${formatYen(receipt.amount)} -`, PAGE_W_PX - marginX - 46, y + boxH / 2 + 2);
  ctx.textBaseline = 'alphabetic';

  // 但し書き
  y += boxH + 86;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = `900 30px ${SERIF_FONT}`;
  ctx.fillText('但', marginX, y);
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 30px ${SERIF_FONT}`;
  const afterProvisoY = drawWrappedText(ctx, receipt.description, marginX + 64, y, contentW - 64, 44);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(marginX, afterProvisoY - 12, contentW, 2);

  // 明細テーブル
  y = afterProvisoY + 72;
  ctx.fillStyle = '#334155';
  ctx.font = `900 28px ${SERIF_FONT}`;
  ctx.fillText('ご利用明細', marginX, y);
  y += 24;

  const w0 = 300;
  const w1 = 484;
  const w2 = 210;
  const w3 = 195;
  const w4 = 195;
  const colW = [w0, w1, w2, w3, w4] as const;
  const x0 = marginX;
  const x1 = x0 + w0;
  const x2 = x1 + w1;
  const x3 = x2 + w2;
  const x4 = x3 + w3;
  const colX = [x0, x1, x2, x3, x4] as const;
  const headerH = 74;
  const rowH = 156;
  const totalH = 82;

  // ヘッダー行背景
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(marginX, y, contentW, headerH);

  // 合計行背景
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(marginX, y + headerH + rowH, contentW, totalH);

  // テーブル罫線
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.strokeRect(marginX, y, contentW, headerH + rowH + totalH);
  // 横線
  ctx.beginPath();
  ctx.moveTo(marginX, y + headerH);
  ctx.lineTo(marginX + contentW, y + headerH);
  ctx.moveTo(marginX, y + headerH + rowH);
  ctx.lineTo(marginX + contentW, y + headerH + rowH);
  ctx.stroke();

  // 縦線（ヘッダー＆明細行）
  ctx.beginPath();
  for (let i = 1; i < colX.length; i++) {
    const cx = colX[i] ?? marginX;
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, i === colX.length - 1 ? y + headerH + rowH + totalH : y + headerH + rowH);
  }
  ctx.stroke();

  // ヘッダー文字
  const headers = ['ご利用日時', '内容', '数量・時間', '単価', '金額'] as const;
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 26px ${SERIF_FONT}`;
  ctx.textBaseline = 'middle';
  headers.forEach((h, i) => {
    const x = colX[i] ?? marginX;
    const w = colW[i] ?? 180;
    if (i <= 1) {
      ctx.textAlign = 'left';
      ctx.fillText(h, x + 18, y + headerH / 2);
    } else if (i === 2) {
      ctx.textAlign = 'center';
      ctx.fillText(h, x + w / 2, y + headerH / 2);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(h, x + w - 18, y + headerH / 2);
    }
  });

  // 明細行データ
  const rowTop = y + headerH;
  const dateText = formatDateJst(receipt.eventStartAt);
  const timeRange = `${formatTimeJst(receipt.eventStartAt)}〜${formatTimeJst(receipt.eventEndAt)}`;
  const quantityLabel = receipt.eventType === 'personal' ? formatHoursLabel(receipt.durationMinutes) : '1回';
  const unitPriceLabel =
    receipt.eventType === 'personal' && receipt.hourlyRate
      ? `${formatYen(receipt.hourlyRate)}/h`
      : formatYen(receipt.amount);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 26px ${SERIF_FONT}`;
  ctx.fillText(dateText, x0 + 18, rowTop + 62);
  ctx.fillStyle = '#475569';
  ctx.font = `700 23px ${SERIF_FONT}`;
  ctx.fillText(timeRange, x0 + 18, rowTop + 104);

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 26px ${SERIF_FONT}`;
  const nextTitleY = drawWrappedText(ctx, receipt.eventTitle, x1 + 18, rowTop + 56, w1 - 36, 36);
  if (receipt.venue) {
    ctx.fillStyle = '#475569';
    ctx.font = `700 22px ${SERIF_FONT}`;
    drawWrappedText(ctx, `会場：${receipt.venue}`, x1 + 18, nextTitleY + 6, w1 - 36, 30);
  }

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 25px ${SERIF_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(quantityLabel, x2 + w2 / 2, rowTop + rowH / 2);

  ctx.textAlign = 'right';
  ctx.fillText(unitPriceLabel, x3 + w3 - 18, rowTop + rowH / 2);

  ctx.font = `900 28px ${SERIF_FONT}`;
  ctx.fillText(formatYen(receipt.amount), x4 + w4 - 18, rowTop + rowH / 2);

  // 合計行
  const totalTop = rowTop + rowH;
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 28px ${SERIF_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('合計金額（税込）', x4 - 24, totalTop + totalH / 2);
  ctx.font = `900 32px ${SERIF_FONT}`;
  ctx.fillText(formatYen(receipt.amount), x4 + w4 - 18, totalTop + totalH / 2);

  // 下部エリア（収入印紙枠 ＆ 発行元＋大塚印鑑）
  const footerTop = Math.max(totalTop + totalH + 150, 1740);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, footerTop);
  ctx.lineTo(PAGE_W_PX - marginX, footerTop);
  ctx.stroke();

  // 左側：収入印紙欄（破線）
  const stampY = footerTop + 56;
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.strokeRect(marginX, stampY, 270, 175);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#475569';
  ctx.font = `700 24px ${SERIF_FONT}`;
  ctx.fillText('収入印紙', marginX + 135, stampY + 72);
  ctx.font = `700 19px ${SANS_FONT}`;
  ctx.fillStyle = '#64748b';
  ctx.fillText(receipt.amount >= 50000 ? '貼付欄' : '※5万円未満非課税', marginX + 135, stampY + 114);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#64748b';
  ctx.font = `700 21px ${SANS_FONT}`;
  ctx.fillText('※本書は電子領収書として発行されています。', marginX, stampY + 230);
  ctx.fillText('※内容にお心当たりがない場合は発行元までご連絡ください。', marginX, stampY + 266);

  // 右側：発行元情報＋大塚印鑑
  const issuerX = PAGE_W_PX - marginX - 580;
  let iy = stampY + 28;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = `900 24px ${SANS_FONT}`;
  ctx.fillText('WELL_KAZU', issuerX, iy);

  iy += 48;
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 28px ${SERIF_FONT}`;
  ctx.fillText(`〒${receipt.issuerPostalCode}`, issuerX, iy);

  iy += 44;
  iy = drawWrappedText(ctx, receipt.issuerAddress, issuerX, iy, 540, 40);

  iy += 36;
  ctx.font = `900 40px ${SERIF_FONT}`;
  ctx.fillText(receipt.issuerName, issuerX, iy);

  // 「大塚」丸印を氏名の右端へ自然に押印（文字を読みやすく保ちつつ軽く重ねる）
  const nameWidth = ctx.measureText(receipt.issuerName).width;
  const sealCx = Math.min(PAGE_W_PX - marginX - 64, issuerX + nameWidth + 68);
  const sealCy = iy - 16;
  drawOtsukaSeal(ctx, sealCx, sealCy, 60, receipt.issuerName);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('領収書画像の生成に失敗しました'));
      },
      'image/jpeg',
      0.94,
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * JPEG バイト列を単一ページ A4 縦の標準 PDF 1.4 バイナリへ組み立てる（外部依存なし）。
 */
function buildSinglePageA4PdfFromJpeg(jpegBytes: Uint8Array, widthPx: number, heightPx: number): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(enc.encode(s));

  const offsets: number[] = [0]; // obj 0 は free

  // PDF 1.4 ヘッダー（バイナリコメント付き）
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Obj 1: Catalog
  offsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Obj 3: Page (A4 portrait)
  offsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W_PT.toFixed(2)} ${PAGE_H_PT.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  // Obj 4: Image XObject (DCTDecode / JPEG)
  offsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Obj 5: Content stream
  const contentStream = `q\n${PAGE_W_PT.toFixed(2)} 0 0 ${PAGE_H_PT.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = enc.encode(contentStream);
  offsets.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // xref テーブル
  const xrefOffset = offset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    const off = offsets[i] ?? 0;
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const ch of chunks) {
    out.set(ch, pos);
    pos += ch.length;
  }
  return out;
}

export async function renderReceiptToJpegBlob(receipt: ReceiptData): Promise<Blob> {
  const jpegBytes = await renderReceiptToJpegBytes(receipt);
  const copy = new Uint8Array(jpegBytes.length);
  copy.set(jpegBytes);
  return new Blob([copy.buffer], { type: 'image/jpeg' });
}

export async function generateReceiptPdfBlob(receipt: ReceiptData): Promise<Blob> {
  const jpegBytes = await renderReceiptToJpegBytes(receipt);
  const pdfBytes = buildSinglePageA4PdfFromJpeg(jpegBytes, PAGE_W_PX, PAGE_H_PX);
  const copy = new Uint8Array(pdfBytes.length);
  copy.set(pdfBytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export function buildReceiptFileName(receipt: ReceiptData): string {
  const d = new Date(receipt.eventStartAt);
  const jst = Number.isNaN(d.getTime()) ? new Date() : new Date(d.getTime() + 9 * 3600_000);
  const ymd = jst.toISOString().slice(0, 10).replaceAll('-', '');
  const no = receipt.receiptNumber ? receipt.receiptNumber.replace(/[^A-Za-z0-9_-]/g, '') : ymd;
  return `領収書_${ymd}_${no}.pdf`;
}

export async function downloadReceiptPdf(receipt: ReceiptData): Promise<void> {
  const blob = await generateReceiptPdfBlob(receipt);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = buildReceiptFileName(receipt);
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}
