import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { CopyrightRecord } from '../../types';
import { CopyrightSignatureSeal } from './CopyrightSignatureSeal';
import { 
  Award, 
  FileText, 
  Info, 
  ShieldCheck, 
  ShieldAlert, 
  Check, 
  Copy 
} from 'lucide-react';

interface CertificatePreviewProps {
  record: CopyrightRecord;
}

export const CertificatePreview: React.FC<CertificatePreviewProps> = ({ record }) => {
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  const verificationUrl = record.verificationUrl || `https://tonygists.name.ng/copyright/verify/${record.documentNumber}`;

  useEffect(() => {
    if (record) {
      QRCode.toDataURL(verificationUrl, {
        width: 180,
        margin: 1,
        color: {
          dark: '#0c1d4a',
          light: '#ffffff'
        }
      })
        .then(setQrCodeUrl)
        .catch(err => console.error('Failed to generate QR code in CertificatePreview:', err));
    }
  }, [record, verificationUrl]);

  const handleCopyHash = () => {
    if (record.documentHash) {
      navigator.clipboard.writeText(record.documentHash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  return (
    <div 
      id="tonygists-printable-certificate"
      className="relative w-full max-w-[850px] mx-auto bg-white text-slate-900 border-[8px] sm:border-[12px] border-amber-500 rounded-2xl p-4 sm:p-8 md:p-10 shadow-2xl overflow-hidden font-sans"
    >
      {/* Ornate Gold Double Vector Border */}
      <div className="absolute inset-2 sm:inset-3 border border-purple-900 pointer-events-none rounded-xl" />
      <div className="absolute inset-3 sm:inset-4 border border-amber-300 pointer-events-none rounded-lg" />

      {/* Status Banners */}
      {record.status === 'Revoked' && (
        <div className="mb-6 p-3 bg-red-100 border-2 border-red-600 rounded-xl text-center relative z-10">
          <div className="flex items-center justify-center space-x-2 text-red-700 font-black text-sm tracking-wide">
            <ShieldAlert className="w-5 h-5" />
            <span>REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION</span>
          </div>
          {record.statusReason && (
            <p className="text-xs text-red-600 mt-1 font-medium">Reason: {record.statusReason}</p>
          )}
        </div>
      )}

      {record.status === 'Official Registration Supplied' && (
        <div className="mb-6 p-2.5 bg-emerald-50 border border-emerald-500 rounded-xl text-center relative z-10">
          <div className="flex items-center justify-center space-x-2 text-emerald-800 font-bold text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>GENUINE OFFICIAL GOVERNMENT REGISTRATION DETAILS RECORDED</span>
          </div>
        </div>
      )}

      {/* Certificate Header */}
      <div className="text-center space-y-1 relative z-10">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-purple-950 text-amber-400 mb-2 shadow-inner">
          <Award className="w-6 h-6" />
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-purple-950 tracking-tight font-display uppercase">
          Tonygists Media & Tech Hub
        </h1>
        <p className="text-[11px] uppercase tracking-widest text-slate-500 font-bold">
          Digital Documentation & Intellectual Property Record Desk • tonygists.name.ng
        </p>
        <div className="w-32 h-0.5 bg-gradient-to-r from-transparent via-amber-500 to-transparent mx-auto my-3" />
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-wide">
          TONYGISTS COPYRIGHT DOCUMENTATION CERTIFICATE
        </h2>
      </div>

      {/* Document Number Banner */}
      <div className="mt-4 mb-6 p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-700 relative z-10">
        <div>
          <span className="text-slate-400">DOCUMENT REF:</span>{' '}
          <span className="font-bold text-rose-700 text-sm">{record.documentNumber}</span>
        </div>
        <div>
          <span className="text-slate-400">VERSION:</span> <span className="font-bold text-slate-900">{record.version}</span>
        </div>
        <div>
          <span className="text-slate-400">ISSUED:</span>{' '}
          <span className="font-semibold text-slate-900">
            {new Date(record.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* Main Structured Sections Grid */}
      <div className="space-y-5 text-xs text-slate-800 relative z-10">
        
        {/* 1. Copyrighted Work Information */}
        <div className="p-4 bg-purple-50/40 rounded-xl border border-purple-100">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-purple-900 border-b border-purple-200 pb-1.5 mb-3 flex items-center space-x-1.5">
            <FileText className="w-3.5 h-3.5 text-purple-700" />
            <span>1. Copyrighted Work Information</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            <div>
              <span className="text-slate-500 font-semibold block text-[10px]">WORK TITLE</span>
              <span className="font-bold text-sm text-slate-950">{record.workTitle}</span>
            </div>
            <div>
              <span className="text-slate-500 font-semibold block text-[10px]">WORK TYPE / MEDIUM</span>
              <span className="font-semibold text-purple-900">{record.workType}</span>
            </div>
            <div>
              <span className="text-slate-500 font-semibold block text-[10px]">COPYRIGHT OWNER</span>
              <span className="font-bold text-slate-900">{record.copyrightOwner}</span>
            </div>
            <div>
              <span className="text-slate-500 font-semibold block text-[10px]">AUTHOR / CREATOR</span>
              <span className="font-medium text-slate-900">{record.authorCreator}</span>
            </div>
            <div>
              <span className="text-slate-500 font-semibold block text-[10px]">DATE CREATED</span>
              <span className="font-medium text-slate-900">
                {record.dateCreated ? new Date(record.dateCreated).toLocaleDateString('en-US', { dateStyle: 'medium' }) : 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 font-semibold block text-[10px]">FIRST PUBLISHED</span>
              <span className="font-medium text-slate-900">
                {record.dateFirstPublished ? `${new Date(record.dateFirstPublished).toLocaleDateString('en-US', { dateStyle: 'medium' })} (${record.publicationPlatform || 'Direct'})` : 'Unpublished / Original Archive'}
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500 font-semibold block text-[10px]">JURISDICTION / COUNTRY</span>
              <span className="font-medium text-slate-900">{record.countryJurisdiction || 'International / Universal'}</span>
            </div>
            {record.originalUrl && (
              <div className="sm:col-span-2">
                <span className="text-slate-500 font-semibold block text-[10px]">ORIGINAL CONTENT URL</span>
                <a href={record.originalUrl} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline break-all font-mono text-[11px]">
                  {record.originalUrl}
                </a>
              </div>
            )}
            {record.youtubeUrl && (
              <div className="sm:col-span-2">
                <span className="text-slate-500 font-semibold block text-[10px]">YOUTUBE URL</span>
                <a href={record.youtubeUrl} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline break-all font-mono text-[11px]">
                  {record.youtubeUrl}
                </a>
              </div>
            )}
            {(record.infringingUrl || (record.youtubeUrl && record.youtubeUrl !== record.originalUrl)) && (
              <div className="sm:col-span-2 mt-1">
                <span className="text-slate-500 font-semibold block text-[10px]">INFRINGING URL</span>
                <a href={record.infringingUrl || record.youtubeUrl} target="_blank" rel="noopener noreferrer" className="text-rose-700 hover:underline break-all font-mono text-[11px]">
                  {record.infringingUrl || record.youtubeUrl}
                </a>
              </div>
            )}
            {record.workDescription && (
              <div className="sm:col-span-2 mt-1">
                <span className="text-slate-500 font-semibold block text-[10px]">WORK SUMMARY & DESCRIPTION</span>
                <p className="text-slate-700 text-[11px] leading-relaxed bg-white/70 p-2 rounded-lg border border-purple-100 whitespace-pre-wrap">
                  {record.workDescription}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 2. Documentation Intended For */}
        {record.intendedFor && (
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5 mb-3 flex items-center space-x-1.5">
              <Info className="w-3.5 h-3.5 text-slate-700" />
              <span>2. Documentation Intended For</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              <div>
                <span className="text-slate-500 font-semibold block text-[10px]">INTENDED RECIPIENT</span>
                <span className="font-bold text-slate-950">{record.intendedFor.fullName}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block text-[10px]">ROLE / RELATIONSHIP</span>
                <span className="font-semibold text-slate-800">{record.intendedFor.roleRelationship || 'Copyright Holder'}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block text-[10px]">EMAIL ADDRESS</span>
                <span className="font-mono text-slate-800">{record.intendedFor.email}</span>
              </div>
              {record.intendedFor.phone && (
                <div>
                  <span className="text-slate-500 font-semibold block text-[10px]">PHONE NUMBER</span>
                  <span className="font-mono text-slate-800">{record.intendedFor.phone}</span>
                </div>
              )}
              {(record.intendedFor.country || record.intendedFor.address) && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500 font-semibold block text-[10px]">LOCATION / ADDRESS</span>
                  <span className="text-slate-800">{[record.intendedFor.address, record.intendedFor.country].filter(Boolean).join(', ')}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. Official Copyright Registration Information */}
        <div className="p-4 bg-amber-50/40 rounded-xl border border-amber-200/80">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-900 border-b border-amber-200 pb-1.5 mb-3 flex items-center space-x-1.5">
            <Award className="w-3.5 h-3.5 text-amber-700" />
            <span>3. Official Copyright Registration Information</span>
          </h4>
          
          {record.officialRegistration && record.officialRegistration.hasOfficialRegistration && record.officialRegistration.officialRegistrationNumber ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              <div>
                <span className="text-amber-800 font-semibold block text-[10px]">COMPETENT AUTHORITY</span>
                <span className="font-bold text-slate-950">{record.officialRegistration.competentAuthority || 'Official Registry'}</span>
              </div>
              <div>
                <span className="text-amber-800 font-semibold block text-[10px]">OFFICIAL REGISTRATION NUMBER</span>
                <span className="font-bold text-emerald-800 font-mono">{record.officialRegistration.officialRegistrationNumber}</span>
              </div>
              {record.officialRegistration.registrationDate && (
                <div>
                  <span className="text-amber-800 font-semibold block text-[10px]">REGISTRATION DATE</span>
                  <span className="font-medium text-slate-900">
                    {new Date(record.officialRegistration.registrationDate).toLocaleDateString('en-US', { dateStyle: 'medium' })}
                  </span>
                </div>
              )}
              {record.officialRegistration.jurisdiction && (
                <div>
                  <span className="text-amber-800 font-semibold block text-[10px]">OFFICIAL JURISDICTION</span>
                  <span className="font-medium text-slate-900">{record.officialRegistration.jurisdiction}</span>
                </div>
              )}
              {record.officialRegistration.officialCertificateReference && (
                <div>
                  <span className="text-amber-800 font-semibold block text-[10px]">CERTIFICATE REF / CODE</span>
                  <span className="font-mono text-slate-900">{record.officialRegistration.officialCertificateReference}</span>
                </div>
              )}
              {record.officialRegistration.officialVerificationUrl && (
                <div className="sm:col-span-2">
                  <span className="text-amber-800 font-semibold block text-[10px]">OFFICIAL REGISTRY VERIFICATION URL</span>
                  <a href={record.officialRegistration.officialVerificationUrl} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline font-mono text-[11px] break-all">
                    {record.officialRegistration.officialVerificationUrl}
                  </a>
                </div>
              )}
            </div>
          ) : (
            <p className="text-amber-950 font-medium text-[11px]">
              Issued by Tonygists Copyright Registration & Verification Service
            </p>
          )}
        </div>

        {/* 4. Copyright Evidence & Supporting Records */}
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5 mb-3 flex items-center space-x-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
            <span>4. Copyright Evidence & Supporting Records</span>
          </h4>
          {record.evidenceFiles && record.evidenceFiles.length > 0 ? (
            <div className="space-y-1.5">
              {record.evidenceFiles.map((ev, i) => (
                <div key={ev.id || i} className="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-slate-200">
                  <span className="font-medium text-slate-900">{ev.title}</span>
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 bg-slate-100 rounded text-slate-600">{ev.type.replace('_', ' ')}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-500 italic text-[11px]">
              Primary creator ownership declaration and cryptographic timestamps archived in the system database.
            </p>
          )}
        </div>

        {/* Official Authorized Copyright Signature & Seal */}
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/90 shadow-sm text-center">
          <span className="block text-[10px] font-mono font-bold uppercase tracking-widest text-purple-900 mb-2">
            Official Authorized Copyright Signature & Seal
          </span>
          <div className="max-w-xl mx-auto">
            <CopyrightSignatureSeal showBorder={false} />
          </div>
        </div>

        {/* 5. Verification & Security Section */}
        <div className="p-4 bg-slate-900 text-white rounded-xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h5 className="font-bold text-amber-400 text-xs uppercase tracking-wider">
              Digital Verification & Audit Signature
            </h5>
            <p className="text-[11px] text-slate-300">
              Scan the QR code or visit:{' '}
              <span className="font-mono text-purple-300 break-all">{verificationUrl}</span>
            </p>
            <p className="text-[10px] text-slate-400">
              Authorized Representative: <span className="text-slate-200">{record.authorizedRepresentative || 'Tonygists Executive Certification Desk'}</span>
            </p>
            <div className="pt-1">
              <span className="text-[9px] uppercase tracking-wider text-slate-400 block font-mono">
                DOCUMENT INTEGRITY CHECKSUM (SHA-256):
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="font-mono text-[9px] text-emerald-400 break-all">
                  {record.documentHash || 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'}
                </span>
                {record.documentHash && (
                  <button 
                    onClick={handleCopyHash}
                    className="p-1 hover:bg-slate-800 rounded text-purple-300 transition-colors"
                    title="Copy verification hash"
                  >
                    {copiedHash ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
              </div>
            </div>
          </div>

          {qrCodeUrl && (
            <div className="flex-shrink-0 bg-white p-2 rounded-xl shadow-lg border border-purple-400">
              <img src={qrCodeUrl} alt="Certificate Verification QR Code" className="w-24 h-24 object-contain" referrerPolicy="no-referrer" />
            </div>
          )}
        </div>

        {/* 6. Truthful Legal Disclaimer */}
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 text-[10px] leading-relaxed space-y-1.5">
          <span className="font-bold block uppercase text-amber-900 tracking-wider text-[10px]">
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
    </div>
  );
};
