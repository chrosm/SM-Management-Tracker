import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, Trash2 } from 'lucide-react';
import { formatShortDate } from '../lib/dateUtils';
import { Decision, PRIORITY_LEVELS, PriorityLevel } from '../types/meeting';

interface DecisionsViewProps {
  loading: boolean;
  decisions: Decision[];
  onDeleteDecision: (decisionId: string) => Promise<void>;
  onOpenMeetingById: (meetingId: string) => void;
}

export const DecisionsView: React.FC<DecisionsViewProps> = ({
  loading,
  decisions,
  onDeleteDecision,
  onOpenMeetingById,
}) => {
  const [search, setSearch] = useState('');
  const [impactFilter, setImpactFilter] = useState<'All' | PriorityLevel>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return decisions
      .filter((d) => {
        if (impactFilter !== 'All' && d.impact !== impactFilter) return false;
        if (q) {
          const hay = `${d.summary} ${d.rationale} ${d.decidedBy} ${d.meetingTitle}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.decidedDate.localeCompare(a.decidedDate));
  }, [decisions, search, impactFilter]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-16 bg-slate-100 rounded animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search decisions, rationale, owners..."
            aria-label="Search decisions"
            className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['All', ...PRIORITY_LEVELS] as const).map((impact) => (
            <button
              key={impact}
              type="button"
              onClick={() => setImpactFilter(impact)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                impactFilter === impact
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {impact === 'All' ? 'All Impact' : `${impact} Impact`}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              {decisions.length === 0 ? 'No decisions logged yet' : 'No decisions match your filters'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Open any meeting workspace and record formal decisions under the Decisions tab.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filtered.map((dec) => (
              <div key={dec.id} className="p-5 sm:px-6 flex items-start justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                <div className="min-w-0">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <h3 className="text-sm font-semibold text-slate-900">{dec.summary}</h3>
                  </div>
                  {dec.rationale && (
                    <p className="mt-1.5 pl-6 text-xs text-slate-600 leading-relaxed max-w-3xl">
                      {dec.rationale}
                    </p>
                  )}
                  <div className="mt-2 pl-6 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <button
                      type="button"
                      onClick={() => onOpenMeetingById(dec.meetingId)}
                      className="font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      {dec.meetingTitle}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>Decided by {dec.decidedBy}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatShortDate(dec.decidedDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        dec.impact === 'High'
                          ? 'text-red-600 font-medium'
                          : dec.impact === 'Medium'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-500'
                      }
                    >
                      {dec.impact} Impact
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteDecision(dec.id)}
                  aria-label="Delete decision"
                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
