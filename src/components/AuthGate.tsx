import React, { useState } from 'react';
import { CalendarDays, CheckSquare, FileText, ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

interface AuthGateProps {
  loading: boolean;
}

export const AuthGate: React.FC<AuthGateProps> = ({ loading }) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMsg('Unable to sign in with Google. Please allow popups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-md cmd-card p-8 space-y-4">
          <div className="h-6 w-32 bg-[#f0eaff] rounded animate-pulse" />
          <div className="h-4 w-full bg-[#f6f1ff] rounded animate-pulse" />
          <div className="h-4 w-3/4 bg-[#f6f1ff] rounded animate-pulse" />
          <div className="h-11 w-full bg-[#e5d9ff] rounded-lg animate-pulse mt-6" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <header className="w-full border-b border-[#e9e3f3] bg-[#ffffffd9] backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#a7ffdb] text-[#252039] font-display font-extrabold text-base grid place-items-center shrink-0">
              S
            </div>
            <div>
              <span className="font-display text-base font-bold tracking-tight text-[#271c3b] whitespace-nowrap">
                StudyMEDIC Management Tracker
              </span>
              <span className="block text-[10px] uppercase tracking-wider text-[#655b76]">
                Command Centre
              </span>
            </div>
          </div>
          <span className="text-xs text-[#655b76] whitespace-nowrap shrink-0 hidden sm:inline">
            Executive Office &amp; Team Operations
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-xl cmd-card p-8 sm:p-10">
          <p className="text-[10px] font-bold uppercase tracking-[1.45px] text-[#6031c2]">
            Executive Command Centre
          </p>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#271c3b] [text-wrap:balance]">
            Keep every meeting, decision, calendar item, and follow-up in one place
          </h1>
          <p className="mt-3 text-sm text-[#655b76] leading-relaxed">
            Manage C-Team confidential notes, shared Kanban tasks with @mentions, Word minutes attachments, year calendar commitments, stakeholders, and expense claims under assignment-based access control.
          </p>

          <div className="mt-8 border-t border-[#e9e3f3] pt-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="rounded-xl p-3 bg-[#f6f1ff]/70 border border-[#e9e3f3]">
              <div className="flex items-center gap-2 text-[#4b2395] font-semibold text-xs">
                <CalendarDays className="w-4 h-4 shrink-0" />
                <span>Minutes &amp; Calendar</span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#655b76] leading-relaxed">
                Google Calendar links, Word minutes files, and 12-month schedule view.
              </p>
            </div>
            <div className="rounded-xl p-3 bg-[#c5f6e7]/40 border border-[#e9e3f3]">
              <div className="flex items-center gap-2 text-[#065c48] font-semibold text-xs">
                <CheckSquare className="w-4 h-4 shrink-0" />
                <span>Collective Board</span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#655b76] leading-relaxed">
                Kanban &amp; List views with @mentions, follow-up dates, and threaded activity.
              </p>
            </div>
            <div className="rounded-xl p-3 bg-[#ffd9ec]/40 border border-[#e9e3f3]">
              <div className="flex items-center gap-2 text-[#892154] font-semibold text-xs">
                <FileText className="w-4 h-4 shrink-0" />
                <span>Executive Desk</span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#655b76] leading-relaxed">
                Department pulse, stakeholders, expense register, and AI prompt builder.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mt-6 border border-[#ffd9ec] bg-[#fff0f5] rounded-lg px-4 py-3 text-xs text-[#892154]">
              {errorMsg}
            </div>
          )}

          <div className="mt-8">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="w-full min-h-[44px] px-5 py-2.5 bg-[#6936dc] hover:bg-[#5123ba] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 shadow-[0_4px_12px_#6733d422] cursor-pointer"
            >
              <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
              {!signingIn && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-[#e9e3f3] bg-[#ffffffd9]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-[#655b76]">
          <span>StudyMEDIC Management Tracker</span>
          <span>Role &amp; Assignment-Scoped Workspace</span>
        </div>
      </footer>
    </div>
  );
};
