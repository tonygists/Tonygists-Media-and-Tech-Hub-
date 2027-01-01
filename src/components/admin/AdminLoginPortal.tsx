import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, ShieldAlert, Lock, ArrowRight, 
  LogOut, AlertCircle, RefreshCw, CheckCircle2,
  AlertTriangle, ExternalLink 
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { 
  auth, 
  loginWithGoogle, 
  loginWithGoogleRedirect, 
  logoutUser, 
  isUserAdmin, 
  ADMIN_EMAILS, 
  isMobileBrowser,
  isInsideIframe,
  checkRedirectLoginResult 
} from '../../lib/firebase';
import { syncUserProfile } from '../../lib/db';
import { saveAuthReturnState, isProtectedAdminPath } from '../../lib/authRedirect';

interface AdminLoginPortalProps {
  user: FirebaseUser | null;
  isAdmin: boolean;
  isDarkMode: boolean;
  onLoginSuccess?: (user: FirebaseUser, isAdmin: boolean) => void;
  onNavigateHome?: () => void;
  onEnterDashboard?: () => void;
}

export const AdminLoginPortal: React.FC<AdminLoginPortalProps> = ({
  user,
  isAdmin,
  isDarkMode,
  onLoginSuccess,
  onNavigateHome,
  onEnterDashboard
}) => {
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [successText, setSuccessText] = useState<string | null>(null);
  const inIframe = isInsideIframe();

  // Check for mobile redirect result on component mount (standalone browser)
  useEffect(() => {
    let mounted = true;
    checkRedirectLoginResult()
      .then(async (redirectedUser) => {
        if (!mounted || !redirectedUser) return;
        const adminStatus = isUserAdmin(redirectedUser);
        try {
          await syncUserProfile(redirectedUser);
        } catch (e) {
          console.warn("User profile sync notice:", e);
        }
        if (adminStatus) {
          setSuccessText(`Welcome, Administrator (${redirectedUser.email})`);
          setTimeout(() => {
            if (onLoginSuccess) {
              onLoginSuccess(redirectedUser, true);
            }
            if (onEnterDashboard) {
              onEnterDashboard();
            }
          }, 800);
        } else {
          setErrorText(`Account ${redirectedUser.email} is not authorized as an administrator.`);
          if (onLoginSuccess) {
            onLoginSuccess(redirectedUser, false);
          }
        }
      })
      .catch((err) => {
        console.warn("Redirect login resolution error:", err);
      });
    return () => {
      mounted = false;
    };
  }, [onLoginSuccess, onEnterDashboard]);

  const handleContinueWithGoogle = async () => {
    setErrorText(null);
    setSuccessText(null);
    setLoading(true);

    // Save exact current admin destination (e.g. /admin/blog_posts) so redirect restores accurately
    const currentAdminUrl =
      typeof window !== 'undefined' && isProtectedAdminPath(window.location.pathname)
        ? window.location.pathname + window.location.search + window.location.hash
        : '/admin';
    saveAuthReturnState({
      tab: 'dashboard',
      url: currentAdminUrl
    });

    try {
      // CASE A: Inside an iframe (e.g. AI Studio preview)
      // Google OAuth strictly blocks iframe redirection (Google Error 403 access_denied).
      // We can only attempt popup if browser permits.
      if (inIframe) {
        try {
          const loggedUser = await loginWithGoogle(false);
          if (!loggedUser) {
            setLoading(false);
            return;
          }
          const adminStatus = isUserAdmin(loggedUser);
          try {
            await syncUserProfile(loggedUser);
          } catch (e) {
            console.warn("User profile sync notice:", e);
          }
          if (!adminStatus) {
            setErrorText(
              `Access Denied: ${loggedUser.email} is not on the administrator allowlist. Please sign in with an authorized administrator account.`
            );
            if (onLoginSuccess) onLoginSuccess(loggedUser, false);
            setLoading(false);
            return;
          }

          setSuccessText(`Access Granted. Welcome, Administrator (${loggedUser.email})`);
          setTimeout(() => {
            if (onLoginSuccess) onLoginSuccess(loggedUser, true);
            if (onEnterDashboard) onEnterDashboard();
            setLoading(false);
          }, 700);
          return;
        } catch (iframeErr: any) {
          console.warn("Iframe sign in warning:", iframeErr);
          setErrorText(
            "Sign-in is restricted inside embedded preview frames. Please click 'Open Live Website' above or visit https://tonygists.name.ng directly in your browser."
          );
          setLoading(false);
          return;
        }
      }

      // CASE B: Standalone browser (https://tonygists.name.ng)
      // If mobile, prefer redirect to guarantee frictionless Google account selection
      if (isMobileBrowser()) {
        await loginWithGoogleRedirect();
        return;
      }

      // Desktop: attempt popup first, falls back seamlessly to redirect
      const loggedUser = await loginWithGoogle(false);
      if (!loggedUser) {
        // Redirection was triggered as fallback
        return;
      }

      const adminStatus = isUserAdmin(loggedUser);

      try {
        await syncUserProfile(loggedUser);
      } catch (e) {
        console.warn("User profile sync notice:", e);
      }

      if (!adminStatus) {
        setErrorText(
          `Access Denied: ${loggedUser.email} is not on the administrator allowlist. Please sign in with an authorized administrator account.`
        );
        if (onLoginSuccess) {
          onLoginSuccess(loggedUser, false);
        }
        setLoading(false);
        return;
      }

      setSuccessText(`Access Granted. Welcome, Administrator (${loggedUser.email})`);
      setTimeout(() => {
        if (onLoginSuccess) {
          onLoginSuccess(loggedUser, true);
        }
        if (onEnterDashboard) {
          onEnterDashboard();
        }
        setLoading(false);
      }, 700);

    } catch (err: any) {
      console.warn("Google sign-in exception:", err);
      const code = err?.code || '';
      const msg = err?.message || String(err);

      if (code === 'auth/iframe-oauth-restricted') {
        setErrorText(
          "Sign-in is restricted inside embedded preview frames. Please open https://tonygists.name.ng directly in your browser."
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setErrorText("Sign-in window was closed before completing. Please try again.");
      } else if (code === 'auth/popup-blocked') {
        if (!inIframe) {
          try {
            setErrorText("Popup blocked by browser. Redirecting to account selection...");
            await loginWithGoogleRedirect();
            return;
          } catch (redirectErr: any) {
            setErrorText("Could not open sign-in window. Please allow popups or redirects in your browser.");
          }
        } else {
          setErrorText(
            "Browser blocked popup inside preview frame. Please open https://tonygists.name.ng directly in your browser."
          );
        }
      } else if (code === 'auth/unauthorized-domain') {
        setErrorText(
          "This domain is not currently authorized for sign-in. Please verify your domain configuration."
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorText("Network connection error. Please verify your internet connection and retry.");
      } else {
        setErrorText(msg.replace(/^Firebase:\s*/, ''));
      }
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    try {
      setLoading(true);
      await logoutUser();
      setErrorText(null);
      setSuccessText(null);
      // Trigger Google account chooser
      await handleContinueWithGoogle();
    } catch (e) {
      console.warn("Switch account error:", e);
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      setErrorText(null);
      setSuccessText(null);
      if (onNavigateHome) onNavigateHome();
    } catch (e) {
      console.warn("Logout error:", e);
    }
  };

  // CASE 1: Signed in with an AUTHORIZED Administrator account
  if (user && isAdmin) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className={`w-full max-w-md rounded-3xl p-8 text-center border shadow-2xl transition-all duration-300 ${
          isDarkMode 
            ? 'bg-slate-900/90 border-slate-800 text-slate-100 shadow-slate-950/60' 
            : 'bg-white border-slate-200 text-slate-900 shadow-slate-200/50'
        }`}>
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto mb-5 shadow-sm">
            <ShieldCheck className="w-8 h-8" />
          </div>

          <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold font-mono uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-3">
            VERIFIED ADMINISTRATOR
          </span>

          <h2 className="text-2xl font-bold font-display tracking-tight mb-2">
            Admin Access Granted
          </h2>
          <p className="text-xs text-slate-400 mb-6">
            Signed in as <strong className="text-slate-200">{user.email}</strong>
          </p>

          <div className="space-y-3">
            <button
              onClick={() => {
                if (onEnterDashboard) onEnterDashboard();
                else if (typeof window !== 'undefined' && !isProtectedAdminPath(window.location.pathname)) window.location.href = '/admin';
              }}
              className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all duration-200 flex items-center justify-center space-x-2 cursor-pointer hover:scale-[1.01]"
            >
              <span>Open Admin Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={handleLogout}
              className={`w-full py-3 px-6 rounded-2xl text-xs font-semibold border transition-all flex items-center justify-center space-x-2 cursor-pointer ${
                isDarkMode 
                  ? 'border-slate-800 hover:bg-slate-800/60 text-slate-400 hover:text-slate-200' 
                  : 'border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // CASE 2: Signed in with an UNAUTHORIZED Google account
  if (user && !isAdmin) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className={`w-full max-w-md rounded-3xl p-8 text-center border shadow-2xl transition-all duration-300 ${
          isDarkMode 
            ? 'bg-slate-900/90 border-slate-800 text-slate-100 shadow-slate-950/60' 
            : 'bg-white border-slate-200 text-slate-900 shadow-slate-200/50'
        }`}>
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto mb-5 shadow-sm">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold font-mono uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20 mb-3">
            ACCESS RESTRICTED
          </span>

          <h2 className="text-2xl font-bold font-display tracking-tight mb-2">
            Unauthorized Google Account
          </h2>

          <div className={`p-4 rounded-2xl text-xs text-left mb-6 border ${
            isDarkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <p className="text-slate-400 mb-1">Signed in as:</p>
            <p className="font-mono font-bold text-sm text-slate-200 break-all mb-3">{user.email}</p>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              This Google account is not on the TonyGists administrator allowlist. Administration controls are exclusively restricted to authorized accounts ({ADMIN_EMAILS.join(', ')}).
            </p>
          </div>

          <div className="space-y-3">
            <button
              onClick={handleSwitchAccount}
              disabled={loading}
              className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all duration-200 flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                </svg>
              )}
              <span>Switch to Authorized Google Account</span>
            </button>

            <button
              onClick={() => {
                if (onNavigateHome) onNavigateHome();
                else if (typeof window !== 'undefined') window.location.href = '/';
              }}
              className={`w-full py-3 px-6 rounded-2xl text-xs font-semibold border transition-all cursor-pointer ${
                isDarkMode 
                  ? 'border-slate-800 hover:bg-slate-800/60 text-slate-400 hover:text-slate-200' 
                  : 'border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              Return to Website Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  // CASE 3: Not signed in - Professional ChatGPT / Temu style Sign-In Portal
  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <div className={`w-full max-w-md rounded-3xl p-7 sm:p-9 text-center border shadow-2xl transition-all duration-300 relative overflow-hidden ${
        isDarkMode 
          ? 'bg-[#121826] border-slate-800 text-slate-100 shadow-slate-950/70' 
          : 'bg-white border-slate-200 text-slate-900 shadow-slate-200/60'
      }`}>
        {/* Decorative Top Accent Glow */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-purple-600 to-rose-600" />

        {/* Brand Logo Header */}
        <div className="flex flex-col items-center mb-6">
          <div className="relative flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-600 via-purple-600 to-blue-600 shadow-lg shadow-rose-600/20 mb-3">
            <span className="font-display font-bold text-white text-2xl tracking-tight">TG</span>
            <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 flex items-center justify-center">
              <Lock className="w-2.5 h-2.5 text-white" />
            </div>
          </div>
          
          <h1 className="font-display font-bold text-xl sm:text-2xl tracking-tight text-slate-900 dark:text-white">
            Tony<span className="text-rose-600">Gists</span> Admin Portal
          </h1>
          <p className="text-[11px] font-mono uppercase tracking-widest text-slate-400 mt-1">
            Official Editorial & Node Management
          </p>
        </div>

        {/* Subtitle / Description */}
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed px-2">
          Sign in with an authorized administrator account to manage publications, newsletters, and core platform data.
        </p>

        {/* Embedded Iframe Notice with Direct Production Link */}
        {inIframe && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-left space-y-2.5">
            <div className="flex items-center space-x-2 text-amber-500 dark:text-amber-400 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Embedded Preview Notice</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Account sign-in is restricted inside embedded preview frames. To log in as Administrator, open the production website directly in Chrome or your mobile browser.
            </p>
            <div className="pt-1">
              <a
                href={`https://www.tonygists.name.ng${typeof window !== 'undefined' && isProtectedAdminPath(window.location.pathname) ? window.location.pathname + window.location.search : '/admin'}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-colors shadow-sm cursor-pointer"
              >
                <span>Open Live Website (tonygists.name.ng)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        {/* Success Alert */}
        {successText && (
          <div className="mb-5 p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-xs text-emerald-400 flex items-center space-x-2 text-left">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span className="font-medium">{successText}</span>
          </div>
        )}

        {/* Error Alert */}
        {errorText && (
          <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/25 rounded-2xl text-xs text-rose-500 dark:text-rose-400 flex items-start space-x-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
            <span className="font-medium leading-relaxed">{errorText}</span>
          </div>
        )}

        {/* Primary "Continue with Google" Action Button */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleContinueWithGoogle}
            disabled={loading}
            className={`w-full py-3.5 px-6 rounded-2xl font-semibold text-sm sm:text-base border transition-all duration-200 flex items-center justify-center space-x-3 shadow-md hover:shadow-lg cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed hover:scale-[1.01] active:scale-[0.99] ${
              isDarkMode 
                ? 'bg-slate-800/90 hover:bg-slate-800 text-white border-slate-700' 
                : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
            }`}
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                {/* Official Multi-Color Google G SVG */}
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                </svg>
                <span className="font-bold">Continue with Google</span>
              </>
            )}
          </button>

          {/* Alternative Gradient Action */}
          <button
            type="button"
            onClick={handleContinueWithGoogle}
            disabled={loading}
            className="w-full py-3 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-bold text-xs uppercase tracking-wider shadow-md transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Administrator Identity Check</span>
          </button>
        </div>

        {/* Security & Info Footnote */}
        <div className="mt-8 pt-6 border-t border-slate-200/50 dark:border-slate-800/70 text-[11px] text-slate-400 space-y-2.5">
          <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 text-left space-y-1.5">
            <p className="flex items-center space-x-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Advanced Security &amp; Account Protection</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Your security and privacy are our priority. Our platform uses secure authentication and access-control measures to protect user accounts, safeguard information, and ensure that access is restricted to authorized individuals.
            </p>
          </div>
          <div className="pt-2">
            <button
              onClick={() => {
                if (onNavigateHome) onNavigateHome();
                else if (typeof window !== 'undefined') window.location.href = '/';
              }}
              className="text-xs text-rose-500 hover:text-rose-400 font-semibold underline cursor-pointer"
            >
              Return to Homepage
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
