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
      <div className="cmd-card p-6 space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-16 bg-[#f6f1ff] rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="cmd-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#7c7192] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search decisions, rationale, owners..."
            aria-label="Search decisions"
            className="w-full pl-9 pr-3 py-2 text-xs font-medium text-[#271c3b] bg-[#f8f5ff] border border-[#e5d9fa] rounded-xl focus:outline-2 focus:outline-[#8851e0] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#f6f1ff] rounded-xl">
          {(['All', ...PRIORITY_LEVELS] as const).map((impact) => (
            <button
              key={impact}
              type="button"
              onClick={() => setImpactFilter(impact)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                impactFilter === impact
                  ? 'bg-white text-[#271c3b] shadow-xs'
                  : 'text-[#655b76] hover:text-[#271c3b]'
              }`}
            >
              {impact === 'All' ? 'All Impact' : `${impact} Impact`}
            </button>
          ))}
        </div>
      </div>

      <div className="cmd-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-[#271c3b]">
              {decisions.length === 0 ? 'No decisions logged yet' : 'No decisions match your filters'}
            </p>
            <p className="mt-1 text-xs text-[#655b76]">
              Open any meeting workspace and record formal decisions under the Decisions tab.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#f0eaf9]">
            {filtered.map((dec) => (
              <div
                key={dec.id}
                className="p-5 sm:px-6 flex items-start justify-between gap-4 hover:bg-[#faf7ff] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#11654c] mt-0.5 shrink-0" />
                    <h3 className="text-sm font-bold text-[#271c3b]">{dec.summary}</h3>
                  </div>
                  {dec.rationale && (
                    <p className="mt-1.5 pl-6 text-xs text-[#655b76] leading-relaxed max-w-3xl">
                      {dec.rationale}
                    </p>
                  )}
                  <div className="mt-2 pl-6 flex flex-wrap items-center gap-2 text-xs text-[#655b76]">
                    <button
                      type="button"
                      onClick={() => onOpenMeetingById(dec.meetingId)}
                      className="font-semibold text-[#6936dc] hover:underline cursor-pointer"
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
                          ? 'text-[#b52762] font-bold'
                          : dec.impact === 'Medium'
                            ? 'text-[#87481c] font-semibold'
                            : 'text-[#655b76]'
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
                  className="p-1.5 text-[#655b76] hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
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
