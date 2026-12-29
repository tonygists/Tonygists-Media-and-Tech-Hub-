import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import writeXlsxFile from 'write-excel-file/browser';
import type { MfmParticipantRecord } from '../types';
import { MFM_OFFICIAL_BRANDING } from './mfmCertificateHelpers';

export interface ParticipantExportMeta {
  title?: string;
  programmeFilter?: string;
  exportedBy?: string;
}

function csvEscape(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function safeFileSlug(str: string): string {
  return String(str || 'participants')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60) || 'participants';
}

function collectCustomFieldKeys(records: MfmParticipantRecord[]): string[] {
  const set = new Set<string>();
  for (const r of records) {
    if (r.customFields) {
      for (const k of Object.keys(r.customFields)) set.add(k);
    }
  }
  return Array.from(set).sort();
}

export function buildParticipantsCsvString(records: MfmParticipantRecord[]): string {
  const customKeys = collectCustomFieldKeys(records);
  const headers = [
    'Full Name',
    'First Name',
    'Middle Name',
    'Last Name',
    'Email',
    'Phone',
    'Gender',
    'Organisation',
    'Department',
    'Position',
    'State',
    'Country',
    'Registration No',
    'Training Programme',
    'Certificate Type',
    'Source',
    'Status',
    'Certificate Number',
    ...customKeys,
  ];
  const lines = [headers.map(csvEscape).join(',')];
  for (const r of records) {
    const row = [
      r.fullName,
      r.firstName,
      r.middleName,
      r.lastName,
      r.email,
      r.phone,
      r.gender,
      r.organisation,
      r.department,
      r.position,
      r.state,
      r.country,
      r.registrationNumber,
      r.trainingTitle,
      r.certificateType,
      r.source,
      r.status,
      r.certificateNumber || '',
      ...customKeys.map((k) => r.customFields?.[k] || ''),
    ];
    lines.push(row.map(csvEscape).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function exportParticipantsToCsv(
  records: MfmParticipantRecord[],
  fileName?: string
): void {
  const csv = buildParticipantsCsvString(records);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || `MFM_Participants_${safeFileSlug(new Date().toISOString().slice(0, 10))}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportParticipantsToExcel(
  records: MfmParticipantRecord[],
  _meta?: ParticipantExportMeta,
  fileName?: string
): Promise<void> {
  const customKeys = collectCustomFieldKeys(records);
  const headerNames = [
    'Full Name',
    'First Name',
    'Middle Name',
    'Last Name',
    'Email',
    'Phone',
    'Gender',
    'Organisation',
    'Department',
    'Position',
    'State',
    'Country',
    'Registration No',
    'Training Programme',
    'Certificate Type',
    'Source',
    'Status',
    'Certificate Number',
    ...customKeys,
  ];
  const headerRow = headerNames.map((value) => ({
    value,
    fontWeight: 'bold' as const,
    backgroundColor: '#0F1E3D',
    color: '#FFFFFF',
  }));
  const dataRows = records.map((r) => [
    { type: String, value: r.fullName || '' },
    { type: String, value: r.firstName || '' },
    { type: String, value: r.middleName || '' },
    { type: String, value: r.lastName || '' },
    { type: String, value: r.email || '' },
    { type: String, value: r.phone || '' },
    { type: String, value: r.gender || '' },
    { type: String, value: r.organisation || '' },
    { type: String, value: r.department || '' },
    { type: String, value: r.position || '' },
    { type: String, value: r.state || '' },
    { type: String, value: r.country || '' },
    { type: String, value: r.registrationNumber || '' },
    { type: String, value: r.trainingTitle || '' },
    { type: String, value: r.certificateType || '' },
    { type: String, value: r.source || '' },
    { type: String, value: r.status || '' },
    { type: String, value: r.certificateNumber || '' },
    ...customKeys.map((k) => ({ type: String, value: r.customFields?.[k] || '' })),
  ]);

  const targetName =
    fileName || `MFM_Participants_${safeFileSlug(new Date().toISOString().slice(0, 10))}.xlsx`;
  await writeXlsxFile([headerRow, ...dataRows] as any, {
    sheet: 'Participants',
    columns: headerNames.map((h) => ({ width: Math.max(14, Math.min(34, h.length + 6)) })),
  }).toFile(targetName);
}

export function buildParticipantsPdfBytes(
  records: MfmParticipantRecord[],
  meta?: ParticipantExportMeta
): Uint8Array {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(15, 30, 61);
    doc.rect(0, 0, pageW, 24, 'F');
    doc.setFillColor(184, 141, 24);
    doc.rect(0, 24, pageW, 1.4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(MFM_OFFICIAL_BRANDING.institution, margin, 9);
    doc.setFontSize(9);
    doc.setTextColor(232, 206, 128);
    doc.text(
      `${MFM_OFFICIAL_BRANDING.headquarters} — ${MFM_OFFICIAL_BRANDING.department}`,
      margin,
      14.5
    );
    doc.setTextColor(220, 228, 245);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const titleText = meta?.title || 'Registered Training Participants Register';
    doc.text(
      `${titleText}  |  Records: ${records.length}${meta?.programmeFilter ? `  |  Programme: ${meta.programmeFilter}` : ''}`,
      margin,
      20
    );
    doc.text(`Page ${pageNum}`, pageW - margin, 20, { align: 'right' });
  };

  const cols: Array<{ label: string; x: number; w: number }> = [
    { label: 'S/N', x: margin, w: 10 },
    { label: 'Full Name', x: margin + 10, w: 50 },
    { label: 'Email Address', x: margin + 60, w: 58 },
    { label: 'Phone', x: margin + 118, w: 30 },
    { label: 'Organisation / Dept', x: margin + 148, w: 46 },
    { label: 'Programme', x: margin + 194, w: 48 },
    { label: 'Status / Cert', x: margin + 242, w: 31 },
  ];

  const drawTableHead = (y: number) => {
    doc.setFillColor(235, 240, 250);
    doc.rect(margin, y, pageW - margin * 2, 7.5, 'F');
    doc.setTextColor(15, 30, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    for (const c of cols) {
      doc.text(c.label, c.x + 1.2, y + 5);
    }
    return y + 7.5;
  };

  let pageNum = 1;
  drawHeader(pageNum);
  let y = drawTableHead(29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);

  records.forEach((r, idx) => {
    if (y > pageH - 16) {
      doc.addPage('a4', 'landscape');
      pageNum += 1;
      drawHeader(pageNum);
      y = drawTableHead(29);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 254);
      doc.rect(margin, y, pageW - margin * 2, 6.5, 'F');
    }
    doc.setTextColor(25, 35, 55);
    const clip = (txt: string, maxLen: number) =>
      txt.length > maxLen ? `${txt.slice(0, maxLen - 1)}…` : txt;
    doc.text(String(idx + 1), cols[0].x + 1.2, y + 4.4);
    doc.text(clip(r.fullName || '', 30), cols[1].x + 1.2, y + 4.4);
    doc.text(clip(r.email || '—', 34), cols[2].x + 1.2, y + 4.4);
    doc.text(clip(r.phone || '—', 18), cols[3].x + 1.2, y + 4.4);
    const orgDept = [r.organisation, r.department].filter(Boolean).join(' / ') || '—';
    doc.text(clip(orgDept, 28), cols[4].x + 1.2, y + 4.4);
    doc.text(clip(r.trainingTitle || '—', 28), cols[5].x + 1.2, y + 4.4);
    doc.text(clip(r.certificateNumber || r.status || '', 19), cols[6].x + 1.2, y + 4.4);
    doc.setDrawColor(220, 226, 238);
    doc.line(margin, y + 6.5, pageW - margin, y + 6.5);
    y += 6.5;
  });

  doc.setFontSize(6.8);
  doc.setTextColor(120, 130, 150);
  doc.text(
    `Generated ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC  |  ${MFM_OFFICIAL_BRANDING.poweredBy}`,
    margin,
    pageH - 5
  );

  return new Uint8Array(doc.output('arraybuffer'));
}

export function exportParticipantsToPdf(
  records: MfmParticipantRecord[],
  meta?: ParticipantExportMeta,
  fileName?: string
): void {
  const bytes = buildParticipantsPdfBytes(records, meta);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || `MFM_Participants_${safeFileSlug(new Date().toISOString().slice(0, 10))}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function buildParticipantsDocxBytes(
  records: MfmParticipantRecord[],
  meta?: ParticipantExportMeta
): Promise<Uint8Array> {
  const borderSpec = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: 'CBD5E1',
  };
  const cellBorders = {
    top: borderSpec,
    bottom: borderSpec,
    left: borderSpec,
    right: borderSpec,
  };

  const headers = ['S/N', 'Full Name', 'Email', 'Phone', 'Org / Dept', 'Programme', 'Status / Cert'];
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (h) =>
        new TableCell({
          borders: cellBorders,
          shading: { fill: '0F1E3D', type: ShadingType.CLEAR, color: 'auto' },
          children: [
            new Paragraph({
              children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 17 })],
            }),
          ],
        })
    ),
  });

  const dataRows = records.map(
    (r, idx) =>
      new TableRow({
        children: [
          String(idx + 1),
          r.fullName || '',
          r.email || '',
          r.phone || '',
          [r.organisation, r.department].filter(Boolean).join(' / '),
          r.trainingTitle || '',
          r.certificateNumber || r.status || '',
        ].map(
          (val) =>
            new TableCell({
              borders: cellBorders,
              shading:
                idx % 2 === 1
                  ? { fill: 'F8FAFC', type: ShadingType.CLEAR, color: 'auto' }
                  : undefined,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: val, size: 16, color: '1E293B' })],
                }),
              ],
            })
        ),
      })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { orientation: 'landscape' },
            margin: { top: 560, right: 560, bottom: 560, left: 560 },
          },
        },
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: MFM_OFFICIAL_BRANDING.institution,
                bold: true,
                size: 26,
                color: '0F1E3D',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: `${MFM_OFFICIAL_BRANDING.headquarters} • ${MFM_OFFICIAL_BRANDING.department}`,
                bold: true,
                size: 18,
                color: 'B88D18',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `${meta?.title || 'Registered Training Participants Register'}  (${records.length} record${records.length === 1 ? '' : 's'})`,
                size: 19,
                color: '334155',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...dataRows],
          }),
          new Paragraph({
            spacing: { before: 160 },
            children: [
              new TextRun({
                text: `Exported on ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC • ${MFM_OFFICIAL_BRANDING.poweredBy}`,
                italics: true,
                size: 15,
                color: '64748B',
              }),
            ],
          }),
        ],
      },
    ],
  });

  if (typeof window === 'undefined') {
    const buf = await Packer.toBuffer(doc);
    return new Uint8Array(buf);
  }
  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

export async function exportParticipantsToDocx(
  records: MfmParticipantRecord[],
  meta?: ParticipantExportMeta,
  fileName?: string
): Promise<void> {
  const bytes = await buildParticipantsDocxBytes(records, meta);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || `MFM_Participants_${safeFileSlug(new Date().toISOString().slice(0, 10))}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
