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
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <div className="h-6 w-32 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
          <div className="h-11 w-full bg-slate-200 rounded-lg animate-pulse mt-6" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            StudyMEDIC Management Tracker
          </span>
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            Meeting &amp; Decision Workspace
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl p-8 sm:p-10">
          <p className="text-xs font-medium text-blue-700 tracking-wide">
            Structured Meeting Tracker
          </p>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Keep every meeting, decision, and follow-up in one place
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
            Run timed sessions, capture structured minutes, assign owners to action items, and maintain an auditable log of team decisions across your calendar.
          </p>

          <div className="mt-8 border-t border-slate-100 pt-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <CalendarDays className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Agendas &amp; Timer</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                Track planned vs. actual meeting length with live session notes.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <CheckSquare className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Action Items</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                Assign owners, priorities, and due dates linked to source meetings.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Decision Log</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                Record rationale and impact so settled choices stay searchable.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mt-6 border border-red-200 bg-red-50 rounded-lg px-4 py-3 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="mt-8">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="w-full min-h-[44px] px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
              {!signingIn && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-slate-500">
          <span>StudyMEDIC Management Tracker</span>
          <span>Private account-scoped records</span>
        </div>
      </footer>
    </div>
  );
};
