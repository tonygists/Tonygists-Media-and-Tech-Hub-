import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  QrCode,
  Search,
  ShieldCheck,
  XCircle,
  Loader2,
  Building2,
  Calendar,
  FileCheck2,
} from 'lucide-react';
import type { MfmPublicVerificationResponse } from '../../types';
import {
  MFM_OFFICIAL_BRANDING,
  formatDisplayDateLong,
} from '../../lib/mfmCertificateHelpers';
import { verifyMfmCertificatePublic } from '../../lib/mfmCertificatesDb';
import {
  MFM_OFFICIAL_LOGO_DATA_URI,
  MFM_OFFICIAL_LOGO_PUBLIC_PATH,
} from '../../lib/mfmLogoAsset';
import { MfmCertificatePreview } from '../mfm/MfmCertificatePreview';

interface MfmCertificatesPortalViewProps {
  isDarkMode: boolean;
  initialVerifyQuery?: string | null;
  setTab?: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const MfmCertificatesPortalView: React.FC<MfmCertificatesPortalViewProps> = ({
  isDarkMode,
  initialVerifyQuery,
  setTab,
}) => {
  const [searchInput, setSearchInput] = useState(initialVerifyQuery || '');
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<MfmPublicVerificationResponse | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const runVerification = async (rawQuery: string, pushUrl: boolean = false) => {
    const clean = String(rawQuery || '').trim();
    if (!clean) return;
    setIsVerifying(true);
    setHasSearched(true);
    if (pushUrl && typeof window !== 'undefined' && window.history) {
      window.history.pushState(null, '', `/certificates/verify/${encodeURIComponent(clean)}`);
    }
    try {
      const response = await verifyMfmCertificatePublic(clean);
      setResult(response);
    } catch {
      setResult({
        success: false,
        status: 'INVALID',
        message: 'Verification service could not confirm this certificate right now.',
        verifiedAt: new Date().toISOString(),
        certificate: null,
      });
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (initialVerifyQuery && initialVerifyQuery.trim()) {
      setSearchInput(initialVerifyQuery.trim());
      runVerification(initialVerifyQuery.trim(), false);
    }
  }, [initialVerifyQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runVerification(searchInput, true);
  };

  const status = result?.status;
  const cert = result?.certificate;

  return (
    <div
      className={`min-h-[82vh] transition-colors ${
        isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-[#0F1E3D]'
      }`}
    >
      {/* Institutional Navy Header */}
      <section className="bg-[#0F1E3D] text-white border-b-4 border-[#B88D18]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-3xl space-y-4 text-left">
            <div className="flex items-center gap-3">
              <div className="h-12 px-1 py-0.5 rounded-xl bg-white border-2 border-[#B88D18] shrink-0 shadow-sm flex items-center justify-center overflow-hidden">
                <img
                  src={MFM_OFFICIAL_LOGO_PUBLIC_PATH}
                  onError={(e) => {
                    if (e.currentTarget.src !== MFM_OFFICIAL_LOGO_DATA_URI) {
                      e.currentTarget.src = MFM_OFFICIAL_LOGO_DATA_URI;
                    }
                  }}
                  alt="MFM Official Logo"
                  className="h-full w-auto object-contain"
                />
              </div>
              <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#E8CE80]">
                {MFM_OFFICIAL_BRANDING.institution} &middot; {MFM_OFFICIAL_BRANDING.department}
              </div>
            </div>

            <h1 className="font-serif font-bold text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-tight text-white">
              Official Training Certificate Verification Portal
            </h1>

            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
              Authenticate certificates of attendance and completion issued by{' '}
              <strong className="text-white">
                Mountain of Fire and Miracles Ministries, International Headquarters
              </strong>{' '}
              ({MFM_OFFICIAL_BRANDING.address}) — Digital Innovation Department.
            </p>
          </div>

          {/* Manual Certificate ID / Token Search Bar */}
          <form
            onSubmit={handleSubmit}
            className="mt-8 max-w-3xl bg-white/10 backdrop-blur-md border border-white/20 rounded-xl p-2 sm:p-2.5 flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Enter Certificate ID (e.g. MFM-DID-2026-000001) or QR verification token"
                aria-label="Certificate ID or verification token"
                className="w-full bg-white text-[#0F1E3D] placeholder-slate-500 pl-10 pr-4 py-3 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#E8CE80]"
              />
            </div>
            <button
              type="submit"
              disabled={isVerifying || !searchInput.trim()}
              className="px-6 py-3 rounded-lg bg-[#B88D18] hover:bg-[#a17a12] disabled:opacity-60 text-[#0F1E3D] font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap cursor-pointer"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verify Certificate</span>
                </>
              )}
            </button>
          </form>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        {/* Verification Outcome Panel */}
        {isVerifying && (
          <div
            className={`rounded-xl border p-8 text-center ${
              isDarkMode
                ? 'bg-slate-900 border-slate-800 text-slate-200'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#B88D18] mb-3" />
            <p className="text-sm font-medium">
              Querying MFM International Headquarters registry...
            </p>
          </div>
        )}

        {!isVerifying && hasSearched && result && (
          <div className="space-y-8 text-left">
            {/* Status Banner */}
            {status === 'VALID' && cert && (
              <div
                className={`rounded-xl border-2 p-6 sm:p-7 ${
                  isDarkMode
                    ? 'bg-emerald-950/30 border-emerald-600/60 text-emerald-100'
                    : 'bg-emerald-50 border-emerald-600 text-emerald-950'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-mono uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400 font-bold">
                        Verification Status &middot; VALID
                      </div>
                      <h2 className="font-serif font-bold text-xl sm:text-2xl mt-0.5">
                        Authentic &amp; Active Certificate
                      </h2>
                      <p className="text-sm opacity-90 mt-1">{result.message}</p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right font-mono text-xs shrink-0 space-y-1">
                    <div className="font-bold text-base tabular-nums">{cert.certificateNumber}</div>
                    <div className="opacity-75">Version {cert.version}</div>
                  </div>
                </div>
              </div>
            )}

            {status === 'REVOKED' && cert && (
              <div
                className={`rounded-xl border-2 p-6 sm:p-7 ${
                  isDarkMode
                    ? 'bg-red-950/40 border-red-600 text-red-100'
                    : 'bg-red-50 border-red-600 text-red-950'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <AlertTriangle className="w-10 h-10 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-mono uppercase tracking-[0.16em] text-red-600 dark:text-red-400 font-bold">
                        Verification Status &middot; REVOKED
                      </div>
                      <h2 className="font-serif font-bold text-xl sm:text-2xl mt-0.5">
                        Certificate Withdrawn / No Longer Active
                      </h2>
                      <p className="text-sm opacity-90 mt-1">{result.message}</p>
                      {cert.supersededByCertificateNumber && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput(cert.supersededByCertificateNumber!);
                            runVerification(cert.supersededByCertificateNumber!, true);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold underline cursor-pointer"
                        >
                          Verify replacement Certificate {cert.supersededByCertificateNumber}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-left sm:text-right font-mono text-xs shrink-0 space-y-1">
                    <div className="font-bold text-base tabular-nums">{cert.certificateNumber}</div>
                    {cert.revokedAt && (
                      <div className="opacity-75">
                        Updated {formatDisplayDateLong(cert.revokedAt.slice(0, 10))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {status === 'INVALID' && (
              <div
                className={`rounded-xl border-2 p-6 sm:p-7 ${
                  isDarkMode
                    ? 'bg-rose-950/30 border-rose-700/70 text-rose-100'
                    : 'bg-rose-50 border-rose-600 text-rose-950'
                }`}
              >
                <div className="flex items-start gap-4">
                  <XCircle className="w-10 h-10 text-rose-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-mono uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400 font-bold">
                      Verification Status &middot; INVALID
                    </div>
                    <h2 className="font-serif font-bold text-xl sm:text-2xl mt-0.5">
                      Certificate Record Not Found
                    </h2>
                    <p className="text-sm opacity-90 mt-1">{result.message}</p>
                    <p className="text-xs opacity-75 mt-2">
                      Confirm the Certificate ID (format: MFM-DID-YYYY-XXXXXX) or re-scan the QR code printed on the official PDF certificate.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Verified Non-Confidential Summary & Official Preview */}
            {cert && (
              <div className="space-y-8">
                <div
                  className={`rounded-xl border p-6 ${
                    isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                  }`}
                >
                  <h3 className="text-xs font-mono uppercase tracking-[0.14em] text-[#B88D18] font-bold mb-4">
                    Verified Credential Particulars (Public Registry Record)
                  </h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Verification Status
                      </dt>
                      <dd className="font-mono font-bold mt-0.5">
                        {cert.status === 'VALID' ? (
                          <span className="text-emerald-600 dark:text-emerald-400">VALID</span>
                        ) : (
                          <span className="text-red-600 dark:text-red-400">REVOKED</span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Participant Full Name
                      </dt>
                      <dd className="font-semibold mt-0.5">{cert.studentName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Certificate ID
                      </dt>
                      <dd className="font-mono font-bold tabular-nums mt-0.5">
                        {cert.certificateNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Training Programme / Topics Covered
                      </dt>
                      <dd className="font-semibold mt-0.5 break-words">{cert.trainingTitle}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Certificate Type
                      </dt>
                      <dd className="font-semibold mt-0.5">{cert.certificateTypeLabel}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Date Issued
                      </dt>
                      <dd className="font-medium mt-0.5">
                        {formatDisplayDateLong(cert.issueDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Training Period
                      </dt>
                      <dd className="font-medium mt-0.5">
                        {formatDisplayDateLong(cert.commencementDate)} &ndash;{' '}
                        {formatDisplayDateLong(cert.completionDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Institution</dt>
                      <dd className="font-medium mt-0.5">
                        Mountain of Fire and Miracles Ministries, International Headquarters
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Department</dt>
                      <dd className="font-medium mt-0.5">
                        Digital Innovation Department ({cert.address})
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Official Certificate Visual Representation (No Private Remarks or Email Exposed) */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-mono uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 font-bold">
                      Official Certificate Facsimile
                    </h3>
                  </div>
                  <MfmCertificatePreview
                    certificateNumber={cert.certificateNumber}
                    verificationToken={cert.verificationToken}
                    studentName={cert.studentName}
                    trainingTitle={cert.trainingTitle}
                    trainingTopics={cert.trainingTopics}
                    certificateType={cert.certificateType}
                    commencementDate={cert.commencementDate}
                    completionDate={cert.completionDate}
                    issueDate={cert.issueDate}
                    status={cert.status}
                    showRemarks={false}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Institutional Guide & QR Verification Explanation */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left pt-2">
          <div
            className={`rounded-xl border p-6 space-y-2.5 ${
              isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <QrCode className="w-6 h-6 text-[#B88D18]" />
            <h3 className="font-serif font-bold text-lg">QR Code Verification</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Every certificate issued by the Digital Innovation Department embeds a unique
              cryptographic QR code. Scanning it with any smartphone camera opens this live
              verification portal directly.
            </p>
          </div>

          <div
            className={`rounded-xl border p-6 space-y-2.5 ${
              isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <Building2 className="w-6 h-6 text-[#B88D18]" />
            <h3 className="font-serif font-bold text-lg">Issuing Authority</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Mountain of Fire and Miracles Ministries, International Headquarters,{' '}
              {MFM_OFFICIAL_BRANDING.address} — Digital Innovation Department. Certificates cover
              both Attendance and Completion tracks.
            </p>
          </div>

          <div
            className={`rounded-xl border p-6 space-y-2.5 ${
              isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <FileCheck2 className="w-6 h-6 text-[#B88D18]" />
            <h3 className="font-serif font-bold text-lg">Tamper-Evident Registry</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Revoked or superseded certificates remain logged in the permanent audit ledger and
              immediately display REVOKED status if presented for verification.
            </p>
          </div>
        </section>

        {/* Discreet Technology Attribution & Optional Return Home */}
        <footer className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#B88D18]" />
            <span>
              {MFM_OFFICIAL_BRANDING.institution} &middot; {MFM_OFFICIAL_BRANDING.department}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span>{MFM_OFFICIAL_BRANDING.poweredBy}</span>
            {setTab && (
              <button
                type="button"
                onClick={() => setTab('home')}
                className="underline hover:text-[#315BFF] cursor-pointer"
              >
                TonyGists Home
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
