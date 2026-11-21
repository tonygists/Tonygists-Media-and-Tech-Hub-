import React from 'react';
import { Award, Plus, Edit2, Trash2, ExternalLink, Calendar, ShieldCheck } from 'lucide-react';
import { Certification } from '../../../types';

interface CertificationsAdminSectionProps {
  certifications: Certification[];
  onOpenCreate: () => void;
  onOpenEdit: (cert: Certification) => void;
  onDelete: (id: string) => void;
}

export const CertificationsAdminSection: React.FC<CertificationsAdminSectionProps> = ({
  certifications,
  onOpenCreate,
  onOpenEdit,
  onDelete,
}) => {
  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <Award className="w-5 h-5 text-rose-500" />
            <span>Manage Certifications & Accreditations ({certifications.length})</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Manage industry certifications, security badges, licenses, and verified compliance credentials.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Certification</span>
        </button>
      </div>

      {certifications.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
          <p className="text-slate-400 text-xs">No certifications on record.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {certifications.map((cert) => (
            <div
              key={cert.id}
              className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center p-1.5">
                    {cert.badgeImage ? (
                      <img src={cert.badgeImage} alt={cert.title} className="w-full h-full object-contain" />
                    ) : (
                      <Award className="w-5 h-5 text-amber-500" />
                    )}
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => onOpenEdit(cert)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Edit Certification"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(cert.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Delete Certification"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-white font-bold text-sm font-display">{cert.title}</h4>
                  <p className="text-xs text-rose-400 font-medium">{cert.issuer}</p>
                </div>

                {cert.description && (
                  <p className="text-slate-400 text-xs line-clamp-2">{cert.description}</p>
                )}

                <div className="pt-2 border-t border-slate-900 space-y-1 text-[11px] text-slate-400">
                  {cert.issueDate && (
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3 h-3 text-slate-500" />
                      <span>Issued: {cert.issueDate}</span>
                    </div>
                  )}
                  {cert.credentialId && (
                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                      <ShieldCheck className="w-3 h-3 text-slate-500" />
                      <span>ID: {cert.credentialId}</span>
                    </div>
                  )}
                </div>
              </div>

              {cert.verificationUrl && (
                <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[11px]">
                  <a
                    href={cert.verificationUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>Verify Credential</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
