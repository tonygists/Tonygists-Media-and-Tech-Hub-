import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { CopyrightRecord } from '../types';
import { renderSignatureSealToPdf } from './signatureSealHelper';

/**
 * Generates an executive, high-quality vector A4 PDF certificate for Tonygists Copyright Documentation.
 * Provides selectable text, vector borders, Tonygists seal, and embedded QR code without overlaps.
 */
export async function generateCopyrightPdf(record: CopyrightRecord): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;

  // Helper to draw executive decorative borders
  const drawPageBorders = (pageDoc: jsPDF, isContinuation: boolean = false) => {
    // Outer border (Gold)
    pageDoc.setDrawColor(180, 140, 50);
    pageDoc.setLineWidth(1.2);
    pageDoc.rect(margin, margin, pageWidth - margin * 2, pageHeight - margin * 2);

    // Inner border (Royal Purple)
    pageDoc.setDrawColor(76, 29, 149);
    pageDoc.setLineWidth(0.4);
    pageDoc.rect(margin + 2.5, margin + 2.5, pageWidth - (margin + 2.5) * 2, pageHeight - (margin + 2.5) * 2);

    // Fine accent border (Light Gold)
    pageDoc.setDrawColor(220, 180, 80);
    pageDoc.setLineWidth(0.2);
    pageDoc.rect(margin + 3.5, margin + 3.5, pageWidth - (margin + 3.5) * 2, pageHeight - (margin + 3.5) * 2);

    // Corner decorative flourishes
    const drawCornerFlourish = (x: number, y: number, size: number) => {
      pageDoc.setDrawColor(180, 140, 50);
      pageDoc.setLineWidth(0.6);
      pageDoc.line(x, y, x + size, y);
      pageDoc.line(x, y, x, y + size);
      pageDoc.rect(x + 1, y + 1, 2, 2, 'F');
    };
    drawCornerFlourish(margin + 4.5, margin + 4.5, 6);
    drawCornerFlourish(pageWidth - margin - 10.5, margin + 4.5, 6);
    drawCornerFlourish(margin + 4.5, pageHeight - margin - 10.5, 6);
    drawCornerFlourish(pageWidth - margin - 10.5, pageHeight - margin - 10.5, 6);

    if (isContinuation) {
      pageDoc.setFont('helvetica', 'bold');
      pageDoc.setFontSize(8.5);
      pageDoc.setTextColor(76, 29, 149);
      pageDoc.text('TONYGISTS COPYRIGHT DOCUMENTATION CERTIFICATE (CONTINUED)', pageWidth / 2, margin + 8, { align: 'center' });
      pageDoc.setFont('helvetica', 'normal');
      pageDoc.setFontSize(7);
      pageDoc.setTextColor(100, 116, 139);
      pageDoc.text(`Document No: ${record.documentNumber} • Version ${record.version}`, pageWidth / 2, margin + 12, { align: 'center' });
      pageDoc.setDrawColor(180, 140, 50);
      pageDoc.setLineWidth(0.4);
      pageDoc.line(margin + 15, margin + 14, pageWidth - margin - 15, margin + 14);
    }
  };

  // Draw borders on Page 1
  drawPageBorders(doc, false);

  let currentY = margin + 14;

  // Space management helper ensuring elements never collide or overlap
  const ensureSpace = (requiredHeight: number) => {
    const bottomLimit = pageHeight - margin - 16;
    if (currentY + requiredHeight > bottomLimit) {
      doc.addPage();
      drawPageBorders(doc, true);
      currentY = margin + 18;
    }
  };

  // 2. Header Section
  // Organization Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(76, 29, 149); // Purple
  doc.text('TONYGISTS MEDIA & TECH HUB', pageWidth / 2, currentY, { align: 'center' });

  currentY += 5;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139); // Slate
  doc.text('DIGITAL DOCUMENTATION & INTELLECTUAL PROPERTY RECORD DESK • tonygists.name.ng', pageWidth / 2, currentY, { align: 'center' });

  currentY += 4;
  doc.setDrawColor(180, 140, 50);
  doc.setLineWidth(0.5);
  doc.line(margin + 20, currentY, pageWidth - margin - 20, currentY);

  currentY += 8;
  // Main Certificate Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(30, 41, 59); // Deep Slate
  doc.text('TONYGISTS COPYRIGHT DOCUMENTATION CERTIFICATE', pageWidth / 2, currentY, { align: 'center' });

  currentY += 5.5;
  // Document Reference Banner
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin + 20, currentY - 3.5, pageWidth - (margin + 20) * 2, 8, 1.5, 1.5, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(190, 24, 93); // Rose / Maroon
  doc.text(`Document No: ${record.documentNumber}`, margin + 25, currentY + 1.8);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Version ${record.version} • Issued: ${new Date(record.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`, pageWidth - margin - 25, currentY + 1.8, { align: 'right' });

  // Status Banner if Revoked or Superseded
  if (record.status === 'Revoked') {
    currentY += 9;
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(239, 68, 68);
    doc.roundedRect(margin + 10, currentY - 3, pageWidth - (margin + 10) * 2, 8, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(185, 28, 28);
    doc.text('REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION', pageWidth / 2, currentY + 2, { align: 'center' });
  } else if (record.status === 'Official Registration Supplied') {
    currentY += 8;
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(34, 197, 94);
    doc.roundedRect(margin + 10, currentY - 3, pageWidth - (margin + 10) * 2, 7, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(21, 128, 61);
    doc.text('OFFICIAL GOVERNMENT / AUTHORITY REGISTRATION RECORDED', pageWidth / 2, currentY + 1.6, { align: 'center' });
  }

  currentY += 8;

  // Helper function to render a structured section header
  const renderBoxHeader = (title: string) => {
    ensureSpace(12);
    doc.setFillColor(243, 232, 255); // Soft purple
    doc.setDrawColor(192, 132, 252);
    doc.roundedRect(margin + 6, currentY, pageWidth - (margin + 6) * 2, 6, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(76, 29, 149);
    doc.text(title.toUpperCase(), margin + 9, currentY + 4.2);
    currentY += 8;
  };

  const leftColX = margin + 8;
  const valColX = margin + 52;
  const colWidth = pageWidth - margin * 2 - 58;

  const renderField = (label: string, value: string, boldVal: boolean = false) => {
    doc.setFontSize(8);
    const splitText = doc.splitTextToSize(value || 'N/A', colWidth);
    const neededHeight = Math.max(splitText.length * 3.8, 4.2);
    ensureSpace(neededHeight + 1);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(label, leftColX, currentY);

    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(splitText, valColX, currentY);
    currentY += neededHeight;
  };

  // Section 1: Copyrighted Work Information
  renderBoxHeader('1. Copyrighted Work Information');

  renderField('Work Title:', record.workTitle, true);
  renderField('Work Type / Medium:', record.workType);
  renderField('Copyright Owner:', record.copyrightOwner, true);
  renderField('Author / Creator:', record.authorCreator);
  renderField('Date Created:', record.dateCreated ? new Date(record.dateCreated).toLocaleDateString('en-US', { dateStyle: 'medium' }) : 'N/A');
  if (record.dateFirstPublished) {
    renderField('Date First Published:', `${new Date(record.dateFirstPublished).toLocaleDateString('en-US', { dateStyle: 'medium' })} (${record.publicationPlatform || 'Direct'})`);
  }
  renderField('Jurisdiction / Country:', record.countryJurisdiction || 'International / Universal');
  if (record.originalUrl) {
    renderField('Original Content URL:', record.originalUrl);
  }
  if (record.youtubeUrl) {
    renderField('YouTube Evidence URL:', record.youtubeUrl);
  }
  if (record.infringingUrl || record.youtubeUrl) {
    renderField('Infringing URL:', record.infringingUrl || record.youtubeUrl);
  }
  if (record.workDescription) {
    renderField('Description:', record.workDescription);
  }

  currentY += 2;

  // Section 2: Copyright Intended For
  renderBoxHeader('2. Documentation Intended For');

  renderField('Intended Recipient:', `${record.intendedFor.fullName} (${record.intendedFor.roleRelationship || 'Copyright Holder'})`, true);
  renderField('Email Address:', record.intendedFor.email);
  if (record.intendedFor.phone) {
    renderField('Phone Number:', record.intendedFor.phone);
  }
  if (record.intendedFor.country || record.intendedFor.address) {
    renderField('Location / Address:', [record.intendedFor.address, record.intendedFor.country].filter(Boolean).join(', '));
  }

  currentY += 2;

  // Section 3: Official Copyright Registration Information
  renderBoxHeader('3. Official Copyright Registration Information');

  if (record.officialRegistration && record.officialRegistration.hasOfficialRegistration && record.officialRegistration.officialRegistrationNumber) {
    renderField('Competent Authority:', record.officialRegistration.competentAuthority || 'Official Copyright Registry', true);
    renderField('Registration Number:', record.officialRegistration.officialRegistrationNumber, true);
    if (record.officialRegistration.registrationDate) {
      renderField('Registration Date:', new Date(record.officialRegistration.registrationDate).toLocaleDateString('en-US', { dateStyle: 'medium' }));
    }
    if (record.officialRegistration.jurisdiction) {
      renderField('Official Jurisdiction:', record.officialRegistration.jurisdiction);
    }
    if (record.officialRegistration.officialCertificateReference) {
      renderField('Certificate Ref / Code:', record.officialRegistration.officialCertificateReference);
    }
    if (record.officialRegistration.officialVerificationUrl) {
      renderField('Official Registry URL:', record.officialRegistration.officialVerificationUrl);
    }
  } else {
    ensureSpace(6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Issued by Tonygists Copyright Registration & Verification Service', leftColX, currentY);
    currentY += 4.5;
  }

  currentY += 2;

  // Section 4: Copyright Evidence Summary
  renderBoxHeader('4. Copyright Evidence & Supporting Records');

  if (record.evidenceFiles && record.evidenceFiles.length > 0) {
    doc.setFontSize(7.5);
    record.evidenceFiles.slice(0, 4).forEach((ev, idx) => {
      ensureSpace(5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(51, 65, 85);
      doc.text(`[${idx + 1}] ${ev.title} (${ev.type.replace('_', ' ').toUpperCase()})`, leftColX, currentY);
      currentY += 3.8;
    });
  } else {
    ensureSpace(6);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Primary creator ownership declaration and digital timestamps archived on system database.', leftColX, currentY);
    currentY += 4.5;
  }

  // Render Official Signature & Seal Block in clean sequential flow
  ensureSpace(46);
  currentY += 2;
  const sigSealY = currentY;
  try {
    // Render signature seal centered with proper dimensions
    await renderSignatureSealToPdf(doc, (pageWidth - 110) / 2, sigSealY, 110, 38);
  } catch (sigErr) {
    console.warn('Signature seal rendering notice:', sigErr);
  }
  currentY = sigSealY + 42;

  // 5. Verification Section & QR Code
  ensureSpace(32);
  const qrSectionY = currentY;
  const verifyUrl = record.verificationUrl || `https://tonygists.name.ng/copyright/verify/${record.documentNumber}`;

  // Left Verification Details (Rounded purple box first)
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin + 6, qrSectionY, pageWidth - margin * 2 - 42, 26, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 29, 149);
  doc.text('DIGITAL VERIFICATION & AUDIT SIGNATURE', margin + 9, qrSectionY + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(`Scan the QR code or visit: ${verifyUrl}`, margin + 9, qrSectionY + 9.2);
  doc.text(`Issuing Authority: Tonygists Media & Tech Hub (Authorized Certification Desk)`, margin + 9, qrSectionY + 13.5);
  doc.text(`Document Integrity Checksum (SHA-256):`, margin + 9, qrSectionY + 17.8);
  doc.setFont('courier', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(15, 23, 42);
  doc.text((record.documentHash || 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855').substring(0, 64), margin + 9, qrSectionY + 22.0);

  // Generate QR Code data URL and place it cleanly relative to qrSectionY
  try {
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 120,
      color: {
        dark: '#4c1d95',
        light: '#ffffff'
      }
    });

    // Embed QR Code matching the height of the left box
    doc.addImage(qrDataUrl, 'PNG', pageWidth - margin - 32, qrSectionY + 0.5, 25, 25);
  } catch (qrErr) {
    console.warn('QR Code generation notice:', qrErr);
  }

  currentY = qrSectionY + 29;

  // 6. Mandatory Legal Truthfulness Disclaimer (Bottom Box)
  const boxWidth = pageWidth - (margin + 4) * 2;
  const contentWidth = boxWidth - 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  const p1 = 'This document is issued by Tonygists as an independent record of copyright information supplied and maintained by the authorized administrator.';
  const p2 = 'This document serves as a record of the information submitted to and maintained by Tonygists and may be presented as supporting documentation where appropriate.';
  const p3 = 'The legal effect, evidentiary value, and acceptance of this document are subject to the applicable laws, policies, and requirements of the relevant country, platform, institution, or authority.';

  const splitP1 = doc.splitTextToSize(p1, contentWidth);
  const splitP2 = doc.splitTextToSize(p2, contentWidth);
  const splitP3 = doc.splitTextToSize(p3, contentWidth);

  const totalBoxHeight = 5 + (splitP1.length * 2.7) + 1.4 + (splitP2.length * 2.7) + 1.4 + (splitP3.length * 2.7) + 3;

  ensureSpace(totalBoxHeight + 4);
  const footerY = currentY;
  doc.setFillColor(254, 252, 232); // Soft amber/yellow
  doc.setDrawColor(254, 240, 138);
  doc.roundedRect(margin + 4, footerY, boxWidth, totalBoxHeight, 1, 1, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(133, 77, 14);
  doc.text('MANDATORY LEGAL NOTICE & AUTHORITY CLARIFICATION', margin + 7, footerY + 4.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(113, 63, 18);

  let textY = footerY + 7.5;
  doc.text(splitP1, margin + 7, textY);
  textY += (splitP1.length * 2.7) + 1.2;

  doc.text(splitP2, margin + 7, textY);
  textY += (splitP2.length * 2.7) + 1.2;

  doc.text(splitP3, margin + 7, textY);

  currentY = footerY + totalBoxHeight + 3;

  // Add Page Numbers & Verification Footnote to all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Page ${p} of ${totalPages} • Document No: ${record.documentNumber} • Verification: ${verifyUrl}`,
      pageWidth / 2,
      pageHeight - margin + 3.5,
      { align: 'center' }
    );
  }

  return doc;
}
