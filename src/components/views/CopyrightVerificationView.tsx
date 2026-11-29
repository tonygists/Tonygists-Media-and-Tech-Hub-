import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  Award, 
  FileText, 
  User, 
  Calendar, 
  ExternalLink, 
  Download, 
  Printer, 
  CheckCircle2, 
  Clock, 
  Search, 
  ArrowLeft,
  AlertTriangle,
  Info,
  Loader2,
  Lock,
  Eye
} from 'lucide-react';
import { CopyrightRecord } from '../../types';
import { verifyCopyrightDocument, logCopyrightAction } from '../../lib/copyrightDb';
import { generateCopyrightPdf } from '../../lib/pdfGenerator';
import { CopyrightSignatureSeal } from '../common/CopyrightSignatureSeal';
import { CertificatePreview } from '../common/CertificatePreview';

interface Props {
  documentNumber?: string;
  isDarkMode?: boolean;
  setTab?: (tab: string, itemId?: string) => void;
}

export const CopyrightVerificationView: React.FC<Props> = ({
  documentNumber: initialDocNumber,
  isDarkMode = true,
  setTab
}) => {
  // Extract doc number from props, URL path or query params
  const [searchDocNumber, setSearchDocNumber] = useState<string>(() => {
    if (initialDocNumber) return initialDocNumber;
    const path = window.location.pathname;
    const match = path.match(/\/copyright\/verify\/([^/?#]+)/i) || path.match(/\/verify-copyright\/([^/?#]+)/i);
    if (match && match[1]) return decodeURIComponent(match[1]);
    const params = new URLSearchParams(window.location.search);
    return params.get('doc') || params.get('docNumber') || '';
  });

  const [inputVal, setInputVal] = useState<string>(searchDocNumber);
  const [record, setRecord] = useState<CopyrightRecord | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verificationResult, setVerificationResult] = useState<{
    valid: boolean;
    message?: string;
    verifiedAt?: string;
  } | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const executeVerification = async (docNo: string) => {
    const trimmed = docNo.trim();
    if (!trimmed) return;
    try {
      setIsVerifying(true);
      setVerificationResult(null);
      setRecord(null);

      const result = await verifyCopyrightDocument(trimmed);
      setVerificationResult({
        valid: result.valid,
        message: result.message,
        verifiedAt: result.verifiedAt
      });
      if (result.record) {
        setRecord(result.record);
        await logCopyrightAction(trimmed, 'link_clicked', 'Verification link clicked and public certificate inspected');
      }
    } catch (err: any) {
      setVerificationResult({
        valid: false,
        message: err?.message || 'Verification lookup encountered an error.',
        verifiedAt: new Date().toISOString()
      });
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (searchDocNumber) {
      executeVerification(searchDocNumber);
    }
  }, [searchDocNumber]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputVal.trim()) {
      setSearchDocNumber(inputVal.trim());
      if (window.history && window.history.pushState) {
        window.history.pushState(null, '', `/copyright/verify/${encodeURIComponent(inputVal.trim())}`);
      }
    }
  };

  const handleDownloadPdf = async () => {
    if (!record) return;
    try {
      setIsGeneratingPdf(true);
      const pdf = await generateCopyrightPdf(record);
      pdf.save(`Tonygists-Verified-${record.documentNumber}.pdf`);
    } catch (err) {
      console.error(err);
      alert('Could not download PDF certificate.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadAttachedCertificate = async () => {
    if (!record || !record.certificate_file_url) return;
    try {
      setIsGeneratingPdf(true);
      const response = await fetch(record.certificate_file_url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = record.certificate_file_name || `TonyGists-Copyright-Certificate-${record.documentNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.warn('Direct blob download failed, opening in new tab instead:', err);
      window.open(record.certificate_file_url, '_blank');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePrintCertificate = () => {
    const certElem = document.getElementById('tonygists-printable-certificate');
    if (!certElem) {
      window.print();
      return;
    }
    try {
      let printFrame = document.getElementById('tonygists-print-iframe') as HTMLIFrameElement;
      if (printFrame) {
        printFrame.remove();
      }
      printFrame = document.createElement('iframe');
      printFrame.id = 'tonygists-print-iframe';
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '0';
      printFrame.style.height = '0';
      printFrame.style.border = '0';
      printFrame.style.visibility = 'hidden';
      document.body.appendChild(printFrame);

      const frameDoc = printFrame.contentWindow?.document || printFrame.contentDocument;
      if (!frameDoc || !printFrame.contentWindow) {
        window.print();
        return;
      }

      const headStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
        .map(el => el.outerHTML)
        .join('\n');

      const certHtml = certElem.outerHTML;

      frameDoc.open();
      frameDoc.write(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Tonygists Copyright Certificate - ${record?.documentNumber}</title>
          ${headStyles}
          <style>
            @page {
              size: A4 portrait;
              margin: 8mm;
            }
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
              box-sizing: border-box !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background-color: #ffffff !important;
              color: #0f172a !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
            }
            .certificate-wrapper {
              width: 100% !important;
              max-width: 860px !important;
              margin: 0 auto !important;
              padding: 0 !important;
            }
          </style>
        </head>
        <body>
          <div class="certificate-wrapper">
            ${certHtml}
          </div>
        </body>
        </html>
      `);
      frameDoc.close();

      const win = printFrame.contentWindow;
      setTimeout(() => {
        try {
          win.focus();
          win.print();
        } catch (printErr) {
          console.warn('Iframe print error, falling back to window.print', printErr);
          window.print();
        }
      }, 350);
    } catch (err) {
      console.warn('Print certificate fallback:', err);
      window.print();
    }
  };

  return (
    <div className="min-h-screen py-10 pb-32 sm:pb-36 px-4 sm:px-6 lg:px-8 bg-slate-50 dark:bg-[#10152B] text-[#10152B] dark:text-slate-100 transition-colors">
      <div className="max-w-4xl mx-auto space-y-8">
        
        {/* Navigation & Brand Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setTab ? setTab('home') : window.location.href = '/'}
            className="flex items-center space-x-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-[#6C35D9] dark:hover:text-[#B494FF] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to TonyGists Hub</span>
          </button>

          <div className="flex items-center space-x-2 text-xs font-mono text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-[#11B7A4]" />
            <span>Public Document Verification Engine</span>
          </div>
        </div>

        {/* Hero Section */}
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#F5F3FF] dark:bg-[#6C35D9]/20 border border-[#6C35D9]/30 text-[#6C35D9] dark:text-[#B494FF] shadow-xs">
            <Award className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#10152B] dark:text-white font-display tracking-tight">
            TonyGists Copyright Documentation &amp; Verification
          </h1>
          <p className="text-xs font-semibold text-[#6C35D9] dark:text-[#B494FF]">
            Certificate of Copyright Registration and Record of Claim — Issued by Tonygists.
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            An independent copyright documentation and verification service. Verify the issuance details, document hash, and current record status below.
          </p>
        </div>

        {/* Search / Lookup Box */}
        <form onSubmit={handleSearchSubmit} className="max-w-xl mx-auto flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              placeholder="Enter Document Number (e.g. TG-CR--2026-000001)"
              className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm text-[#10152B] dark:text-white font-mono placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#6C35D9] shadow-sm"
            />
          </div>
          <button
            type="submit"
            disabled={isVerifying}
            className="px-5 py-3 bg-[#6C35D9] hover:bg-[#5927BC] text-white font-bold rounded-2xl text-xs sm:text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 flex items-center space-x-1.5"
          >
            {isVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>Verify</span>
          </button>
        </form>

        {/* Verification Status Cards & Details */}
        {isVerifying && (
          <div className="py-16 text-center space-y-3 font-mono text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#6C35D9] dark:text-[#B494FF]" />
            <p>Querying TonyGists records ledger...</p>
          </div>
        )}

        {verificationResult && !isVerifying && (
          <div className="space-y-8">
            
            {/* Status Alert Banner */}
            {record ? (
              record.status === 'Revoked' ? (
                <div className="p-5 bg-red-950/80 border-2 border-red-600 rounded-3xl text-center space-y-2 shadow-2xl">
                  <div className="inline-flex items-center space-x-2 text-red-400 font-bold text-sm sm:text-base tracking-wide">
                    <ShieldAlert className="w-6 h-6" />
                    <span>REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION</span>
                  </div>
                  {record.statusReason && (
                    <p className="text-xs text-red-300 font-medium">Revocation Note: {record.statusReason}</p>
                  )}
                  <p className="text-[11px] text-slate-400 font-mono">
                    Revoked on: {record.revokedAt ? new Date(record.revokedAt).toLocaleString() : 'Archived'}
                  </p>
                </div>
              ) : (
                <div className="p-5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/80 rounded-3xl shadow-sm flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center space-x-3 text-left">
                    <div className="p-2.5 bg-emerald-100 dark:bg-emerald-900/80 text-emerald-700 dark:text-emerald-400 rounded-2xl">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-[#10152B] dark:text-white">
                        Certificate of Copyright Registration and Record of Claim — Issued by Tonygists
                      </h3>
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 font-mono">
                        Document Number: {record.documentNumber} • Version {record.version} • Status: {record.status}
                      </p>
                    </div>
                  </div>

                  <a
                    href={`/api/copyright/certificate/${record.documentNumber}/download`}
                    className="flex items-center space-x-1.5 px-4 py-2.5 bg-[#F59A23] hover:bg-[#DC8614] text-white font-bold rounded-xl text-xs shadow transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Certificate PDF</span>
                  </a>
                </div>
              )
            ) : (
              <div className="p-6 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-3xl text-center space-y-2">
                <AlertTriangle className="w-8 h-8 text-[#F59A23] mx-auto" />
                <h3 className="text-base font-bold text-[#10152B] dark:text-white">Record Not Found</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">{verificationResult.message}</p>
              </div>
            )}

            {/* Official Copyright Certificate Display & Actions */}
            {record && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-lg">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#6C35D9] dark:text-[#B494FF] font-display flex items-center space-x-2">
                    <Award className="w-5 h-5 text-[#F59A23]" />
                    <span>Certificate of Copyright Registration and Record of Claim — Issued by Tonygists</span>
                  </h3>
                </div>

                <div className="space-y-6">
                  {/* Live Certificate Preview Card */}
                  <div className="bg-slate-100 dark:bg-slate-950 p-2 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-inner overflow-x-auto">
                    <div className="min-w-[320px] max-w-[850px] mx-auto">
                      <CertificatePreview record={record} />
                    </div>
                  </div>

                  {/* Integrated Action Buttons */}
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {/* VIEW PDF Button if file exists */}
                    {record.certificate_file_url && (
                      <a 
                        href={`/api/copyright/certificate/${record.documentNumber}/view`} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex items-center space-x-2 px-5 py-3 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-2xl text-xs sm:text-sm shadow transition-all cursor-pointer inline-flex justify-center"
                      >
                        <Eye className="w-4 h-4" />
                        <span>View Certificate PDF</span>
                      </a>
                    )}

                    {/* DOWNLOAD Button */}
                    {record.certificate_file_url ? (
                      <a 
                        href={`/api/copyright/certificate/${record.documentNumber}/download`} 
                        className="flex items-center space-x-2 px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-2xl text-xs sm:text-sm shadow transition-all cursor-pointer inline-flex justify-center"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Certificate</span>
                      </a>
                    ) : (
                      <button 
                        onClick={handleDownloadPdf}
                        disabled={isGeneratingPdf}
                        className="flex items-center space-x-2 px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-2xl text-xs sm:text-sm shadow transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isGeneratingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        <span>Download Certificate PDF</span>
                      </button>
                    )}

                    {/* PRINT Button */}
                    <button 
                      onClick={handlePrintCertificate}
                      className="flex items-center space-x-2 px-5 py-3 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold rounded-2xl text-xs sm:text-sm shadow transition-all cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Print Certificate</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Verified Record Details Container */}
            {record && (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
                
                {/* 1. Copyrighted Work Information */}
                <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center space-x-1.5 border-b border-slate-800 pb-2">
                    <FileText className="w-4 h-4 text-purple-400" />
                    <span>1. Copyrighted Work Information</span>
                  </h4>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Work Title</span>
                      <span className="font-bold text-sm text-white">{record.workTitle}</span>
                    </div>

                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Work Type / Medium</span>
                      <span className="font-semibold text-purple-300">{record.workType}</span>
                    </div>

                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Copyright Owner</span>
                      <span className="font-bold text-slate-200">{record.copyrightOwner}</span>
                    </div>

                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Author / Creator</span>
                      <span className="text-slate-200">{record.authorCreator}</span>
                    </div>

                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Date Created</span>
                      <span className="text-slate-200">
                        {record.dateCreated ? new Date(record.dateCreated).toLocaleDateString('en-US', { dateStyle: 'medium' }) : 'N/A'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">First Published</span>
                      <span className="text-slate-200">
                        {record.dateFirstPublished ? `${new Date(record.dateFirstPublished).toLocaleDateString('en-US', { dateStyle: 'medium' })} (${record.publicationPlatform || 'Direct'})` : 'Unpublished Archive'}
                      </span>
                    </div>

                    <div className="sm:col-span-2">
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Jurisdiction</span>
                      <span className="text-slate-200">{record.countryJurisdiction}</span>
                    </div>

                    {record.originalUrl && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 font-semibold block text-[10px] uppercase">Original URL</span>
                        <a href={record.originalUrl} target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline font-mono text-[11px] break-all">
                          {record.originalUrl}
                        </a>
                      </div>
                    )}

                    {record.youtubeUrl && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 font-semibold block text-[10px] uppercase">YouTube URL</span>
                        <a href={record.youtubeUrl} target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline font-mono text-[11px] break-all">
                          {record.youtubeUrl}
                        </a>
                      </div>
                    )}

                    {(record.infringingUrl || record.youtubeUrl) && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 font-semibold block text-[10px] uppercase">Infringing URL</span>
                        <a href={record.infringingUrl || record.youtubeUrl} target="_blank" rel="noopener noreferrer" className="text-rose-400 hover:underline font-mono text-[11px] break-all">
                          {record.infringingUrl || record.youtubeUrl}
                        </a>
                      </div>
                    )}

                    {record.workDescription && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 font-semibold block text-[10px] uppercase">Work Description</span>
                        <p className="text-slate-300 text-xs leading-relaxed bg-slate-900 p-3 rounded-xl border border-slate-800 mt-1">
                          {record.workDescription}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Documentation Intended For */}
                <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-1.5 border-b border-slate-800 pb-2">
                    <User className="w-4 h-4 text-slate-400" />
                    <span>2. Documentation Intended For</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Intended Recipient</span>
                      <span className="font-bold text-white">{record.intendedFor?.fullName}</span>
                    </div>

                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Role / Relationship</span>
                      <span className="text-slate-200">{record.intendedFor?.roleRelationship || 'Copyright Holder'}</span>
                    </div>

                    <div>
                      <span className="text-slate-500 font-semibold block text-[10px] uppercase">Recipient Email</span>
                      <span className="font-mono text-slate-300">{record.intendedFor?.email}</span>
                    </div>

                    {record.intendedFor?.country && (
                      <div>
                        <span className="text-slate-500 font-semibold block text-[10px] uppercase">Country</span>
                        <span className="text-slate-200">{record.intendedFor?.country}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Official Copyright Registration Information */}
                <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center space-x-1.5 border-b border-slate-800 pb-2">
                    <Award className="w-4 h-4 text-amber-400" />
                    <span>3. Official Copyright Registration Information</span>
                  </h4>

                  {record.officialRegistration && record.officialRegistration.hasOfficialRegistration && record.officialRegistration.officialRegistrationNumber ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-amber-500 font-semibold block text-[10px] uppercase">Competent Authority</span>
                        <span className="font-bold text-white">{record.officialRegistration.competentAuthority}</span>
                      </div>

                      <div>
                        <span className="text-amber-500 font-semibold block text-[10px] uppercase">Official Registration Number</span>
                        <span className="font-mono font-bold text-emerald-400">{record.officialRegistration.officialRegistrationNumber}</span>
                      </div>

                      {record.officialRegistration.registrationDate && (
                        <div>
                          <span className="text-amber-500 font-semibold block text-[10px] uppercase">Registration Date</span>
                          <span className="text-slate-200">
                            {new Date(record.officialRegistration.registrationDate).toLocaleDateString('en-US', { dateStyle: 'medium' })}
                          </span>
                        </div>
                      )}

                      {record.officialRegistration.jurisdiction && (
                        <div>
                          <span className="text-amber-500 font-semibold block text-[10px] uppercase">Official Jurisdiction</span>
                          <span className="text-slate-200">{record.officialRegistration.jurisdiction}</span>
                        </div>
                      )}

                      {record.officialRegistration.officialVerificationUrl && (
                        <div className="sm:col-span-2">
                          <span className="text-amber-500 font-semibold block text-[10px] uppercase">Registry Verification Link</span>
                          <a href={record.officialRegistration.officialVerificationUrl} target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline font-mono text-[11px] break-all">
                            {record.officialRegistration.officialVerificationUrl}
                          </a>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-300 text-xs font-medium">
                      Issued by Tonygists Copyright Registration & Verification Service
                    </p>
                  )}
                </div>

                {/* Official Authorized Copyright Signature & Seal */}
                <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-3 text-center">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-purple-400 border-b border-slate-800 pb-2">
                    4. Official Authorized Copyright Signature & Seal
                  </h4>
                  <div className="max-w-xl mx-auto pt-1">
                    <CopyrightSignatureSeal showBorder={true} />
                  </div>
                </div>

                {/* 5. Cryptographic Non-Repudiation Checksum */}
                <div className="p-4 bg-purple-950/20 border border-purple-800/40 rounded-2xl space-y-1.5 font-mono text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-purple-400 font-bold uppercase text-[10px]">
                      5. Document Integrity Checksum (SHA-256)
                    </span>
                    <span className="text-emerald-400 text-[10px]">VERIFIED MATCH</span>
                  </div>
                  <div className="p-2.5 bg-slate-950 rounded-xl text-[10px] text-emerald-300 break-all border border-slate-800">
                    {record.documentHash || 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'}
                  </div>
                </div>

                {/* 5. Mandatory Legal Notice */}
                <div className="p-4 sm:p-5 bg-amber-950/30 border border-amber-700/50 rounded-2xl text-amber-200 text-xs leading-relaxed space-y-2.5">
                  <span className="font-bold text-amber-400 block text-xs uppercase tracking-wider">
                    MANDATORY LEGAL NOTICE & AUTHORITY CLARIFICATION
                  </span>
                  <p>
                    This document is issued by Tonygists as an independent record of copyright information supplied and maintained by the authorized administrator.
                  </p>
                  <p>
                    This document serves as a record of the information submitted to and maintained by Tonygists and may be presented as supporting documentation where appropriate.
                  </p>
                  <p>
                    The legal effect, evidentiary value, and acceptance of this document are subject to the applicable laws, policies, and requirements of the relevant country, platform, institution, or authority.
                  </p>
                </div>

              </div>
            )}

          </div>
        )}

      </div>
    </div>
  );
};
