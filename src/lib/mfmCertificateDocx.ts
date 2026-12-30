import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import JSZip from 'jszip';
import QRCode from 'qrcode';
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
import {
  buildMfmCertificatePdfFilename,
  generateMfmCertificatePdfBytes,
} from './mfmCertificatePdf';

const NAVY_HEX = '0F1E3D';
const NAVY_MID_HEX = '183466';
const GOLD_HEX = 'B88D18';
const GOLD_LIGHT_HEX = 'E8CE80';
const IVORY_HEX = 'FDFCF8';
const TEXT_DARK_HEX = '142038';
const TEXT_MUTED_HEX = '4E5C76';
const CRIMSON_HEX = 'B91C1C';

function decodeBase64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '');
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// CRC-32 lookup table for pure-TS PNG generation (works identically in Browser, Node, and Workers)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  writeU32BE(out, 0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  writeU32BE(out, 8 + data.length, crc);
  return out;
}

function zlibStore(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blockCount = Math.ceil(raw.length / maxBlock) || 1;
  const out = new Uint8Array(2 + blockCount * 5 + raw.length + 4);
  let pos = 0;
  out[pos++] = 0x78; // CMF
  out[pos++] = 0x01; // FLG (no compression dict, fastest)

  let offset = 0;
  for (let b = 0; b < blockCount; b++) {
    const len = Math.min(maxBlock, raw.length - offset);
    const isFinal = b === blockCount - 1 ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }

  writeU32BE(out, pos, adler32(raw));
  return out;
}

/**
 * Generates a crisp RGB PNG QR code using pure TypeScript (zero DOM/canvas dependency).
 * Works identically inside browsers, Node.js, and Cloudflare Workers.
 */
export function generateMfmQrPngBytes(value: string, scale: number = 4): Uint8Array {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const modules = qr.modules.size;
  const quiet = 2;
  const totalMods = modules + quiet * 2;
  const width = totalMods * scale;
  const height = width;

  // Each scanline has 1 filter byte (0) + width * 3 RGB bytes
  const stride = 1 + width * 3;
  const raw = new Uint8Array(stride * height);

  // Dark modules in official navy #0F1E3D (15, 30, 61); background pure white
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // PNG filter: None
    const mr = Math.floor(y / scale) - quiet;
    for (let x = 0; x < width; x++) {
      const mc = Math.floor(x / scale) - quiet;
      const isDark =
        mr >= 0 && mr < modules && mc >= 0 && mc < modules && Boolean(qr.modules.get(mr, mc));
      const p = rowStart + 1 + x * 3;
      if (isDark) {
        raw[p] = 15;
        raw[p + 1] = 30;
        raw[p + 2] = 61;
      } else {
        raw[p] = 255;
        raw[p + 1] = 255;
        raw[p + 2] = 255;
      }
    }
  }

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrData = new Uint8Array(13);
  writeU32BE(ihdrData, 0, width);
  writeU32BE(ihdrData, 4, height);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // RGB color type
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const ihdr = makePngChunk('IHDR', ihdrData);
  const idat = makePngChunk('IDAT', zlibStore(raw));
  const iend = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
  let offset = 0;
  png.set(sig, offset);
  offset += sig.length;
  png.set(ihdr, offset);
  offset += ihdr.length;
  png.set(idat, offset);
  offset += idat.length;
  png.set(iend, offset);
  return png;
}

export function buildMfmCertificateDocxFilename(cert: MfmCertificateRecord): string {
  const cleanName = String(cert.studentName || 'Participant')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const cleanNum = String(cert.certificateNumber || cert.id).replace(/[^a-zA-Z0-9-]+/g, '_');
  return `MFM_${cleanName || 'Recipient'}_${cleanNum}.docx`;
}

/**
 * Builds a genuinely editable Microsoft Word (.docx) certificate preserving
 * official MFM navy/gold/ivory institutional design, logo, QR code, and layout.
 * All text blocks (recipient name, certificate number, dates, programme name,
 * signatures, remarks) are native editable Word elements.
 */
export function buildMfmCertificateDocxDocument(
  cert: MfmCertificateRecord,
  origin: string = 'https://www.tonygists.name.ng'
): Document {
  const isPortrait = String(cert.template || '').toLowerCase() === 'official_mfm_portrait';
  const verificationUrl = buildMfmVerificationUrl(origin, cert.verificationToken);
  const institutionHeading =
    (cert.institutionName || '').trim().toUpperCase() || MFM_OFFICIAL_BRANDING.institution;
  const certTypeLabel = formatMfmCertificateTypeLabel(
    cert.certificateType,
    cert.categoryLabel
  ).toUpperCase();
  const actionPhrase =
    cert.certificateType === 'attendance'
      ? 'faithfully attended and participated in the training covering'
      : 'successfully completed all requirements for the training covering';

  const parsedTopics = parseMfmTrainingTopics(cert.trainingTitle, cert.trainingTopics);
  const displayTrainingText =
    parsedTopics.length > 0 ? formatMfmTrainingTopics(parsedTopics) : cert.trainingTitle.trim();
  const trainingCharLen = displayTrainingText.length;
  const trainingFontSize =
    trainingCharLen > 350
      ? 18
      : trainingCharLen > 220
      ? 21
      : trainingCharLen > 120
      ? 25
      : trainingCharLen > 65
      ? 28
      : 34;

  const startText = formatDisplayDateLong(cert.commencementDate);
  const endText = formatDisplayDateLong(cert.completionDate);
  const issueText = formatDisplayDateLong(cert.issueDate);
  const leftSignatory = (cert.signatory || '').trim() || 'Head of Department';

  const logoBytes = decodeBase64ToBytes(MFM_OFFICIAL_LOGO_DATA_URI);
  const logoH = isPortrait ? 62 : 66;
  const logoW = Math.round((logoH * MFM_OFFICIAL_LOGO_WIDTH) / MFM_OFFICIAL_LOGO_HEIGHT);
  const qrBytes = generateMfmQrPngBytes(verificationUrl, 4);
  const qrPx = isPortrait ? 88 : 94;

  const isRevoked = cert.status === 'revoked' || cert.status === 'superseded';

  // Top Navy Header Table (Logo | 4-line MFM Official Heading)
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: NAVY_HEX },
      left: { style: BorderStyle.SINGLE, size: 6, color: NAVY_HEX },
      right: { style: BorderStyle.SINGLE, size: 6, color: NAVY_HEX },
      bottom: { style: BorderStyle.SINGLE, size: 24, color: GOLD_HEX },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: NAVY_HEX },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: NAVY_HEX },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: isPortrait ? 20 : 15, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: NAVY_HEX },
            margins: { top: 140, bottom: 140, left: 160, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    data: logoBytes,
                    type: 'png',
                    transformation: { width: logoW, height: logoH },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: isPortrait ? 80 : 85, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: NAVY_HEX },
            margins: { top: 140, bottom: 140, left: 80, right: 200 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: institutionHeading,
                    bold: true,
                    color: 'FFFFFF',
                    font: 'Georgia',
                    size: isPortrait ? 26 : 30,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 30 },
                children: [
                  new TextRun({
                    text: MFM_OFFICIAL_BRANDING.headquarters,
                    bold: true,
                    color: GOLD_LIGHT_HEX,
                    font: 'Calibri',
                    size: isPortrait ? 18 : 20,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 50 },
                children: [
                  new TextRun({
                    text: MFM_OFFICIAL_BRANDING.address,
                    color: 'E2E8F0',
                    font: 'Calibri',
                    size: 17,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: MFM_OFFICIAL_BRANDING.department,
                    bold: true,
                    color: 'FFFFFF',
                    font: 'Calibri',
                    size: isPortrait ? 19 : 21,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Signatures & Center QR Verification Table
  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      left: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      right: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      bottom: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 34, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.BOTTOM,
            shading: { type: ShadingType.CLEAR, fill: IVORY_HEX },
            margins: { top: 80, bottom: 40, left: 160, right: 160 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 8, color: NAVY_MID_HEX, space: 4 },
                },
                spacing: { before: 280, after: 60 },
                children: [new TextRun({ text: ' ', size: 16 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 20 },
                children: [
                  new TextRun({
                    text: leftSignatory,
                    bold: true,
                    font: 'Georgia',
                    color: NAVY_HEX,
                    size: 19,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Digital Innovation Department',
                    font: 'Calibri',
                    color: TEXT_MUTED_HEX,
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 32, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: IVORY_HEX },
            margins: { top: 40, bottom: 40, left: 60, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new ImageRun({
                    data: qrBytes,
                    type: 'png',
                    transformation: { width: qrPx, height: qrPx },
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 15 },
                children: [
                  new TextRun({
                    text: `ID: ${cert.certificateNumber}`,
                    bold: true,
                    font: 'Courier New',
                    color: NAVY_HEX,
                    size: 16,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'SCAN QR TO VERIFY AUTHENTICITY',
                    bold: true,
                    font: 'Calibri',
                    color: GOLD_HEX,
                    size: 13,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 34, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.BOTTOM,
            shading: { type: ShadingType.CLEAR, fill: IVORY_HEX },
            margins: { top: 80, bottom: 40, left: 160, right: 160 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 8, color: NAVY_MID_HEX, space: 4 },
                },
                spacing: { before: 280, after: 60 },
                children: [new TextRun({ text: ' ', size: 16 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 20 },
                children: [
                  new TextRun({
                    text: 'Authorized Coordinator',
                    bold: true,
                    font: 'Georgia',
                    color: NAVY_HEX,
                    size: 19,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'MFM International Headquarters',
                    font: 'Calibri',
                    color: TEXT_MUTED_HEX,
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Footer Attribution Table
  const footerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: GOLD_LIGHT_HEX },
      left: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      right: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      bottom: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: IVORY_HEX },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 65, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: IVORY_HEX },
            margins: { top: 80, bottom: 20, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                children: [
                  new TextRun({
                    text: `Verify online: ${verificationUrl}`,
                    font: 'Courier New',
                    color: TEXT_MUTED_HEX,
                    size: 13,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 35, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: IVORY_HEX },
            margins: { top: 80, bottom: 20, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: MFM_OFFICIAL_BRANDING.poweredBy,
                    italics: true,
                    font: 'Calibri',
                    color: TEXT_MUTED_HEX,
                    size: 14,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const bodyChildren: Array<Paragraph | Table> = [headerTable];

  if (isRevoked) {
    bodyChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 120, after: 40 },
        shading: { type: ShadingType.CLEAR, fill: 'FEE2E2' },
        children: [
          new TextRun({
            text: `STATUS: ${cert.status.toUpperCase()} — THIS CERTIFICATE IS NO LONGER VALID`,
            bold: true,
            color: CRIMSON_HEX,
            font: 'Calibri',
            size: 18,
          }),
        ],
      })
    );
  }

  const periodParts = [
    `Training Period: ${startText} to ${endText}`,
    `Date Issued: ${issueText}`,
  ];
  if (cert.studentId && cert.studentId.trim()) {
    periodParts.push(`Reg ID: ${cert.studentId.trim()}`);
  }

  bodyChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: isPortrait ? 520 : 280, after: 80 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX, space: 6 },
      },
      children: [
        new TextRun({
          text: certTypeLabel,
          bold: true,
          font: 'Georgia',
          color: NAVY_HEX,
          size: isPortrait ? 38 : 42,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: isPortrait ? 340 : 180, after: 100 },
      children: [
        new TextRun({
          text: 'This is to officially certify that',
          italics: true,
          font: 'Georgia',
          color: TEXT_MUTED_HEX,
          size: isPortrait ? 22 : 23,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 100 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 10, color: GOLD_HEX, space: 6 },
      },
      children: [
        new TextRun({
          text: cert.studentName.trim(),
          bold: true,
          font: 'Georgia',
          color: NAVY_HEX,
          size: cert.studentName.length > 36 ? 40 : cert.studentName.length > 26 ? 46 : 52,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: {
        before: isPortrait ? 200 : trainingCharLen > 220 ? 110 : 140,
        after: 50,
      },
      children: [
        new TextRun({
          text: actionPhrase,
          font: 'Calibri',
          color: TEXT_DARK_HEX,
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: 40 },
      children: [
        new TextRun({
          text: MFM_TOPICS_HEADING.toUpperCase(),
          bold: true,
          font: 'Calibri',
          color: GOLD_HEX,
          size: 16,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: {
        before: 30,
        after: isPortrait
          ? trainingCharLen > 220
            ? 180
            : 240
          : trainingCharLen > 220
          ? 80
          : 130,
      },
      children: [
        new TextRun({
          text: displayTrainingText,
          bold: true,
          font: 'Georgia',
          color: NAVY_MID_HEX,
          size: trainingFontSize,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: {
        before: 60,
        after: cert.remarks?.trim()
          ? 60
          : isPortrait
          ? 380
          : trainingCharLen > 220
          ? 120
          : 180,
      },
      children: [
        new TextRun({
          text: periodParts.join('   |   '),
          font: 'Calibri',
          color: TEXT_DARK_HEX,
          size: trainingCharLen > 350 ? 17 : 19,
        }),
      ],
    })
  );

  if (cert.remarks && cert.remarks.trim()) {
    bodyChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: isPortrait ? 400 : 150 },
        children: [
          new TextRun({
            text: `Remarks: ${cert.remarks.trim()}`,
            italics: true,
            font: 'Georgia',
            color: TEXT_MUTED_HEX,
            size: 18,
          }),
        ],
      })
    );
  }

  bodyChildren.push(signatureTable, new Paragraph({ spacing: { after: isPortrait ? 220 : 120 }, children: [] }), footerTable);

  // Outer Frame Table creating authentic double-bordered navy & gold certificate enclosure
  const outerFrameTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.DOUBLE, size: 18, color: NAVY_HEX },
      left: { style: BorderStyle.DOUBLE, size: 18, color: NAVY_HEX },
      right: { style: BorderStyle.DOUBLE, size: 18, color: NAVY_HEX },
      bottom: { style: BorderStyle.DOUBLE, size: 18, color: NAVY_HEX },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: IVORY_HEX },
            margins: {
              top: isPortrait ? 260 : 180,
              bottom: isPortrait ? 240 : 150,
              left: isPortrait ? 260 : 220,
              right: isPortrait ? 260 : 220,
            },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
              left: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
              right: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
              bottom: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
            },
            children: bodyChildren,
          }),
        ],
      }),
    ],
  });

  // A4 dimensions in twips (1 mm = 56.6929 twips): 297mm × 210mm
  const a4Short = 11906;
  const a4Long = 16838;

  return new Document({
    creator: 'MFM International Headquarters — Digital Innovation Department',
    title: `${formatMfmCertificateTypeLabel(cert.certificateType, cert.categoryLabel)} - ${cert.studentName}`,
    description: `Official editable certificate (${cert.certificateNumber}) issued by MFM International Headquarters`,
    sections: [
      {
        properties: {
          page: {
            size: {
              width: isPortrait ? a4Short : a4Long,
              height: isPortrait ? a4Long : a4Short,
              orientation: isPortrait ? PageOrientation.PORTRAIT : PageOrientation.LANDSCAPE,
            },
            margin: {
              top: 380,
              bottom: 380,
              left: 420,
              right: 420,
            },
          },
        },
        children: [outerFrameTable],
      },
    ],
  });
}

export async function generateMfmCertificateDocxBytes(
  cert: MfmCertificateRecord,
  origin?: string
): Promise<Uint8Array> {
  const doc = buildMfmCertificateDocxDocument(cert, origin);
  if (typeof Buffer !== 'undefined') {
    const buf = await Packer.toBuffer(doc);
    return new Uint8Array(buf);
  }
  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildBulkMfmCertificatesDocxZip(
  certificates: MfmCertificateRecord[],
  origin?: string,
  onProgress?: (completed: number, total: number) => void
): Promise<Uint8Array> {
  const zip = new JSZip();
  const folder = zip.folder('MFM_Certificates_DOCX') || zip;
  const total = certificates.length;

  for (let i = 0; i < total; i++) {
    const cert = certificates[i];
    const docxBytes = await generateMfmCertificateDocxBytes(cert, origin);
    folder.file(buildMfmCertificateDocxFilename(cert), docxBytes);
    if (onProgress) onProgress(i + 1, total);
  }

  return await zip.generateAsync({ type: 'uint8array' });
}

export async function buildBulkMfmCertificatesCombinedZip(
  certificates: MfmCertificateRecord[],
  origin?: string,
  onProgress?: (completed: number, total: number) => void
): Promise<Uint8Array> {
  const zip = new JSZip();
  const pdfFolder = zip.folder('PDF') || zip;
  const docxFolder = zip.folder('DOCX') || zip;
  const total = certificates.length;

  for (let i = 0; i < total; i++) {
    const cert = certificates[i];
    const pdfBytes = generateMfmCertificatePdfBytes(cert, origin);
    const docxBytes = await generateMfmCertificateDocxBytes(cert, origin);
    pdfFolder.file(buildMfmCertificatePdfFilename(cert), pdfBytes);
    docxFolder.file(buildMfmCertificateDocxFilename(cert), docxBytes);
    if (onProgress) onProgress(i + 1, total);
  }

  return await zip.generateAsync({ type: 'uint8array' });
}
