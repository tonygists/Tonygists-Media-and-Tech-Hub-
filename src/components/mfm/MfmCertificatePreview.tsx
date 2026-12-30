import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import {
  MFM_OFFICIAL_BRANDING,
  MFM_TOPICS_HEADING,
  buildMfmVerificationUrl,
  formatDisplayDateLong,
  formatMfmCertificateTypeLabel,
  parseMfmTrainingTopics,
} from '../../lib/mfmCertificateHelpers';
import {
  MFM_OFFICIAL_LOGO_DATA_URI,
  MFM_OFFICIAL_LOGO_PUBLIC_PATH,
} from '../../lib/mfmLogoAsset';
import type { MfmCertificateType } from '../../types';

export interface MfmCertificatePreviewProps {
  certificateNumber: string;
  verificationToken: string;
  studentName: string;
  trainingTitle: string;
  trainingTopics?: string[];
  certificateType: MfmCertificateType;
  commencementDate: string;
  completionDate: string;
  issueDate: string;
  remarks?: string;
  studentId?: string;
  signatory?: string;
  categoryLabel?: string;
  institutionName?: string;
  template?: string;
  status?: 'valid' | 'revoked' | 'superseded' | 'VALID' | 'REVOKED' | 'INVALID';
  origin?: string;
  showRemarks?: boolean;
}

export const MfmCertificatePreview: React.FC<MfmCertificatePreviewProps> = ({
  certificateNumber,
  verificationToken,
  studentName,
  trainingTitle,
  trainingTopics,
  certificateType,
  commencementDate,
  completionDate,
  issueDate,
  remarks,
  studentId,
  signatory,
  categoryLabel,
  institutionName,
  template,
  status = 'valid',
  origin,
  showRemarks = false,
}) => {
  const isPortrait = String(template || '').toLowerCase() === 'official_mfm_portrait';
  const resolvedOrigin =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://www.tonygists.name.ng');

  const verificationUrl = buildMfmVerificationUrl(
    resolvedOrigin,
    verificationToken || 'PREVIEW-TOKEN'
  );

  const qrMatrix = useMemo(() => {
    try {
      const qr = QRCode.create(verificationUrl, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const cells: Array<{ x: number; y: number }> = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (qr.modules.get(r, c)) cells.push({ x: c, y: r });
        }
      }
      return { size, cells };
    } catch {
      return { size: 21, cells: [] };
    }
  }, [verificationUrl]);

  const certLabel = formatMfmCertificateTypeLabel(certificateType, categoryLabel).toUpperCase();
  const institutionHeading = (institutionName || '').trim() || MFM_OFFICIAL_BRANDING.institution;
  const normalizedStatus = String(status).toUpperCase();
  const isRevoked = normalizedStatus === 'REVOKED' || normalizedStatus === 'SUPERSEDED';

  const displayName = studentName?.trim() || 'Participant Full Name';
  const nameLength = displayName.length;
  const nameFontClass =
    nameLength > 42
      ? 'text-lg sm:text-xl md:text-2xl'
      : nameLength > 28
      ? 'text-xl sm:text-2xl md:text-[26px]'
      : 'text-2xl sm:text-3xl md:text-[32px]';

  const displayTraining = trainingTitle?.trim() || 'Training Programme / Topics Covered';
  const resolvedTopics = useMemo(
    () => parseMfmTrainingTopics(trainingTitle, trainingTopics),
    [trainingTitle, trainingTopics]
  );
  const trainingFontClass =
    displayTraining.length > 350
      ? 'text-[10.5px] sm:text-xs leading-relaxed'
      : displayTraining.length > 200
      ? 'text-xs sm:text-[13px] leading-relaxed'
      : displayTraining.length > 100
      ? 'text-xs sm:text-sm md:text-[15px] leading-snug'
      : displayTraining.length > 60
      ? 'text-sm sm:text-base md:text-lg leading-snug'
      : 'text-base sm:text-lg md:text-xl leading-snug';

  return (
    <div
      className={`relative w-full mx-auto bg-[#FDFCF8] text-[#142038] shadow-2xl border-[6px] border-[#0F1E3D] p-2 sm:p-3 overflow-hidden select-none ${
        isPortrait ? 'max-w-[600px]' : 'max-w-[960px]'
      }`}
    >
      {/* Gold & Navy Inner Framing */}
      <div className="relative border-[2px] border-[#B88D18] p-1 sm:p-1.5">
        <div className="relative border border-[#183466]/60 bg-[#FDFCF8] pb-4">
          {/* Top Navy Institutional Banner */}
          <div className="bg-[#0F1E3D] text-white px-4 sm:px-8 py-4 sm:py-5 border-b-[3px] border-[#B88D18] relative">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5 text-center">
              <div className="h-16 sm:h-[72px] px-1 py-0.5 rounded-xl bg-white border-2 border-[#B88D18] shrink-0 shadow-md flex items-center justify-center overflow-hidden">
                <img
                  src={MFM_OFFICIAL_LOGO_PUBLIC_PATH}
                  onError={(e) => {
                    if (e.currentTarget.src !== MFM_OFFICIAL_LOGO_DATA_URI) {
                      e.currentTarget.src = MFM_OFFICIAL_LOGO_DATA_URI;
                    }
                  }}
                  alt="Mountain of Fire and Miracles Ministries Official Logo"
                  className="h-full w-auto object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="font-serif font-bold text-sm sm:text-lg md:text-xl tracking-wide text-white leading-tight">
                  {institutionHeading.toUpperCase()}
                </p>
                <p className="font-sans font-bold text-[11px] sm:text-xs tracking-[0.2em] text-[#E8CE80] mt-1">
                  {MFM_OFFICIAL_BRANDING.headquarters}
                </p>
                <p className="font-sans text-[11px] text-slate-200 mt-0.5">
                  {MFM_OFFICIAL_BRANDING.address}
                </p>
                <p className="font-sans font-bold text-xs sm:text-sm tracking-[0.14em] text-white mt-1.5">
                  {MFM_OFFICIAL_BRANDING.department}
                </p>
              </div>
            </div>
          </div>

          {/* Certificate Main Body */}
          <div className="px-5 sm:px-10 pt-6 pb-4 text-center space-y-4">
            <div>
              <h2 className="font-serif font-bold text-xl sm:text-2xl md:text-3xl tracking-wider text-[#0F1E3D]">
                {certLabel}
              </h2>
              <div className="w-40 sm:w-56 h-[2px] bg-[#B88D18] mx-auto mt-2" />
            </div>

            <p className="font-serif italic text-xs sm:text-sm text-[#4E5C76]">
              This is to officially certify that
            </p>

            <div className="max-w-2xl mx-auto px-2">
              <p
                className={`font-serif font-bold text-[#0F1E3D] leading-snug break-words ${nameFontClass}`}
              >
                {displayName}
              </p>
              <div className="w-48 sm:w-72 h-[1.5px] bg-[#B88D18] mx-auto mt-2" />
            </div>

            <p className="text-xs sm:text-sm text-[#142038] max-w-xl mx-auto leading-relaxed">
              {certificateType === 'attendance'
                ? 'faithfully attended and participated in the training covering'
                : 'successfully completed all requirements for the training covering'}
            </p>

            <div className="max-w-3xl mx-auto px-2 space-y-1.5">
              <p className="font-sans font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#B88D18]">
                {MFM_TOPICS_HEADING}
              </p>
              {resolvedTopics.length > 1 ? (
                <div
                  className={`font-serif font-bold text-[#183466] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 break-words ${trainingFontClass}`}
                >
                  {resolvedTopics.map((topic, idx) => (
                    <React.Fragment key={topic}>
                      <span>{topic}</span>
                      {idx < resolvedTopics.length - 1 && (
                        <span aria-hidden="true" className="text-[#B88D18] text-[0.75em]">
                          &bull;
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              ) : (
                <p
                  className={`font-serif font-bold text-[#183466] break-words ${trainingFontClass}`}
                >
                  {resolvedTopics[0] || displayTraining}
                </p>
              )}
            </div>

            <p className="text-[11px] sm:text-xs text-[#142038] pt-1">
              <span>
                Training Period:{' '}
                <strong className="font-semibold">
                  {formatDisplayDateLong(commencementDate)}
                </strong>{' '}
                to{' '}
                <strong className="font-semibold">
                  {formatDisplayDateLong(completionDate)}
                </strong>
              </span>
              <span className="mx-2 text-[#B88D18]">|</span>
              <span>
                Date Issued:{' '}
                <strong className="font-semibold">{formatDisplayDateLong(issueDate)}</strong>
              </span>
              {studentId?.trim() && (
                <>
                  <span className="mx-2 text-[#B88D18]">|</span>
                  <span>
                    Reg ID: <strong className="font-mono font-semibold">{studentId.trim()}</strong>
                  </span>
                </>
              )}
            </p>

            {showRemarks && remarks?.trim() && (
              <p className="font-serif italic text-xs text-[#4E5C76] max-w-xl mx-auto">
                Remarks: {remarks.trim()}
              </p>
            )}

            {/* Signatures + Center QR Verification Block */}
            <div className="grid grid-cols-1 sm:grid-cols-3 items-end gap-6 pt-5 pb-2">
              <div className="text-center order-2 sm:order-1">
                <div className="w-40 mx-auto border-b border-[#183466] mb-1.5" />
                <p className="font-serif font-bold text-xs text-[#0F1E3D]">
                  {(signatory || '').trim() || 'Head of Department'}
                </p>
                <p className="text-[10px] text-[#4E5C76]">Digital Innovation Department</p>
              </div>

              <div className="flex flex-col items-center order-1 sm:order-2">
                <div className="bg-white p-1.5 border border-[#B88D18] shadow-sm">
                  <svg
                    viewBox={`0 0 ${qrMatrix.size + 2} ${qrMatrix.size + 2}`}
                    className="w-20 h-20"
                    role="img"
                    aria-label="Certificate Verification QR Code"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={qrMatrix.size + 2}
                      height={qrMatrix.size + 2}
                      fill="#FFFFFF"
                    />
                    {qrMatrix.cells.map((cell, idx) => (
                      <rect
                        key={idx}
                        x={cell.x + 1}
                        y={cell.y + 1}
                        width={1}
                        height={1}
                        fill="#0F1E3D"
                      />
                    ))}
                  </svg>
                </div>
                <p className="font-mono font-bold text-[10px] text-[#0F1E3D] mt-1.5 tabular-nums">
                  ID: {certificateNumber || 'MFM-DID-PREVIEW'}
                </p>
                <p className="text-[8px] font-bold tracking-[0.14em] text-[#B88D18] uppercase">
                  Scan QR to Verify Authenticity
                </p>
              </div>

              <div className="text-center order-3">
                <div className="w-40 mx-auto border-b border-[#183466] mb-1.5" />
                <p className="font-serif font-bold text-xs text-[#0F1E3D]">
                  Authorized Coordinator
                </p>
                <p className="text-[10px] text-[#4E5C76]">MFM International Headquarters</p>
              </div>
            </div>
          </div>

          {/* Bottom Institutional Strip */}
          <div className="mx-5 sm:mx-8 pt-2.5 border-t border-[#E8CE80] flex flex-col sm:flex-row items-center justify-between gap-1 text-[10px] text-[#4E5C76]">
            <span className="truncate max-w-full font-mono text-[9px]">
              Verify: {verificationUrl}
            </span>
            <span className="italic shrink-0">{MFM_OFFICIAL_BRANDING.poweredBy}</span>
          </div>

          {isRevoked && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-950/10">
              <div className="border-4 border-red-700/80 text-red-700/85 font-sans font-black text-3xl sm:text-5xl tracking-[0.2em] px-6 py-2 -rotate-12 bg-white/75">
                {normalizedStatus === 'SUPERSEDED' ? 'SUPERSEDED' : 'REVOKED'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
