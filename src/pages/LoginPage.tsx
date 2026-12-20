import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export function LoginPage({
  onLogin: _onLogin,
}: {
  onLogin: (email: string, remember: boolean) => void;
}) {
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = () => {
    setError(null);
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;

    if (supabaseUrl) {
      window.location.href = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      return;
    }

    if (googleClientId) {
      const params = new URLSearchParams({
        client_id: googleClientId,
        redirect_uri: redirectTo,
        response_type: 'token',
        scope: 'openid email profile',
      });
      window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
      return;
    }

    setError(
      'Google Sign-In is not configured yet. Set VITE_GOOGLE_CLIENT_ID or VITE_SUPABASE_URL in .env and restart the dev server.'
    );
  };

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F9FAFE] p-4 sm:p-6"
      style={{
        backgroundImage:
          'radial-gradient(rgba(79, 70, 229, 0.14) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
      }}
    >
      {/* Subtle geometric background accents */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full opacity-30"
      >
        <line x1="12%" y1="0%" x2="32%" y2="28%" stroke="#C7D2FE" strokeWidth="1" />
        <line x1="72%" y1="86%" x2="88%" y2="100%" stroke="#C7D2FE" strokeWidth="1" />
      </svg>

      {/* Main Split Card */}
      <div className="relative z-10 grid w-full max-w-[900px] grid-cols-1 overflow-hidden rounded-[28px] bg-white p-4 shadow-[0_24px_60px_rgba(20,26,51,0.08)] md:grid-cols-12 md:p-5">
        {/* Left Gradient Hero Panel */}
        <div
          className="relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-[20px] p-7 text-white md:col-span-6 md:min-h-[490px] md:p-8"
          style={{
            background:
              'radial-gradient(circle at 18% 25%, #2B3CE6 0%, #3E47EC 28%, #8F6CF4 62%, #BBD6FA 100%)',
          }}
        >
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}hygit-logo.jpg`}
              alt="HYGIT Logo"
              className="h-9 w-9 rounded-full border border-white/30 object-cover shadow-sm"
            />
            <span className="text-[15px] font-extrabold tracking-[0.06em] text-white">
              HYGIT
            </span>
          </div>

          <div className="mt-12">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/80">
              HYGIT WORKSPACE
            </div>
            <h2 className="mt-2 text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-white">
              Your unified hub for autonomous repair and clarity
            </h2>
          </div>
        </div>

        {/* Right Form Panel — Google Sign-In Only */}
        <div className="flex flex-col justify-center px-4 py-8 sm:px-8 md:col-span-6 md:px-10">
          <div className="mb-3 h-[3px] w-7 rounded-full bg-[#4F39F6]" />
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-[#111827]">
            Welcome <span className="text-[#4F39F6]">Back</span>
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#6B7280]">
            Sign in with your Google account to access your HYGIT workspace
          </p>

          <div className="mt-8 space-y-4">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-[14px] font-semibold text-[#111827] shadow-sm transition-colors hover:bg-[#F9FAFB]"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </button>
          </div>

          <div className="mt-8 flex items-center justify-center gap-1.5 border-t border-[#F3F4F6] pt-4 text-[11.5px] text-[#6B7280]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#6B7280]" />
            <span>Secure &amp; Trusted</span>
          </div>
        </div>
      </div>
    </div>
  );
}
