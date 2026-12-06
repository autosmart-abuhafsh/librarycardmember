import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { AppSettings, MemberCardConfig, UserProfile } from '../types';
import {
  A4_MM,
  buildQrVerificationPayload,
  calculateA4CardGrid,
  CR80_MM,
  CR80_PX_300DPI,
  formatDateId,
  OFFICIAL_LOGO_PATH,
} from '../utils/domain';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawContainImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  boxW: number,
  boxH: number
) {
  const ratio = Math.min(boxW / img.width, boxH / img.height);
  const drawW = img.width * ratio;
  const drawH = img.height * ratio;
  const dx = x + (boxW - drawW) / 2;
  const dy = y + (boxH - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  boxW: number,
  boxH: number
) {
  const ratio = Math.max(boxW / img.width, boxH / img.height);
  const drawW = img.width * ratio;
  const drawH = img.height * ratio;
  const dx = x + (boxW - drawW) / 2;
  const dy = y + (boxH - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

export async function renderMemberCardCanvas(params: {
  user: UserProfile;
  card: MemberCardConfig;
  settings: AppSettings;
}): Promise<HTMLCanvasElement> {
  const { user, card, settings } = params;
  const W = CR80_PX_300DPI.width; // 1011
  const H = CR80_PX_300DPI.height; // 638

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak tersedia.');

  const isCharcoal = card.templateId === 'executive-charcoal';
  const isMinimal = card.templateId === 'minimal-white';

  // Background fill
  if (isCharcoal) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#2B2D31');
    grad.addColorStop(1, '#3D4148');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else if (isMinimal) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
  } else {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.55, '#F2FAFE');
    grad.addColorStop(1, '#DFF2FC');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle globe-inspired geometric arcs on right
  ctx.save();
  ctx.strokeStyle = isCharcoal ? 'rgba(93, 185, 234, 0.14)' : 'rgba(93, 185, 234, 0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(W - 90, H / 2 + 20, 170 + i * 55, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(W - 90, H / 2 + 20, 140, 280, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Top color accent strip
  ctx.fillStyle = '#5DB9EA';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillStyle = '#ED1F25';
  ctx.fillRect(0, 0, 250, 16);
  ctx.fillStyle = '#FFF400';
  ctx.fillRect(250, 0, 75, 16);

  // Header band
  const logoImg =
    (await loadImage(settings.logoURL || OFFICIAL_LOGO_PATH)) ||
    (await loadImage(OFFICIAL_LOGO_PATH));

  if (logoImg) {
    // White backdrop frame for official logo legibility on charcoal or sky backgrounds
    ctx.save();
    drawRoundedRect(ctx, 44, 42, 118, 118, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isCharcoal ? 'rgba(255,255,255,0.2)' : 'rgba(93, 185, 234, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    drawContainImage(ctx, logoImg, 52, 50, 102, 102);
  }

  // Brand & Card Title
  ctx.fillStyle = isCharcoal ? '#FFFFFF' : '#35373B';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(settings.brandName || 'AUTOSMART EDUCATION SERVICE', 182, 86);

  ctx.fillStyle = '#5DB9EA';
  ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MEMBER CARD', 182, 118);

  ctx.fillStyle = isCharcoal ? 'rgba(255,255,255,0.68)' : '#64748B';
  ctx.font = '500 14px "DM Sans", sans-serif';
  ctx.fillText(settings.registrationNote || 'Reg. DEPDIKNAS NO. : 421.9/06/3503/420.304/2004', 182, 146);

  // Status badge top right
  const statusText = (card.cardStatus || user.status).toUpperCase();
  const statusBg =
    statusText === 'ACTIVE'
      ? '#16A34A'
      : statusText === 'SUSPENDED'
      ? '#ED1F25'
      : '#64748B';
  ctx.save();
  drawRoundedRect(ctx, W - 186, 48, 142, 42, 10);
  ctx.fillStyle = statusBg;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(statusText, W - 115, 75);
  ctx.restore();

  // Horizontal hairline divider
  ctx.fillStyle = isCharcoal ? 'rgba(255,255,255,0.14)' : 'rgba(53,55,59,0.12)';
  ctx.fillRect(44, 180, W - 88, 2);

  // Photo box (left)
  let infoLeftX = 48;
  if (card.showPhoto) {
    const px = 48;
    const py = 212;
    const pw = 196;
    const ph = 242;

    ctx.save();
    drawRoundedRect(ctx, px, py, pw, ph, 16);
    ctx.fillStyle = isCharcoal ? '#222428' : '#EAF6FD';
    ctx.fill();
    ctx.strokeStyle = '#5DB9EA';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.clip();

    const photoImg = user.photoURL ? await loadImage(user.photoURL) : null;
    if (photoImg) {
      drawCoverImage(ctx, photoImg, px, py, pw, ph);
    } else {
      // Crisp initials fallback
      const initials = user.fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('');
      ctx.fillStyle = isCharcoal ? '#5DB9EA' : '#35373B';
      ctx.font = '700 64px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(initials || 'AS', px + pw / 2, py + ph / 2 + 22);
    }
    ctx.restore();
    infoLeftX = 276;
  }

  // Member Identity Info
  const maxTextW = card.showQR ? W - infoLeftX - 240 : W - infoLeftX - 56;
  ctx.fillStyle = isCharcoal ? 'rgba(255,255,255,0.62)' : '#64748B';
  ctx.font = '600 15px "DM Sans", sans-serif';
  ctx.fillText('NAMA LENGKAP', infoLeftX, 232);

  ctx.fillStyle = isCharcoal ? '#FFFFFF' : '#35373B';
  ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(user.fullName, infoLeftX, 274, maxTextW);

  // Member ID
  ctx.fillStyle = isCharcoal ? 'rgba(255,255,255,0.62)' : '#64748B';
  ctx.font = '600 15px "DM Sans", sans-serif';
  ctx.fillText('ID MEMBER', infoLeftX, 326);

  ctx.fillStyle = '#5DB9EA';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText(user.memberId, infoLeftX, 364, maxTextW);

  // Category, Join Date, Expiry Date grid
  const rowY = 422;
  ctx.fillStyle = isCharcoal ? 'rgba(255,255,255,0.62)' : '#64748B';
  ctx.font = '600 14px "DM Sans", sans-serif';
  ctx.fillText('KATEGORI', infoLeftX, rowY);
  ctx.fillText('BERGABUNG', infoLeftX + 185, rowY);
  ctx.fillText('MASA BERLAKU', infoLeftX + 365, rowY);

  ctx.fillStyle = isCharcoal ? '#FFFFFF' : '#35373B';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(user.memberCategory || 'Reguler', infoLeftX, rowY + 32, 170);
  ctx.fillText(formatDateId(user.joinDate), infoLeftX + 185, rowY + 32, 165);
  ctx.fillText(
    card.expiryDate || user.expiryDate ? formatDateId(card.expiryDate || user.expiryDate) : 'Seumur Hidup',
    infoLeftX + 365,
    rowY + 32,
    185
  );

  // QR Code (right)
  if (card.showQR) {
    const qrSize = 172;
    const qx = W - qrSize - 48;
    const qy = 228;

    ctx.save();
    drawRoundedRect(ctx, qx - 12, qy - 12, qrSize + 24, qrSize + 48, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isCharcoal ? 'rgba(255,255,255,0.2)' : '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    const qrCanvas = document.createElement('canvas');
    const payload = buildQrVerificationPayload({
      memberId: user.memberId,
      fullName: user.fullName,
      memberCategory: user.memberCategory,
      status: card.cardStatus || user.status,
      expiryDate: card.expiryDate || user.expiryDate,
    });
    await QRCode.toCanvas(qrCanvas, payload, {
      width: qrSize,
      margin: 1,
      color: { dark: '#35373B', light: '#FFFFFF' },
    });
    ctx.drawImage(qrCanvas, qx, qy, qrSize, qrSize);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('VERIFIKASI RESMI', qx + qrSize / 2, qy + qrSize + 22);
    ctx.restore();
  }

  // Bottom bar
  ctx.fillStyle = isCharcoal ? '#222428' : '#35373B';
  ctx.fillRect(0, H - 72, W, 72);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    card.customNote || 'Kartu identitas resmi anggota portal digital Autosmart Member Hub',
    48,
    H - 30,
    W - 260
  );

  ctx.fillStyle = '#FFF400';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('AUTOSMART HUB', W - 48, H - 30);
  ctx.textAlign = 'left';

  return canvas;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadMemberCardPng(params: {
  user: UserProfile;
  card: MemberCardConfig;
  settings: AppSettings;
}): Promise<void> {
  const canvas = await renderMemberCardCanvas(params);
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Gagal menghasilkan gambar PNG.'));
        return;
      }
      triggerBlobDownload(blob, `MemberCard-${params.user.memberId}.png`);
      resolve();
    }, 'image/png');
  });
}

export async function downloadMemberCardJpg(params: {
  user: UserProfile;
  card: MemberCardConfig;
  settings: AppSettings;
}): Promise<void> {
  const canvas = await renderMemberCardCanvas(params);
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal menghasilkan gambar JPG.'));
          return;
        }
        triggerBlobDownload(blob, `MemberCard-${params.user.memberId}.jpg`);
        resolve();
      },
      'image/jpeg',
      0.95
    );
  });
}

export async function downloadMemberCardPdfSingle(params: {
  user: UserProfile;
  card: MemberCardConfig;
  settings: AppSettings;
}): Promise<void> {
  const canvas = await renderMemberCardCanvas(params);
  const dataUrl = canvas.toDataURL('image/png');
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [CR80_MM.width, CR80_MM.height],
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, CR80_MM.width, CR80_MM.height, undefined, 'FAST');
  pdf.save(`MemberCard-${params.user.memberId}-CR80.pdf`);
}

export async function downloadMemberCardsPdfA4(params: {
  items: { user: UserProfile; card: MemberCardConfig }[];
  settings: AppSettings;
  marginMm: number;
  gapMm: number;
  copiesPerSingleCard?: number;
}): Promise<void> {
  const { items, settings, marginMm, gapMm, copiesPerSingleCard = 1 } = params;
  const grid = calculateA4CardGrid(marginMm, gapMm);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Expand items if printing multiple copies of one card
  const expanded =
    items.length === 1 && copiesPerSingleCard > 1
      ? Array.from({ length: copiesPerSingleCard }, () => items[0])
      : items;

  const cache = new Map<string, string>();

  for (let idx = 0; idx < expanded.length; idx++) {
    const slotIndex = idx % grid.cardsPerPage;
    if (idx > 0 && slotIndex === 0) {
      pdf.addPage('a4', 'portrait');
    }

    if (slotIndex === 0) {
      pdf.setFontSize(8);
      pdf.setTextColor(120, 120, 120);
      pdf.text(
        `${settings.brandName} · Layout Cetak A4 CR80 (${CR80_MM.width}×${CR80_MM.height} mm)`,
        marginMm,
        Math.max(6, marginMm - 3)
      );
    }

    const entry = expanded[idx];
    let imgData = cache.get(entry.user.uid);
    if (!imgData) {
      const canvas = await renderMemberCardCanvas({
        user: entry.user,
        card: entry.card,
        settings,
      });
      imgData = canvas.toDataURL('image/png');
      cache.set(entry.user.uid, imgData);
    }

    const pos = grid.positions[slotIndex];
    pdf.addImage(imgData, 'PNG', pos.xMm, pos.yMm, CR80_MM.width, CR80_MM.height, undefined, 'FAST');

    // Subtle cut guides around CR80 card
    pdf.setDrawColor(190, 196, 205);
    pdf.setLineWidth(0.15);
    pdf.rect(pos.xMm, pos.yMm, CR80_MM.width, CR80_MM.height);
  }

  const fileLabel =
    items.length === 1 ? `MemberCard-${items[0].user.memberId}-A4.pdf` : `Autosmart-MemberCards-A4.pdf`;
  pdf.save(fileLabel);
}

export const A4_PAGE_DIMENSIONS = A4_MM;
