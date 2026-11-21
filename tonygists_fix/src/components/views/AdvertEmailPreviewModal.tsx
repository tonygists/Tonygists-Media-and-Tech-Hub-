import React, { useState } from 'react';
import { Mail, Check, Send, X, Copy, CheckCircle2 } from 'lucide-react';
import { AdvertisementBooking } from '../../types';

interface AdvertEmailPreviewModalProps {
  booking: AdvertisementBooking;
  triggerEvent: 'submitted' | 'payment_received' | 'approved' | 'rejected' | 'changes_requested' | 'scheduled' | 'completed';
  onClose: () => void;
}

export const AdvertEmailPreviewModal: React.FC<AdvertEmailPreviewModalProps> = ({ booking, triggerEvent, onClose }) => {
  const [sent, setSent] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const getEmailSubject = (): string => {
    switch (triggerEvent) {
      case 'submitted': return `[Received] Advertisement Booking Received (${booking.bookingId})`;
      case 'payment_received': return `[Payment Confirmed] Receipt for Advert Booking ${booking.bookingId}`;
      case 'approved': return `[Approved] Congratulations! Your Advert Booking ${booking.bookingId} is Approved`;
      case 'rejected': return `[Update] Regarding Advertisement Booking ${booking.bookingId}`;
      case 'changes_requested': return `[Action Required] Revision Requested for Advert Booking ${booking.bookingId}`;
      case 'scheduled': return `[Scheduled] Your Advertisement Campaign ${booking.bookingId} is Scheduled`;
      case 'completed': return `[Completed] Campaign Report for Advert Booking ${booking.bookingId}`;
      default: return `Notice Regarding Advertisement Booking ${booking.bookingId}`;
    }
  };

  const getEmailHeadline = (): string => {
    switch (triggerEvent) {
      case 'submitted': return 'We Have Received Your Advertisement Booking!';
      case 'payment_received': return 'Payment Confirmed Successfully!';
      case 'approved': return 'Your Advertisement is Approved!';
      case 'rejected': return 'Advertisement Booking Update';
      case 'changes_requested': return 'Editorial Revision Required';
      case 'scheduled': return 'Your Campaign is Scheduled to Run!';
      case 'completed': return 'Your Advertisement Campaign is Completed!';
      default: return 'Advertisement Notification';
    }
  };

  const getEmailBodyHtml = (): string => {
    const brandBlue = '#2563eb';
    return `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: 'Helvetica Neue', Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
  .email-container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.05); border: 1px solid #e2e8f0; }
  .header { background-color: ${brandBlue}; color: #ffffff; padding: 32px 24px; text-align: center; }
  .header h1 { margin: 0; font-size: 22px; font-weight: 800; }
  .header p { margin: 8px 0 0; font-size: 13px; opacity: 0.9; }
  .content { padding: 32px 24px; line-height: 1.6; font-size: 14px; }
  .box { background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin: 20px 0; }
  .box table { width: 100%; font-size: 13px; }
  .box td { padding: 6px 0; border-bottom: 1px dashed #e2e8f0; }
  .btn { display: inline-block; background-color: ${brandBlue}; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 28px; border-radius: 9999px; font-size: 14px; margin-top: 16px; }
  .footer { background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; font-size: 12px; color: #64748b; }
</style>
</head>
<body>
  <div class="email-container">
    <div class="header">
      <h1>TonyGists Media & Tech</h1>
      <p>Official Digital Advertisement Registry</p>
    </div>
    <div class="content">
      <p>Dear <strong>${booking.advertiserName}</strong>,</p>
      <h2 style="color: ${brandBlue}; font-size: 18px; margin-top: 20px;">${getEmailHeadline()}</h2>
      <p>This automated dispatch informs you regarding the official status update of your advertisement campaign on TonyGists Media & Tech.</p>
      
      <div class="box">
        <table>
          <tr><td><strong>Booking Reference ID:</strong></td><td style="font-family: monospace; font-weight: bold;">${booking.bookingId}</td></tr>
          <tr><td><strong>Advert Title:</strong></td><td><strong>${booking.advertTitle}</strong></td></tr>
          <tr><td><strong>Selected Package:</strong></td><td>${booking.package}</td></tr>
          <tr><td><strong>Campaign Duration:</strong></td><td>${booking.startDate} to ${booking.endDate}</td></tr>
          <tr><td><strong>Placement Channels:</strong></td><td>${Array.isArray(booking.placements) ? booking.placements.join(', ') : booking.placements}</td></tr>
          <tr><td><strong>Total Amount:</strong></td><td>₦${booking.price.toLocaleString()}</td></tr>
          <tr><td><strong>Current Approval Status:</strong></td><td><strong style="color: ${brandBlue};">${booking.approvalStatus}</strong></td></tr>
        </table>
      </div>

      <p>If you require any revisions or wish to check your live impression metrics, please log into your TonyGists portal or reply directly to our advertisement operations desk.</p>
      
      <div style="text-align: center; margin-top: 24px;">
        <a href="https://tonygists.com/advert-booking" class="btn">View Live Campaign Portal</a>
      </div>
    </div>
    <div class="footer">
      <p>TonyGists Media & Tech Hub • Lagos, Nigeria</p>
      <p>You received this email because of your active advertisement booking ${booking.bookingId}.</p>
    </div>
  </div>
</body>
</html>
`.trim();
  };

  const handleSendSimulation = () => {
    setSent(true);
    setTimeout(() => {
      onClose();
    }, 1800);
  };

  const handleCopyHtml = () => {
    navigator.clipboard.writeText(getEmailBodyHtml());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] flex flex-col animate-fade-in border border-slate-200 dark:border-slate-700">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center font-bold">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                HTML Email Notification Preview
              </h3>
              <p className="text-[11px] text-slate-500">Recipient: {booking.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 font-bold">✕</button>
        </div>

        {/* Email Subject Bar */}
        <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
          <span className="font-bold text-slate-500">Subject:</span>{' '}
          <span className="font-semibold text-slate-900 dark:text-white">{getEmailSubject()}</span>
        </div>

        {/* HTML Render Preview Box */}
        <div className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div 
            className="bg-white rounded-xl shadow-xs overflow-hidden"
            dangerouslySetInnerHTML={{ __html: getEmailBodyHtml() }}
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
          <button
            type="button"
            onClick={handleCopyHtml}
            className="px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied HTML Code!' : 'Copy HTML Template'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={sent}
              onClick={handleSendSimulation}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-2 transition-all"
            >
              {sent ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" /> Dispatching Notification...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" /> Send Email Notification Now
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
