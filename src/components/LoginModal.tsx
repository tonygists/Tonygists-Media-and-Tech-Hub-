import React, { useState } from 'react';
import { 
  X, LogIn, ShieldAlert, CheckCircle, MessageSquare, Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { User as FirebaseUser } from 'firebase/auth';
import { loginWithGoogle, isUserAdmin, isInsideIframe } from '../lib/firebase';
import { syncUserProfile } from '../lib/db';
import { saveAuthReturnState, isProtectedAdminPath } from '../lib/authRedirect';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  onLoginSuccess: (user: FirebaseUser, isAdmin: boolean) => void;
  isAdminMode?: boolean;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  isDarkMode,
  onLoginSuccess,
  isAdminMode = false
}) => {
  const [errorText, setErrorText] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setErrorText('');
    setSuccessMsg('');
    setLoading(true);
    // Preserve current route, dashboard intent, and exact admin sub-path (e.g. /admin/blog_posts)
    const currentUrl = window.location.pathname + window.location.search + window.location.hash;
    const targetAdminUrl = isProtectedAdminPath(window.location.pathname) ? currentUrl : '/admin';
    saveAuthReturnState({
      tab: isAdminMode ? 'dashboard' : undefined,
      url: isAdminMode ? targetAdminUrl : currentUrl
    });
    try {
      const u = await loginWithGoogle();
      if (!u) {
        // Redirection to Google in progress on mobile browser
        return;
      }
      const isAdmin = isUserAdmin(u);

      // Sync user profile
      try {
        await syncUserProfile(u);
      } catch (err) {
        console.warn("Could not sync user profile doc:", err);
      }

      if (isAdminMode && !isAdmin) {
        setErrorText(`Access Denied: ${u.email} is not authorized to access the administrator portal. Please sign in with an authorized account.`);
        setSuccessMsg(`Signed in as Reader: ${u.displayName || u.email}`);
        setTimeout(() => {
          onLoginSuccess(u, false);
          onClose();
          setSuccessMsg('');
          setLoading(false);
        }, 2200);
        return;
      }

      const roleText = isAdmin ? 'Administrator' : 'Verified Reader';
      setSuccessMsg(`Welcome, ${u.displayName || u.email}! (${roleText})`);

      setTimeout(() => {
        onLoginSuccess(u, isAdmin);
        onClose();
        setSuccessMsg('');
        setLoading(false);
      }, 800);
    } catch (err: any) {
      console.warn("Google authentication error:", err);
      const errCode = err?.code || '';
      const rawMsg = err?.message || String(err);
      
      if (errCode === 'auth/iframe-oauth-restricted') {
        setErrorText("Sign-in is restricted inside embedded preview frames. Please open the website directly at https://tonygists.name.ng");
      } else if (errCode === 'auth/popup-closed-by-user' || rawMsg.includes('popup-closed-by-user')) {
        setErrorText("Sign-in window closed before completion. Please try again.");
      } else if (errCode === 'auth/popup-blocked' || rawMsg.includes('popup-blocked')) {
        if (!isInsideIframe()) {
          setErrorText("Popup blocked: redirecting to account selection...");
        } else {
          setErrorText("Popup was blocked inside the preview frame. Please open https://tonygists.name.ng directly in your browser.");
        }
      } else if (errCode === 'auth/unauthorized-domain' || rawMsg.includes('unauthorized-domain')) {
        setErrorText("This domain is not currently authorized for sign-in. Please verify your domain configuration.");
      } else if (errCode === 'auth/network-request-failed' || rawMsg.includes('network-request-failed')) {
        setErrorText("Network connection issue. Please verify your internet connection and try again.");
      } else {
        setErrorText(rawMsg.replace(/^Firebase:\s*/, ''));
      }
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Overlay dark backdrop */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 14 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className={`relative w-full max-w-md rounded-3xl overflow-hidden border p-7 text-left shadow-2xl font-sans ${
              isDarkMode 
                ? 'bg-[#181a20] border-slate-800 text-slate-100' 
                : 'bg-white border-slate-100 text-slate-900 shadow-slate-900/15'
            }`}
          >
            {/* Header matching design */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800/80 mb-5">
              <div className="flex items-center space-x-3.5">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 bg-gradient-to-tr from-[#6366F1] via-[#A855F7] to-[#EC4899] shadow-md shadow-purple-500/20">
                  {isAdminMode ? <Lock className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-tight">
                    {isAdminMode ? 'Admin Login Portal' : 'Join the Discussion'}
                  </h3>
                  <p className="text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-400 uppercase mt-0.5">
                    {isAdminMode ? 'ADMINISTRATOR ACCESS' : 'USER AUTHENTICATION'}
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                disabled={loading}
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Success State Banner */}
            {successMsg && (
              <motion.div 
                initial={{ opacity: 0, y: -6 }} 
                animate={{ opacity: 1, y: 0 }}
                className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-2xl mb-4 text-emerald-500 dark:text-emerald-400 text-xs font-semibold flex items-center space-x-2"
              >
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </motion.div>
            )}

            {/* Body Text */}
            <div className="space-y-5">
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed text-center px-2">
                {isAdminMode
                  ? 'Sign in with an authorized administrator account to access the admin portal.'
                  : 'Sign in securely to share your thoughts, comment on articles, and participate in discussions.'}
              </p>

              {/* Continue with Google Button */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className={`w-full py-3.5 px-6 rounded-2xl font-bold text-sm sm:text-base border shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center space-x-3 cursor-pointer hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed ${
                  isDarkMode
                    ? 'bg-slate-800/90 hover:bg-slate-800 text-white border-slate-700'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
                }`}
              >
                {loading ? (
                  <span>Connecting to Google...</span>
                ) : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                    </svg>
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              {/* Error Banner */}
              {errorText && (
                <motion.div 
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-xs text-rose-500 dark:text-rose-400 text-left"
                >
                  <p className="font-medium flex items-start space-x-2 leading-relaxed">
                    <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{errorText}</span>
                  </p>
                </motion.div>
              )}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-1">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5">
                  <Lock className="w-3 h-3 text-emerald-500 shrink-0" />
                  <span>Advanced Security &amp; Account Protection</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Your security and privacy are our priority. Our platform uses secure authentication and access-control measures to protect user accounts, safeguard information, and ensure that access is restricted to authorized individuals.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
