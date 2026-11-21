import { jsPDF } from 'jspdf';

/**
 * Returns the raw SVG string of the Tonygists Official Copyright Signature Seal.
 */
export function getSignatureSealSvgString(): string {
  return `<svg viewBox="0 0 600 380" xmlns="http://www.w3.org/2000/svg" width="600" height="380">
    <defs>
      <linearGradient id="goldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f7dc6f" />
        <stop offset="30%" stop-color="#d4ac0d" />
        <stop offset="70%" stop-color="#f1c40f" />
        <stop offset="100%" stop-color="#b7950b" />
      </linearGradient>
      <linearGradient id="goldShieldGradient" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fef9e7" />
        <stop offset="50%" stop-color="#f7dc6f" />
        <stop offset="100%" stop-color="#d4ac0d" />
      </linearGradient>
      <linearGradient id="ribbonBlue" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#0c1d4a" />
        <stop offset="50%" stop-color="#1a367c" />
        <stop offset="100%" stop-color="#0c1d4a" />
      </linearGradient>
      <path id="sealTopArc" d="M 38 180 A 92 92 0 0 1 222 180" fill="none" />
      <path id="sealBottomArc" d="M 222 180 A 92 92 0 0 1 38 180" fill="none" />
    </defs>
    <rect width="600" height="380" fill="#ffffff"/>
    <g id="gold-blue-seal-group">
      <circle cx="130" cy="180" r="122" fill="url(#goldGradient)" />
      <circle cx="130" cy="180" r="105" fill="#0c1e4e" stroke="url(#goldGradient)" stroke-width="3" />
      <circle cx="130" cy="180" r="76" fill="#081436" stroke="url(#goldGradient)" stroke-width="2" />
      <text font-size="11" font-weight="bold" font-family="Arial, sans-serif" letter-spacing="1">
        <textPath href="#sealTopArc" start-offset="50%" text-anchor="middle" fill="#ffffff">TONYGISTS COPYRIGHT</textPath>
      </text>
      <text font-size="8.5" font-weight="bold" font-family="Arial, sans-serif" letter-spacing="0.8">
        <textPath href="#sealBottomArc" start-offset="50%" text-anchor="middle" fill="#f7dc6f">INTELLECTUAL PROPERTY REGISTRY</textPath>
      </text>
      <path d="M 130 115 L 160 128 C 160 170, 148 202, 130 215 C 112 202, 100 170, 100 128 Z" fill="url(#goldShieldGradient)" stroke="#0c1e4e" stroke-width="2.5" />
      <circle cx="130" cy="132" r="7" fill="#0c1e4e" stroke="url(#goldGradient)" stroke-width="1" />
      <text x="130" y="135.5" text-anchor="middle" fill="#f1c40f" font-size="8" font-weight="bold" font-family="Georgia, serif">©</text>
      <text x="130" y="168" text-anchor="middle" fill="#081436" font-size="26" font-weight="900" font-family="Georgia, serif">TG</text>
      <path d="M 25 230 Q 130 240, 235 230 L 240 260 Q 130 270, 20 260 Z" fill="url(#ribbonBlue)" stroke="url(#goldGradient)" stroke-width="2" />
      <path id="ribbonTextArc" d="M 25 248 Q 130 258, 235 248" fill="none" />
      <text font-size="10" font-weight="bold" font-family="Georgia, serif" letter-spacing="1.5">
        <textPath href="#ribbonTextArc" start-offset="50%" text-anchor="middle" fill="#ffffff">PROTECT • REGISTER • OWN</textPath>
      </text>
    </g>
    <g id="signature-text-group" transform="translate(255, 10)">
      <text x="20" y="110" fill="#0d2259" font-size="48" font-style="italic" font-weight="600" font-family="'Brush Script MT', 'Great Vibes', 'Dancing Script', 'Caveat', cursive, serif">Tonygistscopyright</text>
      <text x="305" y="75" fill="#0d2259" font-size="20" font-weight="bold" font-family="Georgia, serif">©</text>
      <line x1="10" y1="128" x2="335" y2="128" stroke="#0d2259" stroke-width="2.5" stroke-linecap="round" />
      <text x="172" y="156" text-anchor="middle" fill="#0d2259" font-size="20" font-weight="900" font-family="Georgia, serif" letter-spacing="0.8">TONYGISTS COPYRIGHT</text>
      <text x="172" y="180" text-anchor="middle" fill="#0d2259" font-size="18" font-style="italic" font-weight="bold" font-family="Georgia, serif">Authorized Signatory</text>
      <text x="172" y="202" text-anchor="middle" fill="#0d2259" font-size="15" font-style="italic" font-weight="600" font-family="Georgia, serif">Copyright Registration & Verification</text>
      <text x="172" y="222" text-anchor="middle" fill="#0d2259" font-size="14" font-style="italic" font-family="Georgia, serif">— Tonygists Media & Tech Hub —</text>
      <g transform="translate(20, 240)">
        <rect x="0" y="0" width="46" height="46" fill="#ffffff" stroke="#0d2259" stroke-width="2" rx="3" />
        <rect x="4" y="4" width="14" height="14" fill="#0d2259" />
        <rect x="7" y="7" width="8" height="8" fill="#ffffff" />
        <rect x="9" y="9" width="4" height="4" fill="#0d2259" />
        <rect x="28" y="4" width="14" height="14" fill="#0d2259" />
        <rect x="31" y="7" width="8" height="8" fill="#ffffff" />
        <rect x="33" y="9" width="4" height="4" fill="#0d2259" />
        <rect x="4" y="28" width="14" height="14" fill="#0d2259" />
        <rect x="7" y="31" width="8" height="8" fill="#ffffff" />
        <rect x="9" y="33" width="4" height="4" fill="#0d2259" />
        <line x1="60" y1="2" x2="60" y2="44" stroke="#0d2259" stroke-width="1.5" />
        <g transform="translate(72, 0)">
          <circle cx="12" cy="14" r="11" fill="none" stroke="#0d2259" stroke-width="2" />
          <text x="12" y="18" text-anchor="middle" fill="#0d2259" font-size="12" font-weight="bold" font-family="Georgia, serif">©</text>
          <text x="30" y="14" fill="#0d2259" font-size="14" font-weight="bold" font-family="Georgia, serif">Official Signature</text>
          <text x="30" y="28" fill="#0d2259" font-size="11" font-style="italic" font-family="Georgia, serif">Issued by Tonygistscopyright</text>
          <text x="30" y="41" fill="#0d2259" font-size="11" font-style="italic" font-family="Georgia, serif">Valid for all registered works.</text>
        </g>
      </g>
    </g>
  </svg>`;
}

/**
 * Returns an SVG Data URI string representing the signature seal.
 */
export function getSignatureSealSvgDataUrl(): string {
  const svg = getSignatureSealSvgString();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Renders the official Tonygists Copyright Signature Seal directly into a jsPDF document instance.
 */
export async function renderSignatureSealToPdf(
  doc: jsPDF, 
  x: number, 
  y: number, 
  width: number = 110, 
  height: number = 38
): Promise<void> {
  try {
    const canvas = document.createElement('canvas');
    drawSignatureSealToCanvas(canvas);
    const pngDataUrl = canvas.toDataURL('image/png');
    doc.addImage(pngDataUrl, 'PNG', x, y, width, height);
  } catch (e) {
    drawFallbackPdfSignature(doc, x, y, width, height);
  }
}

/**
 * Synchronously renders the complete high-resolution official signature seal onto a Canvas.
 */
export function drawSignatureSealToCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 1200;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cx = 260;
  const cy = 360;

  // 1. Scalloped Outer Gold Seal Border (36 Teeth)
  ctx.save();
  ctx.fillStyle = '#d4ac0d';
  ctx.beginPath();
  const numTeeth = 36;
  const outerR = 240;
  const innerR = 222;
  for (let i = 0; i < numTeeth * 2; i++) {
    const angle = (i * Math.PI) / numTeeth;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Outer Gold Metallic Ring
  ctx.fillStyle = '#b7950b';
  ctx.beginPath();
  ctx.arc(cx, cy, 215, 0, Math.PI * 2);
  ctx.fill();

  // Deep Navy Inner Circle
  ctx.fillStyle = '#0c1e4e';
  ctx.beginPath();
  ctx.arc(cx, cy, 200, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f1c40f';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Deep Navy Core Circle
  ctx.fillStyle = '#081436';
  ctx.beginPath();
  ctx.arc(cx, cy, 145, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f7dc6f';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Arc Text: TONYGISTS COPYRIGHT (Top Arc)
  drawArcText(ctx, 'TONYGISTS COPYRIGHT', cx, cy, 172, -Math.PI * 0.78, -Math.PI * 0.22, 'bold 22px Arial, sans-serif', '#ffffff');

  // Arc Text: INTELLECTUAL PROPERTY REGISTRY (Bottom Arc)
  drawArcText(ctx, 'INTELLECTUAL PROPERTY REGISTRY', cx, cy, 172, Math.PI * 0.22, Math.PI * 0.78, 'bold 17px Arial, sans-serif', '#f7dc6f');

  // Center Gold Shield Emblem
  ctx.save();
  ctx.fillStyle = '#f7dc6f';
  ctx.strokeStyle = '#0c1e4e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 80);
  ctx.lineTo(cx + 55, cy - 55);
  ctx.quadraticCurveTo(cx + 55, cy + 20, cx, cy + 55);
  ctx.quadraticCurveTo(cx - 55, cy + 20, cx - 55, cy - 55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold Crest © Badge at Top of Shield
  ctx.fillStyle = '#0c1e4e';
  ctx.beginPath();
  ctx.arc(cx, cy - 50, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f1c40f';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f1c40f';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('©', cx, cy - 49);

  // TG Monogram Text
  ctx.fillStyle = '#081436';
  ctx.font = '900 46px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TG', cx, cy + 5);
  ctx.restore();

  // Blue Ribbon Banner Across Bottom
  ctx.save();
  ctx.fillStyle = '#0c1d4a';
  ctx.strokeStyle = '#f1c40f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 200, cy + 100);
  ctx.quadraticCurveTo(cx, cy + 120, cx + 200, cy + 100);
  ctx.lineTo(cx + 210, cy + 155);
  ctx.quadraticCurveTo(cx, cy + 175, cx - 210, cy + 155);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PROTECT • REGISTER • OWN', cx, cy + 132);
  ctx.restore();
  ctx.restore();

  // 2. Right Side: Calligraphic Signature & Official Signatory Metadata
  ctx.save();
  const sigX = 510;

  // Calligraphic Cursive Signature Text "Tonygistscopyright ©"
  ctx.fillStyle = '#0d2259';
  ctx.font = "italic 600 78px 'Great Vibes', 'Dancing Script', 'Caveat', 'Brush Script MT', 'Apple Chancery', cursive, serif";
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Tonygistscopyright ©', sigX + 10, 200);

  // Elegant Calligraphic Underline Swoosh
  ctx.strokeStyle = '#0d2259';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sigX + 10, 222);
  ctx.quadraticCurveTo(sigX + 300, 226, sigX + 620, 218);
  ctx.stroke();

  // Calligraphic flourish loop beneath
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sigX + 60, 224);
  ctx.bezierCurveTo(sigX + 220, 260, sigX + 480, 200, sigX + 580, 230);
  ctx.stroke();

  // Solid Signature Rule
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(sigX, 260);
  ctx.lineTo(sigX + 630, 260);
  ctx.stroke();

  // Official Signatory Metadata Block
  ctx.fillStyle = '#0d2259';
  ctx.textAlign = 'center';

  ctx.font = '900 36px Georgia, serif';
  ctx.fillText('TONYGISTS COPYRIGHT', sigX + 315, 312);

  ctx.font = 'bold italic 30px Georgia, serif';
  ctx.fillText('Authorized Signatory', sigX + 315, 356);

  ctx.font = '600 italic 26px Georgia, serif';
  ctx.fillText('Copyright Registration & Verification', sigX + 315, 396);

  ctx.font = 'italic 23px Georgia, serif';
  ctx.fillText('— Tonygists Media & Tech Hub —', sigX + 315, 432);

  // Official Signature Stamp / Badge Frame
  const badgeX = sigX + 50;
  const badgeY = 470;
  ctx.strokeStyle = '#0d2259';
  ctx.lineWidth = 3;
  ctx.strokeRect(badgeX, badgeY, 530, 90);

  ctx.fillStyle = '#0d2259';
  ctx.beginPath();
  ctx.arc(badgeX + 45, badgeY + 45, 25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('©', badgeX + 45, badgeY + 45);

  ctx.fillStyle = '#0d2259';
  ctx.textAlign = 'left';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('Official Signature & Seal', badgeX + 85, badgeY + 34);

  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('Issued by Tonygistscopyright • Valid for all registered works', badgeX + 85, badgeY + 64);

  ctx.restore();
}

/**
 * Draws curved text along a circular arc on a CanvasRenderingContext2D.
 */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  font: string,
  color: string
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const totalAngle = endAngle - startAngle;
  const stepAngle = text.length > 1 ? totalAngle / (text.length - 1) : 0;

  for (let i = 0; i < text.length; i++) {
    const angle = startAngle + i * stepAngle;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawFallbackPdfSignature(doc: jsPDF, x: number, y: number, width: number, height: number) {
  // Gold Seal Outer
  doc.setFillColor(212, 172, 13);
  doc.circle(x + 18, y + height / 2, 16, 'F');
  doc.setFillColor(12, 30, 78);
  doc.circle(x + 18, y + height / 2, 13, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(241, 196, 15);
  doc.text('TG', x + 18, y + height / 2 + 2.5, { align: 'center' });

  // Signature Script Right
  doc.setFont('times', 'italic');
  doc.setFontSize(14);
  doc.setTextColor(13, 34, 89);
  doc.text('Tonygistscopyright ©', x + 38, y + 14);

  // Underline Flourish Line
  doc.setDrawColor(13, 34, 89);
  doc.setLineWidth(0.8);
  doc.line(x + 36, y + 18, x + width - 2, y + 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('TONYGISTS COPYRIGHT', x + 38, y + 24);

  doc.setFont('times', 'italic');
  doc.setFontSize(8);
  doc.text('Authorized Signatory', x + 38, y + 29);
  doc.text('Copyright Registration & Verification', x + 38, y + 33);
  doc.text('— Tonygists Media & Tech Hub —', x + 38, y + 37);
}
