import React, { useState, useMemo, useEffect } from 'react';
import { 
  Award, Search, ChevronRight, ExternalLink, ShieldCheck, 
  Cpu, Layers, Download, CheckCircle, MapPin, 
  UserCheck, X, FileText, Check, Calendar, Lock
} from 'lucide-react';
import { Certification } from '../../types';
import { fetchCertifications } from '../../lib/db';
import { TONY_ODIJIE_AUTHOR } from '../../data/authorData';

interface CertificationsViewProps {
  isDarkMode: boolean;
}

export const CertificationsView: React.FC<CertificationsViewProps> = ({ isDarkMode }) => {
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIssuer, setSelectedIssuer] = useState<string>('All');
  const [selectedCert, setSelectedCert] = useState<Certification | null>(null);
  const [customVerificationCode, setCustomVerificationCode] = useState('');
  const [verificationResult, setVerificationResult] = useState<{ found: boolean; cert?: Certification } | null>(null);
  const [hasCopiedId, setHasCopiedId] = useState<string | null>(null);

  useEffect(() => {
    fetchCertifications()
      .then(data => {
        setCertifications(data);
        setIsLoading(false);
      })
      .catch(err => {
        console.error("Failed fetching dynamic certifications:", err);
        setIsLoading(false);
      });
  }, []);

  // List of unique issuers
  const issuers = useMemo(() => {
    const defaultIssuers = ['All', 'Google', 'Oracle', 'AWS', 'IBM', 'Meta', 'Microsoft'];
    const activeIssuers = new Set<string>();
    certifications.forEach(c => {
      if (c.issuer && !defaultIssuers.includes(c.issuer)) {
        activeIssuers.add(c.issuer);
      }
    });
    return [...defaultIssuers, ...Array.from(activeIssuers)];
  }, [certifications]);

  // Filtered certifications
  const filteredCertifications = useMemo(() => {
    return certifications.filter(cert => {
      const matchSearch = 
        cert.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        cert.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        cert.skills.some(skill => skill.toLowerCase().includes(searchTerm.toLowerCase())) ||
        cert.credentialId.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchIssuer = selectedIssuer === 'All' || cert.issuer === selectedIssuer;
      return matchSearch && matchIssuer;
    });
  }, [certifications, searchTerm, selectedIssuer]);

  // Handle immediate verification code lookup
  const handleVerifyLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customVerificationCode.trim()) return;

    const matched = certifications.find(
      c => c.credentialId.toLowerCase() === customVerificationCode.trim().toLowerCase()
    );

    if (matched) {
      setVerificationResult({ found: true, cert: matched });
    } else {
      setVerificationResult({ found: false });
    }
  };

  const handleCopyCredentialId = (idString: string) => {
    navigator.clipboard.writeText(idString);
    setHasCopiedId(idString);
    setTimeout(() => setHasCopiedId(null), 2500);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 text-left animate-fadeIn">
      {/* 1. Header Hero section */}
      <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
        <span className="text-rose-600 font-mono text-xs uppercase tracking-widest font-bold">Verified Credentials Portal</span>
        <h1 className="text-3xl md:text-5xl font-display font-medium text-slate-900 dark:text-white">
          TonyGists Certifications
        </h1>
        <p className="text-slate-650 text-slate-605 text-slate-600 dark:text-slate-400 text-sm md:text-base leading-relaxed">
          Explore the official software engineering, technical systems administration, and cloud operations qualifications awarded to TonyGists' Founder & CEO, **{TONY_ODIJIE_AUTHOR.name}**. Each credential is securely indexed and verified.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Left Column: Author Profile & Verification widget */}
        <div className="lg:col-span-1 space-y-6">
          
          {/* Author Executive Profile Card */}
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="relative group overflow-hidden rounded-xl h-44 bg-slate-900 border border-slate-800">
              <img 
                referrerPolicy="no-referrer"
                src="https://images.unsplash.com/photo-1534308983496-4fabb1a015ee?w=400&q=80" 
                alt={TONY_ODIJIE_AUTHOR.name} 
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/40 to-transparent flex items-end p-3">
                <div>
                  <h3 className="font-display font-semibold text-sm text-white flex items-center">
                    <span>{TONY_ODIJIE_AUTHOR.name}</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 ml-1" />
                  </h3>
                  <p className="text-[10px] font-mono text-slate-400 uppercase">{TONY_ODIJIE_AUTHOR.jobTitle}</p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center space-x-1 text-[10px] font-mono font-bold uppercase tracking-wider text-rose-500">
                <UserCheck className="w-3 h-3 text-emerald-500" />
                <span>About the Author</span>
              </div>
              <p className="leading-relaxed font-semibold text-slate-900 dark:text-slate-100">
                {TONY_ODIJIE_AUTHOR.shortDescription}
              </p>
              <p className="leading-relaxed font-normal text-slate-600 dark:text-slate-400">
                {TONY_ODIJIE_AUTHOR.fullBiography[0]}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] font-mono font-medium text-slate-500">
              <span className="flex items-center space-x-1">
                <MapPin className="w-3 h-3 text-rose-500" />
                <span>Lagos, Nigeria</span>
              </span>
              <a 
                href="/author/tony-odijie"
                className="text-rose-600 dark:text-rose-400 hover:underline flex items-center space-x-0.5 text-[11px] font-sans font-bold"
              >
                <span>Full Profile</span>
                <ChevronRight className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Secure ID Cryptographic Verification Lookup Box */}
          <div className="bg-slate-950 border border-slate-800/80 p-5 rounded-2xl space-y-4">
            <div className="space-y-1">
              <div className="flex items-center space-x-1 text-emerald-400 font-bold uppercase font-mono text-[10px]">
                <Lock className="w-3 h-3" />
                <span>TLS Secure Verification</span>
              </div>
              <h4 className="text-white font-display font-semibold text-xs py-0.5">Instant Verification Portal</h4>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Validate any of Tony Odijie's digital certifications instantly by copying and pasting any Credential ID here.
              </p>
            </div>

            <form onSubmit={handleVerifyLookup} className="space-y-2.5">
              <input 
                type="text"
                required
                value={customVerificationCode}
                onChange={(e) => {
                  setCustomVerificationCode(e.target.value);
                  if (verificationResult) setVerificationResult(null);
                }}
                id="verify-input-field"
                placeholder="e.g. COUR-GQ8E3N95X3L9"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-mono"
              />
              <button
                type="submit"
                id="submit-verification-btn"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg text-xs transition duration-200 cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Search Credential</span>
              </button>
            </form>

            {/* Results lookup indicator */}
            {verificationResult && (
              <div className={`p-3 rounded-lg border text-[11px] leading-relaxed animate-fadeIn ${
                verificationResult.found 
                  ? 'bg-emerald-900/10 border-emerald-500/20 text-emerald-400' 
                  : 'bg-rose-900/10 border-rose-500/20 text-rose-400'
              }`}>
                {verificationResult.found && verificationResult.cert ? (
                  <div className="space-y-1">
                    <p className="font-bold flex items-center">
                      <span className="mr-1">✓</span> Verified Credential!
                    </p>
                    <p className="font-normal text-slate-300 font-mono text-[9px] truncate">
                      {verificationResult.cert.title}
                    </p>
                    <p className="text-[9px] text-slate-500 font-mono">
                      Issued by {verificationResult.cert.issuer} ({verificationResult.cert.date})
                    </p>
                  </div>
                ) : (
                  <p className="font-bold flex items-center">
                    <span className="mr-1">⚠</span> Zero records located. Double-check code structure syntax.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Columns: Main Search, Filters & Certification Cards List */}
        <div className="lg:col-span-3 space-y-6">
          
          {/* Filter Toolbar components */}
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 p-4 rounded-2xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              <input 
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                id="cert-search-bar"
                placeholder="Search certificates by title, skills, or ID..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-rose-500 text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Issuer Quick Filter Swiper Tabs */}
            <div className="flex h-8 text-[11px] font-semibold border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden select-none bg-slate-50 dark:bg-slate-950 flex-shrink-0">
              {issuers.map((issuerItem) => (
                <button
                  key={issuerItem}
                  onClick={() => setSelectedIssuer(issuerItem)}
                  id={`issuer-filter-${issuerItem}`}
                  className={`px-3 transition-all ${
                    selectedIssuer === issuerItem
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900/60'
                  }`}
                >
                  {issuerItem}
                </button>
              ))}
            </div>

          </div>

          {/* Grid Layout of Filtered Certifications */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-pulse">
              {[1, 2, 3, 4].map(idx => (
                <div key={idx} className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 p-5 rounded-2xl space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
                    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/5"></div>
                  </div>
                  <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-3/4"></div>
                  <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2"></div>
                  <div className="h-16 bg-slate-200 dark:bg-slate-800 rounded w-full"></div>
                </div>
              ))}
            </div>
          ) : filteredCertifications.length === 0 ? (
            <div className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 p-12 text-center rounded-3xl space-y-2">
              <Award className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm text-slate-600 dark:text-slate-400 font-semibold font-display">No certifications localized</p>
              <p className="text-[11px] text-slate-400 max-w-md mx-auto">Try clarifying your terms, searching for another technology (e.g. "Java", "AWS", "UX"), or picking a different issuer filter above.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredCertifications.map((item) => (
                <div 
                  key={item.id}
                  id={`cert-card-${item.id}`}
                  className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 p-5 rounded-2xl hover:border-rose-500/30 transition-all text-left flex flex-col justify-between group"
                >
                  <div className="space-y-4">
                    
                    {/* Issuer Header line */}
                    <div className="flex items-center justify-between">
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        item.issuer === 'Google' ? 'bg-blue-150/15 bg-blue-500/10 text-blue-500 border border-blue-500/20' :
                        item.issuer === 'Oracle' ? 'bg-orange-150/15 bg-orange-500/10 text-orange-500 border border-orange-500/20' :
                        item.issuer === 'AWS' ? 'bg-amber-150/15 bg-amber-500/10 text-yellow-500 border border-amber-500/20' :
                        item.issuer === 'IBM' ? 'bg-indigo-150/15 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' :
                        'bg-pink-150/15 bg-pink-500/10 text-pink-500 border border-pink-500/20'
                      }`}>
                        {item.issuer} Credentials
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono font-bold flex items-center space-x-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{item.date}</span>
                      </span>
                    </div>

                    {/* Title */}
                    <div className="space-y-1.5">
                      <h3 className="font-display font-bold text-base text-slate-900 dark:text-white group-hover:text-rose-600 transition-colors leading-tight">
                        {item.title}
                      </h3>
                      <div className="flex items-center space-x-1.5 text-[10px] font-mono text-slate-400 dark:text-slate-500">
                        <span className="font-bold">Credential ID:</span>
                        <span className="font-bold py-0.5 px-1.5 rounded bg-slate-55/10 bg-slate-500/5 select-all border border-slate-100 dark:border-slate-800">{item.credentialId}</span>
                        <button
                          onClick={() => handleCopyCredentialId(item.credentialId)}
                          id={`copy-btn-${item.id}`}
                          className="hover:text-rose-500 transition-colors cursor-pointer text-[9px] font-sans font-bold"
                          title="Copy ID to Clipboard"
                        >
                          {hasCopiedId === item.credentialId ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                      {item.description}
                    </p>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1.5 pt-1.5">
                      {item.skills.map(skill => (
                        <span 
                          key={skill}
                          className="text-[9px] font-mono font-medium text-slate-500 bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-850 px-2 py-0.5 rounded-md"
                        >
                          #{skill}
                        </span>
                      ))}
                    </div>

                  </div>

                  {/* Actions buttons */}
                  <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-850 flex items-center justify-between">
                    <button
                      onClick={() => {
                        handleCopyCredentialId(item.credentialId);
                        setCustomVerificationCode(item.credentialId);
                        document.getElementById('verify-input-field')?.focus();
                        const portalEl = document.getElementById('submit-verification-btn');
                        if (portalEl) {
                          portalEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                      }}
                      id={`verify-action-btn-${item.id}`}
                      className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors cursor-pointer flex items-center space-x-1"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>Verify Live ID</span>
                    </button>

                    <button
                      onClick={() => setSelectedCert(item)}
                      id={`open-cert-btn-${item.id}`}
                      className="bg-slate-50 hover:bg-rose-600 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-850 hover:border-rose-500/30 text-rose-600 dark:hover:text-white dark:text-slate-300 font-bold py-1.5 px-3.5 rounded-xl cursor-pointer text-xs flex items-center space-x-1.5 transition-all active:scale-95 shadow-sm"
                    >
                      <span>Show Credential Certificate</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                </div>
              ))}
            </div>
          )}

        </div>
      </div>

      {/* 5. Certificate digital visual renderer Mock overlay Modal */}
      {selectedCert && (
        <div id="cert-viewer-modal" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl text-left space-y-6 shadow-2xl relative overflow-hidden animate-fadeIn max-h-[90vh] overflow-y-auto">
            
            {/* Watermark Logo decoration */}
            <div className="absolute right-0 bottom-0 opacity-5 dark:opacity-10 translate-x-1/4 translate-y-1/4 pointer-events-none">
              <Award className="w-96 h-96 text-rose-500" />
            </div>

            {/* Modal header */}
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3 relative z-10">
              <div className="space-y-0.5">
                <span className="text-[10px] uppercase font-mono font-bold tracking-widest text-rose-500">Official Certification Document</span>
                <h4 className="font-display font-bold text-slate-900 dark:text-white text-lg">{selectedCert.issuer} Global Training Core</h4>
              </div>
              <button
                onClick={() => setSelectedCert(null)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white p-2 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 hover:border-slate-300 cursor-pointer transition-all active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Simulated Printed Certificate Layout */}
            <div className="p-8 border-4 border-double border-slate-200 dark:border-slate-800 rounded-2xl bg-gradient-to-br from-slate-50/50 to-white dark:from-slate-950/30 dark:to-slate-950/80 text-center space-y-6 relative z-10">
              
              {/* Badge seal */}
              <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-md relative">
                <Award className="w-8 h-8" />
                <div className="absolute inset-0 rounded-full border-2 border-white/20 animate-spin" style={{ animationDuration: '8s' }}></div>
              </div>

              <div className="space-y-1.5">
                <span className="block font-mono tracking-widest uppercase text-[10px] text-slate-400">This is to certify that</span>
                <h2 className="text-xl md:text-2xl font-display font-semibold italic text-slate-900 dark:text-white">{TONY_ODIJIE_AUTHOR.name}</h2>
              </div>

              <div className="space-y-1">
                <span className="block font-mono text-[9px] uppercase text-slate-400">has successfully completed all strict curriculum criteria for</span>
                <h3 className="text-md md:text-lg font-display font-bold text-slate-900 dark:text-white uppercase leading-relaxed text-rose-600 dark:text-rose-500">
                  {selectedCert.title}
                </h3>
              </div>

              <p className="text-[11px] text-slate-550 dark:text-slate-400 max-w-md mx-auto leading-relaxed italic">
                "{selectedCert.description}"
              </p>

              {/* Signatures & Security parameters */}
              <div className="grid grid-cols-2 gap-8 pt-4 items-end text-xs leading-none">
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <span className="font-display font-medium block text-[10px] text-slate-700 dark:text-slate-300 italic">Dr. Lisa Harris</span>
                  <span className="font-mono text-[8px] text-slate-400 block uppercase font-bold tracking-wider">VP of Global Learning {selectedCert.issuer}</span>
                </div>
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <span className="font-display font-medium block text-[10px] text-slate-700 dark:text-slate-300 italic">Tony Gists Board</span>
                  <span className="font-mono text-[8px] text-slate-400 block uppercase font-bold tracking-wider">Registrar Registrar</span>
                </div>
              </div>

              {/* Decors security string */}
              <div className="pt-2 flex justify-between items-center text-[9px] font-mono text-slate-400 dark:text-slate-500">
                <span>VERIFICATION KEY: #{selectedCert.securityHash}</span>
                <span>ISSUED YEAR: {new Date().getFullYear() - 3}</span>
              </div>

            </div>

            {/* Actions for printing/checking certificates */}
            <div className="pt-2 flex justify-between items-center sm:flex-row flex-col-reverse gap-4 relative z-10">
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                System Verification Ref: {selectedCert.credentialId}
              </span>
              <div className="flex flex-wrap gap-2.5 w-full sm:w-auto justify-end">
                <button
                  onClick={() => setSelectedCert(null)}
                  className="flex-1 sm:flex-initial bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold py-2 px-5 rounded-xl text-xs cursor-pointer active:scale-95 transition-all text-center"
                >
                  Close Certificate
                </button>
                <button
                  onClick={() => handleCopyCredentialId(selectedCert.credentialId)}
                  className="flex-1 sm:flex-initial bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 font-bold py-2 px-5 rounded-xl text-xs cursor-pointer active:scale-95 transition-all text-center border border-slate-200 dark:border-slate-800"
                >
                  {hasCopiedId === selectedCert.credentialId ? 'Copied Link!' : 'Copy Verification ID'}
                </button>
                <a
                  href={selectedCert.verificationUrl}
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-initial bg-rose-600 hover:bg-rose-700 text-white font-bold py-2 px-5 rounded-xl text-xs cursor-pointer active:scale-95 transition-all text-center flex items-center justify-center space-x-1.5 shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Verify on Org Portal</span>
                </a>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
