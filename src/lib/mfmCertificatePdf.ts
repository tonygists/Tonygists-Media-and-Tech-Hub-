import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import JSZip from 'jszip';
import type { MfmCertificateRecord } from '../types';
import {
  MFM_OFFICIAL_BRANDING,
  MFM_TOPICS_HEADING,
  buildMfmVerificationUrl,
  formatDisplayDateLong,
  formatMfmCertificateTypeLabel,
  formatMfmTrainingTopics,
  parseMfmTrainingTopics,
} from './mfmCertificateHelpers';
import {
  MFM_OFFICIAL_LOGO_DATA_URI,
  MFM_OFFICIAL_LOGO_HEIGHT,
  MFM_OFFICIAL_LOGO_WIDTH,
} from './mfmLogoAsset';

// Official MFM Certificate Palette: Deep Navy Blue, Pure Ivory/White, and Ceremonial Gold
const NAVY_DARK: [number, number, number] = [15, 30, 61]; // #0F1E3D
const NAVY_MID: [number, number, number] = [24, 52, 102]; // #183466
const GOLD_RICH: [number, number, number] = [184, 141, 24]; // #B88D18
const GOLD_LIGHT: [number, number, number] = [232, 206, 128]; // #E8CE80
const IVORY_BG: [number, number, number] = [253, 252, 248]; // #FDFCF8
const TEXT_DARK: [number, number, number] = [20, 32, 56]; // #142038
const TEXT_MUTED: [number, number, number] = [78, 92, 118]; // #4E5C76
const CRIMSON: [number, number, number] = [185, 28, 28];

/**
 * Computes auto-fitted font size & wrapped lines so long student names
 * and long training titles never overlap adjacent blocks or borders.
 */
function fitTextLines(
  doc: jsPDF,
  text: string,
  options: {
    fontName: 'times' | 'helvetica' | 'courier';
    fontStyle: 'normal' | 'bold' | 'italic' | 'bolditalic';
    maxWidthMm: number;
    maxLines: number;
    startFontSize: number;
    minFontSize: number;
  }
): { fontSize: number; lines: string[]; lineHeightMm: number } {
  let size = options.startFontSize;
  let lines: string[] = [text];

  while (size >= options.minFontSize) {
    doc.setFont(options.fontName, options.fontStyle);
    doc.setFontSize(size);
    lines = doc.splitTextToSize(text, options.maxWidthMm);
    if (lines.length <= options.maxLines) {
      return {
        fontSize: size,
        lines,
        lineHeightMm: size * 0.42,
      };
    }
    size -= 1;
  }

  doc.setFont(options.fontName, options.fontStyle);
  doc.setFontSize(options.minFontSize);
  const clamped = doc.splitTextToSize(text, options.maxWidthMm).slice(0, options.maxLines);
  return {
    fontSize: options.minFontSize,
    lines: clamped,
    lineHeightMm: options.minFontSize * 0.42,
  };
}

/**
 * Draws a crisp vector QR code directly with jsPDF rectangles.
 * Zero DOM/canvas dependency so it works identically in browsers, Node, and Cloudflare Workers.
 */
function drawVectorQrCode(
  doc: jsPDF,
  value: string,
  xMm: number,
  yMm: number,
  sizeMm: number
): void {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const quietModules = 2;
  const totalModules = moduleCount + quietModules * 2;
  const cellMm = sizeMm / totalModules;

  // White backing card with fine gold/navy border
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...GOLD_RICH);
  doc.setLineWidth(0.35);
  doc.rect(xMm, yMm, sizeMm, sizeMm, 'FD');

  doc.setFillColor(...NAVY_DARK);
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.get(row, col)) {
        const px = xMm + (col + quietModules) * cellMm;
        const py = yMm + (row + quietModules) * cellMm;
        doc.rect(px, py, cellMm + 0.03, cellMm + 0.03, 'F');
      }
    }
  }
}

function drawCornerOrnament(doc: jsPDF, x: number, y: number, dx: number, dy: number): void {
  doc.setDrawColor(...GOLD_RICH);
  doc.setLineWidth(0.6);
  doc.line(x, y, x + dx * 12, y);
  doc.line(x, y, x, y + dy * 12);
  doc.line(x + dx * 2.5, y + dy * 2.5, x + dx * 9, y + dy * 2.5);
  doc.line(x + dx * 2.5, y + dy * 2.5, x + dx * 2.5, y + dy * 9);
}

export function buildMfmCertificatePdfDocument(
  cert: MfmCertificateRecord,
  origin: string = 'https://www.tonygists.name.ng'
): jsPDF {
  const isPortrait = String(cert.template || '').toLowerCase() === 'official_mfm_portrait';
  const doc = new jsPDF({
    orientation: isPortrait ? 'portrait' : 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = isPortrait ? 210 : 297;
  const pageH = isPortrait ? 297 : 210;
  const centerX = pageW / 2;

  // 1. Warm Ivory Parchment Background
  doc.setFillColor(...IVORY_BG);
  doc.rect(0, 0, pageW, pageH, 'F');

  // 2. Subtle Navy & Gold Perimeter Framing
  doc.setDrawColor(...NAVY_DARK);
  doc.setLineWidth(2.4);
  doc.rect(7.5, 7.5, pageW - 15, pageH - 15, 'S');

  doc.setDrawColor(...GOLD_RICH);
  doc.setLineWidth(0.75);
  doc.rect(11, 11, pageW - 22, pageH - 22, 'S');

  doc.setDrawColor(...NAVY_MID);
  doc.setLineWidth(0.3);
  doc.rect(13, 13, pageW - 26, pageH - 26, 'S');

  // Ornamental gold corner flourishes
  drawCornerOrnament(doc, 15, 15, 1, 1);
  drawCornerOrnament(doc, pageW - 15, 15, -1, 1);
  drawCornerOrnament(doc, 15, pageH - 15, 1, -1);
  drawCornerOrnament(doc, pageW - 15, pageH - 15, -1, -1);

  // 3. Official MFM Navy Header Band
  const headerH = isPortrait ? 44 : 33;
  doc.setFillColor(...NAVY_DARK);
  doc.rect(16, 16, pageW - 32, headerH, 'F');

  doc.setDrawColor(...GOLD_RICH);
  doc.setLineWidth(0.9);
  doc.line(16, 16 + headerH + 0.5, pageW - 16, 16 + headerH + 0.5);

  // Official MFM Logo Emblem on left side of header (for all existing and new certificates)
  const logoCenterX = isPortrait ? centerX : 34;
  const logoCenterY = isPortrait ? 26.5 : 32.5;
  const logoH = isPortrait ? 14.5 : 20.5;
  const logoW = (logoH * MFM_OFFICIAL_LOGO_WIDTH) / MFM_OFFICIAL_LOGO_HEIGHT;
  const logoX = logoCenterX - logoW / 2;
  const logoY = logoCenterY - logoH / 2;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...GOLD_RICH);
  doc.setLineWidth(0.75);
  doc.roundedRect(logoX - 0.8, logoY - 0.8, logoW + 1.6, logoH + 1.6, 2.8, 2.8, 'FD');
  doc.addImage(MFM_OFFICIAL_LOGO_DATA_URI, 'PNG', logoX, logoY, logoW, logoH);

  // Official Institutional 4-Line Heading (prominent & exact per requirements)
  const institutionHeading = (cert.institutionName || '').trim() || MFM_OFFICIAL_BRANDING.institution;
  const headingX = isPortrait ? centerX : centerX + 5;
  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(isPortrait ? 12 : institutionHeading.length > 44 ? 12.2 : 14.5);
  doc.text(institutionHeading.toUpperCase(), headingX, isPortrait ? 40 : 24.5, { align: 'center' });

  doc.setTextColor(...GOLD_LIGHT);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPortrait ? 9 : 10.2);
  doc.text(MFM_OFFICIAL_BRANDING.headquarters, headingX, isPortrait ? 45.5 : 31, { align: 'center' });

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isPortrait ? 8 : 8.8);
  doc.text(MFM_OFFICIAL_BRANDING.address, headingX, isPortrait ? 50.5 : 37, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPortrait ? 9.2 : 10.4);
  doc.text(MFM_OFFICIAL_BRANDING.department, headingX, isPortrait ? 56.2 : 44.2, { align: 'center' });

  // 4. Certificate Category Title
  const certTypeLabel = formatMfmCertificateTypeLabel(
    cert.certificateType,
    cert.categoryLabel
  ).toUpperCase();
  const titleY = isPortrait ? 84 : 62.5;
  doc.setTextColor(...NAVY_DARK);
  doc.setFont('times', 'bold');
  doc.setFontSize(isPortrait ? 19.5 : certTypeLabel.length > 30 ? 18.5 : 22);
  doc.text(certTypeLabel, centerX, titleY, { align: 'center' });

  // Gold horizontal divider beneath title
  doc.setDrawColor(...GOLD_RICH);
  doc.setLineWidth(0.7);
  doc.line(centerX - 58, titleY + 3.8, centerX + 58, titleY + 3.8);

  // 5. Presentation Line
  doc.setTextColor(...TEXT_MUTED);
  doc.setFont('times', 'italic');
  doc.setFontSize(11.5);
  doc.text('This is to officially certify that', centerX, isPortrait ? 108 : 75, { align: 'center' });

  // 6. Student's Full Name (Auto-fitted to prevent overflow/collision)
  const fittedName = fitTextLines(doc, cert.studentName.trim(), {
    fontName: 'times',
    fontStyle: 'bold',
    maxWidthMm: isPortrait ? 160 : 225,
    maxLines: 2,
    startFontSize: isPortrait ? 25 : 27,
    minFontSize: 16,
  });

  let cursorY = isPortrait ? (fittedName.lines.length === 1 ? 128 : 122) : fittedName.lines.length === 1 ? 89 : 85;
  doc.setTextColor(...NAVY_DARK);
  doc.setFont('times', 'bold');
  doc.setFontSize(fittedName.fontSize);
  for (let i = 0; i < fittedName.lines.length; i++) {
    doc.text(fittedName.lines[i], centerX, cursorY + i * fittedName.lineHeightMm, {
      align: 'center',
    });
  }

  const nameBottomY =
    cursorY + (fittedName.lines.length - 1) * fittedName.lineHeightMm + 3.2;

  // Gold underline beneath Student Name
  doc.setDrawColor(...GOLD_RICH);
  doc.setLineWidth(0.5);
  doc.line(centerX - 75, nameBottomY, centerX + 75, nameBottomY);

  // 7. Participation / Completion Statement
  const actionPhrase =
    cert.certificateType === 'attendance'
      ? 'faithfully attended and participated in the training covering'
      : 'successfully completed all requirements for the training covering';

  const statementY = nameBottomY + (isPortrait ? 8 : 6.8);
  doc.setTextColor(...TEXT_DARK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isPortrait ? 10.6 : 10.2);
  doc.text(actionPhrase, centerX, statementY, { align: 'center' });

  // 8. Training Programme / Topics Covered Heading + Auto-fitted Topics List
  const parsedTopics = parseMfmTrainingTopics(cert.trainingTitle, cert.trainingTopics);
  const displayTrainingText =
    parsedTopics.length > 0 ? formatMfmTrainingTopics(parsedTopics) : cert.trainingTitle.trim();

  const headingY = statementY + (isPortrait ? 6.2 : 5.2);
  doc.setTextColor(...GOLD_RICH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text(MFM_TOPICS_HEADING.toUpperCase(), centerX, headingY, { align: 'center' });

  const charLen = displayTrainingText.length;
  const startFontSize =
    charLen > 380
      ? isPortrait ? 9.8 : 9.4
      : charLen > 240
      ? isPortrait ? 11.2 : 10.8
      : charLen > 120
      ? isPortrait ? 13 : 12.8
      : isPortrait ? 16 : 16.8;

  const fittedTraining = fitTextLines(doc, displayTrainingText, {
    fontName: 'times',
    fontStyle: 'bold',
    maxWidthMm: isPortrait ? 172 : 242,
    maxLines: isPortrait ? 9 : 7,
    startFontSize,
    minFontSize: 7.4,
  });

  const trainingStartY = headingY + (fittedTraining.lines.length >= 4 ? 4.4 : 5.2);
  doc.setTextColor(...NAVY_MID);
  doc.setFont('times', 'bold');
  doc.setFontSize(fittedTraining.fontSize);
  for (let i = 0; i < fittedTraining.lines.length; i++) {
    doc.text(fittedTraining.lines[i], centerX, trainingStartY + i * fittedTraining.lineHeightMm, {
      align: 'center',
    });
  }

  const hasRemarks = Boolean(cert.remarks && cert.remarks.trim());
  const maxDateY = isPortrait ? (hasRemarks ? 204 : 210) : (hasRemarks ? 142.5 : 146.5);
  const computedTrainingBottom =
    trainingStartY + (fittedTraining.lines.length - 1) * fittedTraining.lineHeightMm + (fittedTraining.lines.length >= 4 ? 5.2 : 6.4);
  const trainingBottomY = Math.min(computedTrainingBottom, maxDateY);

  // 9. Training Dates & Issue Date Band
  const startText = formatDisplayDateLong(cert.commencementDate);
  const endText = formatDisplayDateLong(cert.completionDate);
  const issueText = formatDisplayDateLong(cert.issueDate);

  doc.setTextColor(...TEXT_DARK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fittedTraining.lines.length >= 5 ? 8.8 : 9.6);
  const dateMetaParts = [
    `Training Period: ${startText}  to  ${endText}`,
    `Date Issued: ${issueText}`,
  ];
  if (cert.studentId && cert.studentId.trim()) {
    dateMetaParts.push(`Reg ID: ${cert.studentId.trim()}`);
  }
  doc.text(dateMetaParts.join('     |     '), centerX, trainingBottomY, { align: 'center' });

  // Optional Remarks (truncated safely above QR/signatures band)
  if (hasRemarks) {
    const fittedRemarks = fitTextLines(doc, `Remarks: ${cert.remarks!.trim()}`, {
      fontName: 'times',
      fontStyle: 'italic',
      maxWidthMm: isPortrait ? 168 : 210,
      maxLines: 2,
      startFontSize: 8.8,
      minFontSize: 7.4,
    });
    const remarksY = Math.min(trainingBottomY + 4.8, isPortrait ? 209 : 147);
    doc.setTextColor(...TEXT_MUTED);
    doc.setFont('times', 'italic');
    doc.setFontSize(fittedRemarks.fontSize);
    for (let i = 0; i < fittedRemarks.lines.length; i++) {
      doc.text(fittedRemarks.lines[i], centerX, remarksY + i * 3.5, { align: 'center' });
    }
  }

  // 10. Lower Verification & Authorized Signatures Band (Fixed Safe Coordinates)
  // Left Signature Block
  const sigLeftX = isPortrait ? 46 : 56;
  const sigY = isPortrait ? 244 : 171;
  doc.setDrawColor(...NAVY_MID);
  doc.setLineWidth(0.45);
  doc.line(sigLeftX - (isPortrait ? 25 : 32), sigY, sigLeftX + (isPortrait ? 25 : 32), sigY);
  doc.setTextColor(...NAVY_DARK);
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text((cert.signatory || '').trim() || 'Head of Department', sigLeftX, sigY + 4.8, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text('Digital Innovation Department', sigLeftX, sigY + 9, { align: 'center' });

  // Center QR Verification Block + Certificate ID
  const verificationUrl = buildMfmVerificationUrl(origin, cert.verificationToken);
  const qrSize = 27;
  const qrX = centerX - qrSize / 2;
  const qrY = isPortrait ? 218 : 152;
  drawVectorQrCode(doc, verificationUrl, qrX, qrY, qrSize);

  doc.setTextColor(...NAVY_DARK);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.2);
  doc.text(`ID: ${cert.certificateNumber}`, centerX, qrY + qrSize + 4.2, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...GOLD_RICH);
  doc.text('SCAN QR TO VERIFY AUTHENTICITY', centerX, qrY + qrSize + 7.8, { align: 'center' });

  // Right Signature Block
  const sigRightX = pageW - (isPortrait ? 46 : 56);
  doc.setDrawColor(...NAVY_MID);
  doc.setLineWidth(0.45);
  doc.line(sigRightX - (isPortrait ? 25 : 32), sigY, sigRightX + (isPortrait ? 25 : 32), sigY);
  doc.setTextColor(...NAVY_DARK);
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text('Authorized Coordinator', sigRightX, sigY + 4.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text('MFM International Headquarters', sigRightX, sigY + 9, { align: 'center' });

  // 11. Institutional Footer & Discreet Technology Attribution
  const footerLineY = isPortrait ? 276 : 192.5;
  const footerTextY = isPortrait ? 280.5 : 196.8;
  doc.setDrawColor(...GOLD_LIGHT);
  doc.setLineWidth(0.35);
  doc.line(18, footerLineY, pageW - 18, footerLineY);

  doc.setTextColor(...TEXT_MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isPortrait ? 6.6 : 7.2);
  doc.text(
    `Verify online: ${verificationUrl}`,
    18,
    footerTextY,
    { align: 'left', maxWidth: isPortrait ? 120 : 185 }
  );

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(isPortrait ? 6.6 : 7.2);
  doc.text(MFM_OFFICIAL_BRANDING.poweredBy, pageW - 18, footerTextY, { align: 'right' });

  // 12. Revocation Watermark if certificate has been revoked/superseded
  if (cert.status === 'revoked' || cert.status === 'superseded') {
    doc.setTextColor(...CRIMSON);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPortrait ? 40 : 46);
    doc.text(cert.status === 'revoked' ? 'REVOKED' : 'SUPERSEDED', centerX, isPortrait ? 160 : 128, {
      align: 'center',
      angle: 22,
    });
  }

  return doc;
}

export function generateMfmCertificatePdfBytes(
  cert: MfmCertificateRecord,
  origin?: string
): Uint8Array {
  const doc = buildMfmCertificatePdfDocument(cert, origin);
  const buffer = doc.output('arraybuffer');
  return new Uint8Array(buffer);
}

export function generateMfmCertificatePdfBase64(
  cert: MfmCertificateRecord,
  origin?: string
): string {
  const bytes = generateMfmCertificatePdfBytes(cert, origin);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function buildMfmCertificatePdfFilename(cert: MfmCertificateRecord): string {
  const cleanName = String(cert.studentName || 'Participant')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const cleanNum = String(cert.certificateNumber || cert.id).replace(/[^a-zA-Z0-9-]+/g, '_');
  return `MFM_${cleanName || 'Recipient'}_${cleanNum}.pdf`;
}

export async function buildBulkMfmCertificatesZip(
  certificates: MfmCertificateRecord[],
  origin?: string,
  onProgress?: (completed: number, total: number) => void
): Promise<Uint8Array> {
  const zip = new JSZip();
  const folder = zip.folder('MFM_Certificates') || zip;
  const total = certificates.length;

  for (let i = 0; i < total; i++) {
    const cert = certificates[i];
    const pdfBytes = generateMfmCertificatePdfBytes(cert, origin);
    folder.file(buildMfmCertificatePdfFilename(cert), pdfBytes);
    if (onProgress) onProgress(i + 1, total);
  }

  return await zip.generateAsync({ type: 'uint8array' });
}
