import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Users, 
  FileText, 
  MessageSquare, 
  Activity, 
  Mail, 
  Download, 
  Search, 
  Filter, 
  Lock, 
  UserCheck, 
  UserX, 
  AlertTriangle,
  RefreshCw,
  BarChart2,
  List
} from 'lucide-react';
import { 
  AdminSystemStats, 
  AuditLogEntry, 
  EmailNotificationLog, 
  UserProfile 
} from '../../types';
import { 
  getAdminSystemStats, 
  getAuditLogs, 
  getEmailLogs, 
  exportAuditLogsCsv, 
  exportUserListCsv 
} from '../../lib/formsDb';
import { safeFormatDate, safeFormatDateTime } from '../../lib/db';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  CartesianGrid, 
  LineChart, 
  Line 
} from 'recharts';

interface SuperAdminDashboardViewProps {
  currentUserEmail?: string;
  onNavigateHome: () => void;
}

export const SuperAdminDashboardView: React.FC<SuperAdminDashboardViewProps> = ({
  currentUserEmail,
  onNavigateHome
}) => {
  const [stats, setStats] = useState<AdminSystemStats | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationLog[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'audit' | 'emails'>('overview');
  
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  // Mock initial users
  const [usersList, setUsersList] = useState<UserProfile[]>([
    {
      uid: 'usr_sa_1',
      email: 'tonygists@gmail.com',
      displayName: 'Tonygists Super Admin',
      role: 'super_admin',
      createdAt: '2025-01-01T00:00:00Z',
      lastLoginAt: new Date().toISOString(),
      emailVerified: true
    },
    {
      uid: 'usr_sa_2',
      email: 'tonygiststv@gmail.com',
      displayName: 'Tonygists TV Admin',
      role: 'super_admin',
      createdAt: '2025-01-01T00:00:00Z',
      lastLoginAt: new Date().toISOString(),
      emailVerified: true
    },
    {
      uid: 'usr_3',
      email: 'john.admissions@school.edu',
      displayName: 'John School Admin',
      role: 'user',
      createdAt: '2025-02-10T12:00:00Z',
      lastLoginAt: '2025-02-18T09:30:00Z',
      emailVerified: true
    },
    {
      uid: 'usr_4',
      email: 'sarah.hospital@clinic.org',
      displayName: 'Sarah Health Manager',
      role: 'user',
      createdAt: '2025-02-12T14:20:00Z',
      lastLoginAt: '2025-02-19T11:15:00Z',
      emailVerified: true
    }
  ]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    const s = await getAdminSystemStats();
    const a = await getAuditLogs();
    const e = await getEmailLogs();
    setStats(s);
    setAuditLogs(a);
    setEmailLogs(e);
    setLoading(false);
  };

  const handleToggleUserRole = (uid: string) => {
    setUsersList(prev => prev.map(u => {
      if (u.uid === uid) {
        const nextRole = u.role === 'super_admin' ? 'user' : 'super_admin';
        return { ...u, role: nextRole };
      }
      return u;
    }));
  };

  const activityData = [
    { day: 'Mon', forms: 12, responses: 140 },
    { day: 'Tue', forms: 19, responses: 230 },
    { day: 'Wed', forms: 15, responses: 310 },
    { day: 'Thu', forms: 25, responses: 450 },
    { day: 'Fri', forms: 32, responses: 590 },
    { day: 'Sat', forms: 18, responses: 280 },
    { day: 'Sun', forms: 22, responses: 340 }
  ];

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-4 sm:p-8 font-sans">
      
      {/* Top Header */}
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-300 text-[11px] font-extrabold uppercase tracking-wider border border-purple-500/30 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-purple-400" /> Super Admin Control Panel
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Tonygists Forms System Management
          </h1>
          <p className="text-slate-400 text-xs mt-0.5">
            Logged in as <span className="text-purple-300 font-mono font-bold">{currentUserEmail}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Refresh Data
          </button>
          <button
            onClick={onNavigateHome}
            className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-lg shadow-purple-900/30 transition-all"
          >
            Exit to App
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-6 space-y-6">

        {/* System KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700 shadow-md">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>Total Platform Forms</span>
              <FileText className="w-4 h-4 text-purple-400" />
            </div>
            <div className="text-3xl font-black text-white">{stats?.totalForms || 0}</div>
            <span className="text-[11px] text-emerald-400 font-semibold mt-1 block">
              +14% this month
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700 shadow-md">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>Total Responses</span>
              <MessageSquare className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-3xl font-black text-white">{stats?.totalResponses || 0}</div>
            <span className="text-[11px] text-emerald-400 font-semibold mt-1 block">
              +28% response rate
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700 shadow-md">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>Registered Users</span>
              <Users className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-3xl font-black text-white">{stats?.totalUsers || usersList.length}</div>
            <span className="text-[11px] text-slate-400 font-semibold mt-1 block">
              {usersList.filter(u => u.role === 'super_admin').length} Super Admins
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700 shadow-md">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>System Health</span>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-emerald-400 uppercase tracking-wide">
              {stats?.systemStatus || '100% Operational'}
            </div>
            <span className="text-[11px] text-slate-400 font-semibold mt-1 block">
              {stats?.failedEmailCount || 0} failed emails
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3 overflow-x-auto">
          {[
            { id: 'overview', label: 'Analytics Overview', icon: BarChart2 },
            { id: 'users', label: 'User Directory & Roles', icon: Users },
            { id: 'audit', label: 'System Audit Logs', icon: List },
            { id: 'emails', label: 'Email Dispatches', icon: Mail }
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-900/40'
                    : 'bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Analytics Overview */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl bg-slate-800/80 border border-slate-700 space-y-4">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-purple-400" /> Platform Form Submissions Activity
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }} />
                    <Bar dataKey="responses" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-3xl bg-slate-800/80 border border-slate-700 space-y-4">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Activity className="w-5 h-5 text-indigo-400" /> Live Creation Growth
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }} />
                    <Line type="monotone" dataKey="forms" stroke="#6366f1" strokeWidth={3} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: User Directory */}
        {activeTab === 'users' && (
          <div className="p-6 rounded-3xl bg-slate-800/80 border border-slate-700 space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-white text-base">User Accounts Management</h3>
                <p className="text-xs text-slate-400">View registered platform users and toggle privileges.</p>
              </div>
              <button
                onClick={() => exportUserListCsv(usersList)}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Export Users CSV
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-700">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900 text-slate-400 uppercase font-bold text-[10px]">
                  <tr>
                    <th className="p-3.5">User</th>
                    <th className="p-3.5">Email</th>
                    <th className="p-3.5">Role</th>
                    <th className="p-3.5">Created At</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60">
                  {usersList.map((usr) => (
                    <tr key={usr.uid} className="hover:bg-slate-750/50">
                      <td className="p-3.5 font-bold text-white">{usr.displayName}</td>
                      <td className="p-3.5 font-mono text-purple-300">{usr.email}</td>
                      <td className="p-3.5">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          usr.role === 'super_admin'
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                            : 'bg-slate-700 text-slate-300'
                        }`}>
                          {usr.role}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-400">
                        {safeFormatDate(usr.createdAt)}
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => handleToggleUserRole(usr.uid)}
                          className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-semibold"
                        >
                          Toggle Role
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: System Audit Logs */}
        {activeTab === 'audit' && (
          <div className="p-6 rounded-3xl bg-slate-800/80 border border-slate-700 space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-white text-base">Security & Audit Trails</h3>
                <p className="text-xs text-slate-400">Immutable event log of system actions and security events.</p>
              </div>
              <button
                onClick={() => exportAuditLogsCsv(auditLogs)}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Export Audit CSV
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-700">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900 text-slate-400 uppercase font-bold text-[10px]">
                  <tr>
                    <th className="p-3.5">Timestamp</th>
                    <th className="p-3.5">Action</th>
                    <th className="p-3.5">User / Admin</th>
                    <th className="p-3.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-750/50">
                      <td className="p-3.5 font-mono text-slate-400">
                        {safeFormatDateTime(log.timestamp)}
                      </td>
                      <td className="p-3.5 font-bold text-purple-300">
                        {log.action}
                      </td>
                      <td className="p-3.5 text-slate-300">{log.userEmail}</td>
                      <td className="p-3.5 text-slate-400">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: Email Logs */}
        {activeTab === 'emails' && (
          <div className="p-6 rounded-3xl bg-slate-800/80 border border-slate-700 space-y-4">
            <h3 className="font-bold text-white text-base">Dispatched Email Logs</h3>
            <div className="overflow-x-auto rounded-2xl border border-slate-700">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900 text-slate-400 uppercase font-bold text-[10px]">
                  <tr>
                    <th className="p-3.5">Timestamp</th>
                    <th className="p-3.5">Recipient</th>
                    <th className="p-3.5">Subject</th>
                    <th className="p-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60">
                  {emailLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-750/50">
                      <td className="p-3.5 font-mono text-slate-400">
                        {safeFormatDateTime(log.sentAt)}
                      </td>
                      <td className="p-3.5 font-bold text-white">{log.recipientEmail}</td>
                      <td className="p-3.5 text-slate-300">{log.subject}</td>
                      <td className="p-3.5">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          log.status === 'sent' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                        }`}>
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
