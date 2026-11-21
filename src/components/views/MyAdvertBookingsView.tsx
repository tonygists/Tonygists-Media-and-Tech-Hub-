import React, { useState, useEffect } from 'react';
import { 
  Megaphone, Search, Eye, Edit3, XCircle, CreditCard, Download, 
  Calendar, DollarSign, CheckCircle2, Clock, AlertCircle, RefreshCw, ArrowLeft, PlusCircle
} from 'lucide-react';
import { AdvertisementBooking } from '../../types';
import { getLocalOrCloudAdvertBookings, saveAdvertisementBooking, deleteAdvertisementBooking, safeFormatDate } from '../../lib/db';

interface MyAdvertBookingsViewProps {
  setTab: (tab: string, itemId?: string) => void;
  user?: { email: string; name?: string } | null;
}

export const MyAdvertBookingsView: React.FC<MyAdvertBookingsViewProps> = ({ setTab, user }) => {
  const [bookings, setBookings] = useState<AdvertisementBooking[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBooking, setSelectedBooking] = useState<AdvertisementBooking | null>(null);
  const [editingBooking, setEditingBooking] = useState<AdvertisementBooking | null>(null);

  // Edit fields
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');

  const fetchMyBookings = async () => {
    setLoading(true);
    try {
      const all = await getLocalOrCloudAdvertBookings();
      // Filter if user logged in or show all local + samples for smooth testing
      const filtered = user?.email 
        ? all.filter(b => b.email?.toLowerCase() === user.email?.toLowerCase() || b.userId?.toLowerCase() === user.email?.toLowerCase())
        : all;
      setBookings(filtered.length > 0 ? filtered : all);
    } catch (e) {
      console.error('Error fetching bookings:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyBookings();
  }, [user]);

  const handleCancelBooking = async (booking: AdvertisementBooking) => {
    if (!window.confirm(`Are you sure you want to cancel booking ${booking.bookingId}?`)) return;
    const updated: AdvertisementBooking = {
      ...booking,
      approvalStatus: 'Cancelled',
      updatedAt: new Date().toISOString(),
      statusHistory: [
        ...booking.statusHistory,
        { status: 'Cancelled', timestamp: new Date().toISOString(), note: 'Cancelled by advertiser.' }
      ]
    };
    await saveAdvertisementBooking(updated);
    setBookings(prev => prev.map(b => b.id === booking.id ? updated : b));
  };

  const handlePayNow = async (booking: AdvertisementBooking) => {
    if (!window.confirm(`Proceed with payment simulation of ₦${booking.price.toLocaleString()} for ${booking.bookingId}?`)) return;
    const updated: AdvertisementBooking = {
      ...booking,
      paymentStatus: 'Paid',
      paymentReference: `PAYNOW_SIM_${Math.floor(100000 + Math.random() * 900000)}`,
      updatedAt: new Date().toISOString()
    };
    await saveAdvertisementBooking(updated);
    setBookings(prev => prev.map(b => b.id === booking.id ? updated : b));
    alert('Payment confirmed successfully!');
  };

  const handleStartEdit = (booking: AdvertisementBooking) => {
    setEditingBooking(booking);
    setEditTitle(booking.advertTitle);
    setEditDesc(booking.advertDescription);
    setEditStart(booking.startDate);
    setEditEnd(booking.endDate);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;

    const updated: AdvertisementBooking = {
      ...editingBooking,
      advertTitle: editTitle.trim(),
      advertDescription: editDesc.trim(),
      startDate: editStart,
      endDate: editEnd,
      updatedAt: new Date().toISOString()
    };

    await saveAdvertisementBooking(updated);
    setBookings(prev => prev.map(b => b.id === updated.id ? updated : b));
    setEditingBooking(null);
  };

  const handlePrintReceipt = (booking: AdvertisementBooking) => {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`
      <html>
      <head>
        <title>Advertisement Receipt - ${booking.bookingId}</title>
        <style>
          body { font-family: sans-serif; padding: 40px; color: #1e293b; max-width: 800px; margin: auto; }
          .header { border-bottom: 3px solid #2563eb; padding-bottom: 20px; margin-bottom: 30px; display: flex; justify-content: space-between; }
          h1 { margin: 0; font-size: 24px; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { padding: 12px; border: 1px solid #cbd5e1; text-align: left; }
          th { background: #f8fafc; width: 35%; }
        </style>
      </head>
      <body>
        <div class="header">
          <div><h1>TonyGists Media & Tech</h1><p>Advertisement Booking Receipt</p></div>
          <div><strong>ID: ${booking.bookingId}</strong></div>
        </div>
        <table>
          <tr><th>Advertiser Name</th><td>${booking.advertiserName}</td></tr>
          <tr><th>Advert Title</th><td><strong>${booking.advertTitle}</strong></td></tr>
          <tr><th>Package</th><td>${booking.package}</td></tr>
          <tr><th>Placement Channels</th><td>${Array.isArray(booking.placements) ? booking.placements.join(', ') : booking.placements}</td></tr>
          <tr><th>Amount Paid</th><td>₦${booking.price.toLocaleString()}</td></tr>
          <tr><th>Payment Status</th><td>${booking.paymentStatus}</td></tr>
          <tr><th>Approval Status</th><td>${booking.approvalStatus}</td></tr>
        </table>
        <script>window.print();</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  const filteredBookings = bookings.filter(b => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return b.bookingId.toLowerCase().includes(q) ||
           b.advertTitle.toLowerCase().includes(q) ||
           b.package.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-6">
        <div>
          <button
            onClick={() => setTab('advert-booking')}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Booking Form
          </button>
          <h1 className="text-3xl font-display font-black tracking-tight text-slate-900 dark:text-white">
            My Advert Bookings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Track real-time approval status, download receipts, and manage your active promotional campaigns.
          </p>
        </div>

        <button
          onClick={() => setTab('advert-booking')}
          className="px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl shadow-md transition-all flex items-center gap-2"
        >
          <PlusCircle className="w-4 h-4" /> Book New Advert
        </button>
      </div>

      {/* Search Filter */}
      <div className="flex items-center gap-3 max-w-md">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Booking ID, Title, Package..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button onClick={fetchMyBookings} className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Table Section */}
      <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 font-bold uppercase text-slate-500 tracking-wider">
              <tr>
                <th className="p-4">Booking ID</th>
                <th className="p-4">Advert Title</th>
                <th className="p-4">Package</th>
                <th className="p-4">Placement</th>
                <th className="p-4">Date Submitted</th>
                <th className="p-4">Payment Status</th>
                <th className="p-4">Approval Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">Loading your advert campaigns...</td>
                </tr>
              ) : filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-500">
                    No advertisement bookings found. Click "Book New Advert" above to create one!
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-700/30 transition-colors">
                    <td className="p-4 font-mono font-bold text-blue-600 dark:text-blue-400">{b.bookingId}</td>
                    <td className="p-4 font-bold text-slate-900 dark:text-white max-w-[180px] truncate">{b.advertTitle}</td>
                    <td className="p-4 text-slate-700 dark:text-slate-300">{b.package}</td>
                    <td className="p-4 text-slate-500 max-w-[150px] truncate">
                      {Array.isArray(b.placements) ? b.placements.join(', ') : b.placements}
                    </td>
                    <td className="p-4 text-slate-500">{safeFormatDate(b.createdAt)}</td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        b.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}>
                        {b.paymentStatus}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        b.approvalStatus === 'Running' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300' :
                        b.approvalStatus === 'Approved' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300' :
                        b.approvalStatus === 'Rejected' || b.approvalStatus === 'Cancelled' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300' :
                        'bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-300'
                      }`}>
                        {b.approvalStatus}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedBooking(b)}
                          title="View Details"
                          className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 hover:bg-blue-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {b.approvalStatus === 'Pending' && (
                          <button
                            onClick={() => handleStartEdit(b)}
                            title="Edit Pending Booking"
                            className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 hover:bg-amber-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {b.paymentStatus !== 'Paid' && (
                          <button
                            onClick={() => handlePayNow(b)}
                            title="Pay Now"
                            className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 hover:bg-emerald-100"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handlePrintReceipt(b)}
                          title="Download Receipt"
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {b.approvalStatus !== 'Cancelled' && b.approvalStatus !== 'Completed' && (
                          <button
                            onClick={() => handleCancelBooking(b)}
                            title="Cancel Booking"
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 hover:bg-rose-100"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW DETAILS MODAL */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Booking Details — {selectedBooking.bookingId}
              </h3>
              <button onClick={() => setSelectedBooking(null)} className="p-1 text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <p><strong>Advertiser:</strong> {selectedBooking.advertiserName} ({selectedBooking.email})</p>
              <p><strong>Title:</strong> {selectedBooking.advertTitle}</p>
              <p><strong>Description:</strong> {selectedBooking.advertDescription}</p>
              <p><strong>Category:</strong> {selectedBooking.advertCategory}</p>
              <p><strong>Campaign Window:</strong> {selectedBooking.startDate} to {selectedBooking.endDate}</p>
              <p><strong>Package & Amount:</strong> {selectedBooking.package} (₦{selectedBooking.price.toLocaleString()})</p>
              <p><strong>Placements:</strong> {Array.isArray(selectedBooking.placements) ? selectedBooking.placements.join(', ') : selectedBooking.placements}</p>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-700">
              <button
                onClick={() => setSelectedBooking(null)}
                className="px-5 py-2.5 bg-slate-900 text-white rounded-xl font-bold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL FOR PENDING BOOKING */}
      {editingBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-fade-in">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Edit Pending Booking — {editingBooking.bookingId}
            </h3>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Advert Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 resize-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={editEnd}
                    onChange={(e) => setEditEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingBooking(null)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
