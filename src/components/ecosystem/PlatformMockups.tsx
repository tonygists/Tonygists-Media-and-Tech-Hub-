import React from 'react';
import {
  Video,
  Mic,
  MonitorUp,
  MessageSquare,
  Users,
  StickyNote,
  CheckSquare,
  FolderOpen,
  Search,
  Building2,
  CalendarCheck,
  Clock,
  FileCheck2,
  ShieldCheck,
  Smartphone,
  Download,
  QrCode,
} from 'lucide-react';

export const TalkioMockup: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-3xl bg-[#10152B] border border-[#315BFF]/25 p-4 sm:p-5 text-white shadow-2xl"
  >
    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pb-3 mb-3 border-b border-white/10">
      <div className="flex items-center gap-2">
        <Video className="w-3.5 h-3.5 text-[#315BFF]" />
        <span className="text-slate-100 font-semibold">Engineering Sync Room</span>
      </div>
      <span className="text-[#11B7A4]">talkio.tonygists.name.ng</span>
    </div>

    <div className="grid grid-cols-12 gap-2.5 mb-3">
      <div className="col-span-8 rounded-2xl bg-gradient-to-br from-[#315BFF]/30 via-[#6C35D9]/20 to-slate-900 border border-[#315BFF]/30 p-4 h-36 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="w-9 h-9 rounded-full bg-[#315BFF] text-white text-xs font-bold flex items-center justify-center">
            TO
          </div>
          <span className="text-[10px] font-mono text-slate-300">Host Presenting</span>
        </div>
        <div>
          <p className="text-xs font-display font-bold text-white">Tony Odijie</p>
          <p className="text-[11px] text-slate-300">Product Architecture Walkthrough</p>
        </div>
      </div>

      <div className="col-span-4 space-y-2.5">
        <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2.5 h-[66px] flex flex-col justify-between">
          <div className="w-5 h-5 rounded-full bg-[#6C35D9] text-[9px] font-bold flex items-center justify-center">
            AO
          </div>
          <span className="text-[10px] text-slate-300 truncate">Design Lead</span>
        </div>
        <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2.5 h-[66px] flex flex-col justify-between">
          <div className="w-5 h-5 rounded-full bg-[#11B7A4] text-[9px] font-bold flex items-center justify-center">
            CE
          </div>
          <span className="text-[10px] text-slate-300 truncate">Engineering</span>
        </div>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
      <div className="flex items-center gap-2">
        <span className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 text-[10px] flex items-center gap-1 text-slate-200">
          <Mic className="w-3 h-3 text-[#10B981]" /> Audio On
        </span>
        <span className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 text-[10px] flex items-center gap-1 text-slate-200">
          <MonitorUp className="w-3 h-3 text-[#315BFF]" /> Share
        </span>
        <span className="px-2.5 py-1.5 rounded-lg bg-slate-800/90 text-[10px] flex items-center gap-1 text-slate-200">
          <MessageSquare className="w-3 h-3 text-slate-300" /> Chat
        </span>
      </div>
      <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
        <Users className="w-3 h-3" /> 12 Active
      </span>
    </div>
  </div>
);

export const KeepMockup: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xl text-left"
  >
    <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <StickyNote className="w-4 h-4 text-[#315BFF]" />
        <span className="font-display font-bold text-xs text-[#10152B] dark:text-white">
          TonyGists Keep Workspace
        </span>
      </div>
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 text-[10px] text-slate-500 dark:text-slate-400">
        <Search className="w-3 h-3" />
        <span>Filter notes</span>
      </div>
    </div>

    <div className="grid grid-cols-12 gap-3">
      <div className="col-span-4 space-y-1.5 border-r border-slate-100 dark:border-slate-800 pr-2">
        <div className="px-2 py-1.5 rounded-lg bg-[#EFF6FF] dark:bg-[#315BFF]/15 text-[10px] font-semibold text-[#315BFF] dark:text-[#7FA0FF] flex items-center gap-1.5">
          <FolderOpen className="w-3 h-3" /> All Notes
        </div>
        <div className="px-2 py-1.5 rounded-lg text-[10px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
          <CheckSquare className="w-3 h-3 text-[#11B7A4]" /> Checklists
        </div>
        <div className="px-2 py-1.5 rounded-lg text-[10px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
          <FolderOpen className="w-3 h-3 text-[#F59A23]" /> Study Folders
        </div>
      </div>

      <div className="col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-[#FFFBEB] dark:bg-[#F59A23]/12 border border-[#F59A23]/25 p-3 space-y-1">
          <p className="text-[11px] font-bold text-slate-900 dark:text-[#FCD34D]">Sprint Roadmap</p>
          <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed">
            Finalize API docs, deploy release candidate, update team notes.
          </p>
        </div>
        <div className="rounded-xl bg-[#F5F3FF] dark:bg-[#6C35D9]/15 border border-[#6C35D9]/25 p-3 space-y-1.5">
          <p className="text-[11px] font-bold text-slate-900 dark:text-[#C4B5FD]">Weekly Checklist</p>
          <div className="space-y-1 text-[10px] text-slate-700 dark:text-slate-300">
            <p className="flex items-center gap-1">
              <CheckSquare className="w-3 h-3 text-[#10B981]" /> Lecture outlines
            </p>
            <p className="flex items-center gap-1">
              <CheckSquare className="w-3 h-3 text-[#315BFF]" /> Sync research links
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export const AdminPortalMockup: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xl text-left space-y-3.5"
  >
    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <Building2 className="w-4 h-4 text-[#F59A23]" />
        <span className="font-display font-bold text-xs text-[#10152B] dark:text-white">
          TonyGists Admin Portal
        </span>
      </div>
      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
        hrm.tonygists.name.ng
      </span>
    </div>

    <div className="grid grid-cols-3 gap-2">
      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-2.5">
        <p className="text-[10px] text-slate-500 dark:text-slate-400">Directory</p>
        <p className="text-xs font-display font-bold text-[#10152B] dark:text-white mt-0.5">Staff Records</p>
      </div>
      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-2.5">
        <p className="text-[10px] text-slate-500 dark:text-slate-400">Attendance</p>
        <p className="text-xs font-display font-bold text-[#10B981] mt-0.5">Daily Logs</p>
      </div>
      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-2.5">
        <p className="text-[10px] text-slate-500 dark:text-slate-400">Leave</p>
        <p className="text-xs font-display font-bold text-[#F59A23] mt-0.5">Approvals</p>
      </div>
    </div>

    <div className="space-y-2">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Users className="w-3.5 h-3.5 text-[#315BFF]" />
          Department Structure &amp; Roles
        </span>
        <span className="text-[10px] font-mono text-slate-500">Organized</span>
      </div>
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <CalendarCheck className="w-3.5 h-3.5 text-[#11B7A4]" />
          Leave &amp; Shift Scheduling
        </span>
        <span className="text-[10px] font-mono text-[#10B981]">Active Queue</span>
      </div>
    </div>
  </div>
);

export const SmartTestHubMockup: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xl text-left space-y-3.5"
  >
    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
      <span className="font-display font-bold text-xs text-[#10152B] dark:text-white">
        CBT Exam Session
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#11B7A4]">
        <Clock className="w-3.5 h-3.5" /> 42:15 Remaining
      </span>
    </div>

    <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
      <p className="text-[10px] font-mono uppercase tracking-wider text-[#315BFF]">Question 14 of 40</p>
      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
        Which data structure follows First-In, First-Out (FIFO) ordering?
      </p>
      <div className="grid grid-cols-2 gap-2 pt-1">
        <span className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
          A. Stack
        </span>
        <span className="px-2.5 py-1.5 rounded-lg border border-[#11B7A4] bg-[#11B7A4]/10 text-[11px] font-semibold text-[#0E9384] dark:text-[#11B7A4]">
          B. Queue
        </span>
      </div>
    </div>
  </div>
);

export const CopyrightCertificateMockup: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-3xl bg-white dark:bg-[#10152B] border-2 border-[#6C35D9]/30 p-5 shadow-xl text-left space-y-3"
  >
    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#6C35D9]" />
        <span className="font-display font-extrabold text-xs text-[#10152B] dark:text-white">
          TonyGists Copyright Registry
        </span>
      </div>
      <QrCode className="w-4 h-4 text-slate-400" />
    </div>
    <p className="font-display font-bold text-sm text-[#10152B] dark:text-white">
      Certificate of Copyright Registration and Record of Claim — Issued by Tonygists.
    </p>
    <p className="text-[11px] text-slate-600 dark:text-slate-400">
      An independent copyright documentation and verification service for software, articles, music, and digital works.
    </p>
    <div className="flex items-center justify-between pt-2 text-[10px] font-mono text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
      <span className="flex items-center gap-1">
        <FileCheck2 className="w-3.5 h-3.5 text-[#10B981]" /> Timestamped Record
      </span>
      <span>Verification Lookup</span>
    </div>
  </div>
);

export const AppStorePhoneMockup: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-3xl bg-[#10152B] border border-[#6C35D9]/30 p-4 text-white shadow-2xl max-w-sm mx-auto"
  >
    <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#315BFF] to-[#6C35D9] flex items-center justify-center text-[10px] font-extrabold">
            TG
          </div>
          <div>
            <p className="font-display font-bold text-xs text-white">TonyGists App Store</p>
            <p className="text-[10px] font-mono text-slate-400">appstore.tonygists.name.ng</p>
          </div>
        </div>
        <Smartphone className="w-4 h-4 text-[#B494FF]" />
      </div>

      <div className="space-y-2">
        {[
          { name: 'TonyGists Keep Mobile', tag: 'Productivity' },
          { name: 'Smart Test Hub Prep', tag: 'Education' },
          { name: 'TonyGists Utility Suite', tag: 'Tools' },
        ].map((app) => (
          <div
            key={app.name}
            className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/90 border border-white/10"
          >
            <div>
              <p className="text-xs font-semibold text-white">{app.name}</p>
              <p className="text-[10px] text-slate-400">{app.tag}</p>
            </div>
            <Download className="w-3.5 h-3.5 text-[#11B7A4]" />
          </div>
        ))}
      </div>
    </div>
  </div>
);
