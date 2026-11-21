import React, { useState, useEffect } from 'react';
import { 
  Megaphone, Search, Filter, CheckCircle2, XCircle, Clock, DollarSign, 
  Eye, Mail, Download, Printer, FileText, Calendar, RefreshCw, AlertCircle, Play, ShieldAlert, Landmark
} from 'lucide-react';
import { AdvertisementBooking, AdvertApprovalStatus, AdvertPaymentStatus } from '../../types';
import { getLocalOrCloudAdvertBookings, saveAdvertisementBooking, deleteAdvertisementBooking, safeFormatDate } from '../../lib/db';
import { AdvertEmailPreviewModal } from './AdvertEmailPreviewModal';
import { AdminBankAccountsModal } from './AdminBankAccountsModal';

interface AdvertAdminViewProps {
  isDarkMode?: boolean;
}

export const AdvertAdminView: React.FC<AdvertAdminViewProps> = ({ isDarkMode }) => {
  const [bookings, setBookings] = useState<AdvertisementBooking[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [packageFilter, setPackageFilter] = useState<string>('All');
  const [paymentFilter, setPaymentFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Modals
  const [selectedBooking, setSelectedBooking] = useState<AdvertisementBooking | null>(null);
  const [showBankAccountsModal, setShowBankAccountsModal] = useState<boolean>(false);
  const [emailModalData, setEmailModalData] = useState<{
    booking: AdvertisementBooking;
    trigger: 'submitted' | 'payment_received' | 'approved' | 'rejected' | 'changes_requested' | 'scheduled' | 'completed';
  } | null>(null);

  const fetchAllBookings = async () => {
    setLoading(true);
    try {
      const all = await getLocalOrCloudAdvertBookings();
      setBookings(all);
    } catch (e) {
      console.error('Error loading admin bookings:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllBookings();
  }, []);

  // Update Status Helper
  const handleUpdateApprovalStatus = async (
    booking: AdvertisementBooking, 
    newStatus: AdvertApprovalStatus,
    emailTrigger?: 'approved' | 'rejected' | 'changes_requested' | 'scheduled' | 'completed'
  ) => {
    const note = prompt(`Enter status memo for ${newStatus}:`, `Advert booking marked as ${newStatus}.`) || `Status updated to ${newStatus}.`;
    const updated: AdvertisementBooking = {
      ...booking,
      approvalStatus: newStatus,
      updatedAt: new Date().toISOString(),
      statusHistory: [
        ...booking.statusHistory,
        { status: newStatus, timestamp: new Date().toISOString(), note }
      ]
    };

    await saveAdvertisementBooking(updated);
    setBookings(prev => prev.map(b => b.id === booking.id ? updated : b));
    if (selectedBooking?.id === booking.id) setSelectedBooking(updated);

    if (emailTrigger) {
      setEmailModalData({ booking: updated, trigger: emailTrigger });
    }
  };

  // Mark as Paid
  const handleMarkAsPaid = async (booking: AdvertisementBooking) => {
    if (!window.confirm(`Mark booking ${booking.bookingId} as Paid?`)) return;
    const updated: AdvertisementBooking = {
      ...booking,
      paymentStatus: 'Paid',
      updatedAt: new Date().toISOString()
    };
    await saveAdvertisementBooking(updated);
    setBookings(prev => prev.map(b => b.id === booking.id ? updated : b));
    if (selectedBooking?.id === booking.id) setSelectedBooking(updated);
    setEmailModalData({ booking: updated, trigger: 'payment_received' });
  };

  // Export PDF (Print formatted report)
  const handleExportPDF = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`
      <html>
      <head>
        <title>TonyGists Advertisement Management PDF Report</title>
        <style>
          body { font-family: sans-serif; padding: 30px; font-size: 12px; color: #1e293b; }
          h1 { margin: 0 0 4px; font-size: 20px; color: #0f172a; }
          p { margin: 0 0 20px; color: #64748b; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
          th { background: #f1f5f9; font-weight: bold; }
        </style>
      </head>
      <body>
        <h1>TonyGists Media & Tech — Advertisement Management Report</h1>
        <p>Generated on ${new Date().toLocaleString()}</p>
        <table>
          <thead>
            <tr>
              <th>Booking ID</th>
              <th>Advertiser Name</th>
              <th>Title</th>
              <th>Package</th>
              <th>Price (₦)</th>
              <th>Payment</th>
              <th>Approval Status</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            ${filteredBookings.map(b => `
              <tr>
                <td><strong>${b.bookingId}</strong></td>
                <td>${b.advertiserName} (${b.email})</td>
                <td>${b.advertTitle}</td>
                <td>${b.package}</td>
                <td>₦${b.price.toLocaleString()}</td>
                <td>${b.paymentStatus}</td>
                <td>${b.approvalStatus}</td>
                <td>${b.startDate} to ${b.endDate}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <script>window.print();</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  // Export Excel (CSV)
  const handleExportExcel = () => {
    const headers = ['Booking ID', 'Advertiser Name', 'Email', 'Phone', 'Business Name', 'Advert Title', 'Category', 'Package', 'Price', 'Payment Status', 'Approval Status', 'Start Date', 'End Date'];
    const rows = filteredBookings.map(b => [
      b.bookingId,
      `"${b.advertiserName.replace(/"/g, '""')}"`,
      b.email,
      b.phone,
      `"${(b.businessName || '').replace(/"/g, '""')}"`,
      `"${b.advertTitle.replace(/"/g, '""')}"`,
      b.advertCategory,
      b.package,
      b.price,
      b.paymentStatus,
      b.approvalStatus,
      b.startDate,
      b.endDate
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TonyGists_Advert_Bookings_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Dashboard Stats Calculations
  const totalBookings = bookings.length;
  const pendingCount = bookings.filter(b => b.approvalStatus === 'Pending' || b.approvalStatus === 'Under Review').length;
  const paidCount = bookings.filter(b => b.paymentStatus === 'Paid').length;
  const runningCount = bookings.filter(b => b.approvalStatus === 'Running').length;
  const completedCount = bookings.filter(b => b.approvalStatus === 'Completed').length;
  const totalRevenue = bookings
    .filter(b => b.paymentStatus === 'Paid')
    .reduce((acc, curr) => acc + (Number(curr.price) || 0), 0);

  // Filter Logic
  const filteredBookings = bookings.filter(b => {
    // Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = b.bookingId.toLowerCase().includes(q);
      const matchName = b.advertiserName.toLowerCase().includes(q);
      const matchEmail = b.email.toLowerCase().includes(q);
      const matchTitle = b.advertTitle.toLowerCase().includes(q);
      if (!matchId && !matchName && !matchEmail && !matchTitle) return false;
    }
    // Status filter
    if (statusFilter !== 'All' && b.approvalStatus !== statusFilter) return false;
    // Package filter
    if (packageFilter !== 'All' && b.package !== packageFilter) return false;
    // Payment filter
    if (paymentFilter !== 'All' && b.paymentStatus !== paymentFilter) return false;
    // Date filter
    if (dateFilter && (!b.createdAt.startsWith(dateFilter) && !b.startDate.startsWith(dateFilter))) return false;

    return true;
  });

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Email Preview Modal */}
      {emailModalData && (
        <AdvertEmailPreviewModal
          booking={emailModalData.booking}
          triggerEvent={emailModalData.trigger}
          onClose={() => setEmailModalData(null)}
        />
      )}

      {/* Admin Bank Accounts Modal */}
      {showBankAccountsModal && (
        <AdminBankAccountsModal onClose={() => setShowBankAccountsModal(false)} />
      )}

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 mb-1">
            <Megaphone className="w-3 h-3" /> Admin Advertising Control Desk
          </div>
          <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-slate-900 dark:text-white">
            Advertisement Management
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowBankAccountsModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs"
          >
            <Landmark className="w-3.5 h-3.5" /> Manage Bank Accounts
          </button>
          <button
            onClick={handleExportPDF}
            className="px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-800 dark:text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all"
          >
            <Download className="w-3.5 h-3.5 text-rose-500" /> Export PDF
          </button>
          <button
            onClick={handleExportExcel}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs"
          >
            <FileText className="w-3.5 h-3.5" /> Export Excel
          </button>
          <button
            onClick={fetchAllBookings}
            className="p-2 bg-slate-200 dark:bg-slate-700 rounded-xl hover:bg-slate-300 transition-all"
            title="Refresh Registry"
          >
            <RefreshCw className={`w-4 h-4 text-slate-700 dark:text-slate-300 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* DASHBOARD CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-slate-400">Total Bookings</span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{totalBookings}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-300">Pending Approval</span>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pendingCount}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Paid Bookings</span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{paidCount}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-blue-700 dark:text-blue-300">Running Adverts</span>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">{runningCount}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-purple-700 dark:text-purple-300">Completed Adverts</span>
          <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1">{completedCount}</p>
        </div>

        <div className="bg-gradient-to-br from-slate-900 to-indigo-950 p-4 rounded-2xl text-white shadow-md col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold uppercase text-indigo-300 tracking-wider">Revenue Generated</span>
          <p className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 truncate">₦{totalRevenue.toLocaleString()}</p>
        </div>
      </div>

      {/* SEARCH AND FILTERS TOOLBAR */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Search Input */}
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, booking ID, advert title..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-bold"
            >
              <option value="All">All Approval Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Under Review">Under Review</option>
              <option value="Changes Requested">Changes Requested</option>
              <option value="Approved">Approved</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Running">Running</option>
              <option value="Completed">Completed</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          {/* Payment Status Filter */}
          <div>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-bold"
            >
              <option value="All">All Payment Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Awaiting Confirmation">Awaiting Confirmation</option>
              <option value="Failed">Failed</option>
              <option value="Refunded">Refunded</option>
            </select>
          </div>
        </div>
      </div>

      {/* BOOKINGS DATA TABLE */}
      <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 font-bold uppercase text-slate-500 tracking-wider">
              <tr>
                <th className="p-4">Booking ID & Date</th>
                <th className="p-4">Advertiser Information</th>
                <th className="p-4">Advert Title & Package</th>
                <th className="p-4">Schedule</th>
                <th className="p-4">Price / Payment</th>
                <th className="p-4">Approval Status</th>
                <th className="p-4 text-right">Admin Control Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500">Loading advertisement bookings...</td>
                </tr>
              ) : filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-500">
                    No advertisement bookings match your active filter criteria.
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/30 transition-colors">
                    <td className="p-4">
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400 block">{b.bookingId}</span>
                      <span className="text-[10px] text-slate-400">{safeFormatDate(b.createdAt)}</span>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-slate-900 dark:text-white">{b.advertiserName}</p>
                      <p className="text-[11px] text-slate-500">{b.email} | {b.phone}</p>
                    </td>
                    <td className="p-4 max-w-[200px]">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{b.advertTitle}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        {b.package}
                      </span>
                    </td>
                    <td className="p-4 text-[11px] text-slate-600 dark:text-slate-400">
                      <div>Start: <strong>{b.startDate}</strong></div>
                      <div>End: <strong>{b.endDate}</strong></div>
                    </td>
                    <td className="p-4">
                      <div className="font-black text-emerald-600 dark:text-emerald-400">₦{b.price.toLocaleString()}</div>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        b.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {b.paymentStatus}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        b.approvalStatus === 'Running' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300' :
                        b.approvalStatus === 'Approved' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300' :
                        b.approvalStatus === 'Scheduled' ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300' :
                        b.approvalStatus === 'Rejected' || b.approvalStatus === 'Cancelled' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300' :
                        'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                      }`}>
                        {b.approvalStatus}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedBooking(b)}
                          title="View Details & Media"
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 font-bold text-[11px] flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-500" /> Inspect
                        </button>

                        {/* Quick Status Modifiers */}
                        {b.approvalStatus !== 'Approved' && b.approvalStatus !== 'Running' && (
                          <button
                            onClick={() => handleUpdateApprovalStatus(b, 'Approved', 'approved')}
                            title="Approve Advert"
                            className="p-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 hover:bg-emerald-100 font-bold"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {b.approvalStatus === 'Approved' && (
                          <button
                            onClick={() => handleUpdateApprovalStatus(b, 'Scheduled', 'scheduled')}
                            title="Schedule Advert"
                            className="px-2 py-1 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 hover:bg-purple-100 font-bold text-[10px]"
                          >
                            Schedule
                          </button>
                        )}
                        {(b.approvalStatus === 'Approved' || b.approvalStatus === 'Scheduled') && (
                          <button
                            onClick={() => handleUpdateApprovalStatus(b, 'Running')}
                            title="Mark as Running"
                            className="px-2 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 hover:bg-blue-100 font-bold text-[10px]"
                          >
                            Set Running
                          </button>
                        )}
                        {b.approvalStatus === 'Running' && (
                          <button
                            onClick={() => handleUpdateApprovalStatus(b, 'Completed', 'completed')}
                            title="Mark Completed"
                            className="px-2 py-1 rounded-xl bg-slate-800 text-white font-bold text-[10px]"
                          >
                            Complete
                          </button>
                        )}

                        {b.paymentStatus !== 'Paid' && (
                          <button
                            onClick={() => handleMarkAsPaid(b)}
                            title="Mark as Paid"
                            className="px-2 py-1 rounded-xl bg-emerald-600 text-white font-bold text-[10px]"
                          >
                            Mark Paid
                          </button>
                        )}

                        <button
                          onClick={() => setEmailModalData({ booking: b, trigger: 'submitted' })}
                          title="Send Email Notification"
                          className="p-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 hover:bg-indigo-100"
                        >
                          <Mail className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADMIN INSPECT BOOKING DETAILS MODAL */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto animate-fade-in border border-slate-200 dark:border-slate-700">
            
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-4">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                  {selectedBooking.bookingId}
                </span>
                <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white mt-1">
                  {selectedBooking.advertTitle}
                </h3>
              </div>
              <button onClick={() => setSelectedBooking(null)} className="p-1.5 text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 space-y-2">
                <h4 className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">Advertiser Contact</h4>
                <p><strong>Name:</strong> {selectedBooking.advertiserName}</p>
                <p><strong>Email:</strong> {selectedBooking.email}</p>
                <p><strong>Phone:</strong> {selectedBooking.phone}</p>
                <p><strong>WhatsApp:</strong> {selectedBooking.whatsapp || 'N/A'}</p>
                <p><strong>Business:</strong> {selectedBooking.businessName || 'N/A'}</p>
                <p><strong>Link:</strong> {selectedBooking.website || 'N/A'}</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 space-y-2">
                <h4 className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">Campaign Parameters</h4>
                <p><strong>Category:</strong> {selectedBooking.advertCategory}</p>
                <p><strong>Package:</strong> {selectedBooking.package}</p>
                <p><strong>Price:</strong> ₦{selectedBooking.price.toLocaleString()}</p>
                <p><strong>Payment Method:</strong> {selectedBooking.paymentMethod}</p>
                <p><strong>Payment Ref:</strong> {selectedBooking.paymentReference}</p>
                <p><strong>Window:</strong> {selectedBooking.startDate} — {selectedBooking.endDate}</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 space-y-2 text-xs">
              <h4 className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">Description & Special Instructions</h4>
              <p className="text-slate-800 dark:text-slate-200 font-medium">{selectedBooking.advertDescription}</p>
              {selectedBooking.specialInstructions && (
                <p className="text-slate-500 mt-2"><strong>Notes:</strong> {selectedBooking.specialInstructions}</p>
              )}
            </div>

            {/* Uploaded Media Assets */}
            {selectedBooking.uploadedMedia && selectedBooking.uploadedMedia.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-bold text-xs text-slate-700 dark:text-slate-300">Uploaded Media Assets</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedBooking.uploadedMedia.map((file, i) => (
                    <div key={i} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs font-bold">
                      <span className="truncate">{file.name}</span>
                      <span className="text-[10px] text-blue-600 shrink-0">Attached</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Admin Status Actions Bar */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3">
              <h4 className="font-bold text-xs text-slate-700 dark:text-slate-300 uppercase tracking-wider">Admin Actions & State Changes</h4>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleUpdateApprovalStatus(selectedBooking, 'Approved', 'approved')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs"
                >
                  Approve Advert
                </button>
                <button
                  onClick={() => handleUpdateApprovalStatus(selectedBooking, 'Changes Requested', 'changes_requested')}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs"
                >
                  Request Changes
                </button>
                <button
                  onClick={() => handleUpdateApprovalStatus(selectedBooking, 'Rejected', 'rejected')}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs"
                >
                  Reject Advert
                </button>
                <button
                  onClick={() => handleUpdateApprovalStatus(selectedBooking, 'Scheduled', 'scheduled')}
                  className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs"
                >
                  Schedule Advert
                </button>
                <button
                  onClick={() => handleUpdateApprovalStatus(selectedBooking, 'Running')}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs"
                >
                  Mark as Running
                </button>
                <button
                  onClick={() => handleUpdateApprovalStatus(selectedBooking, 'Completed', 'completed')}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs"
                >
                  Mark Completed
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};
