import React, { useEffect, useState } from 'react';
import { Check, Copy, FileText, Mail, Search, Sparkles } from 'lucide-react';

type AiTaskType = 'summary' | 'minutes' | 'email' | 'brief' | 'actions';

const DRAFT_KEY = 'studymedic_ai_desk_draft_v1';

const TASK_INSTRUCTIONS: Record<AiTaskType, string> = {
  summary:
    'Summarise the material for the CEO. Organise it into: executive overview, key progress and KPI figures, delays or risks, decisions required, and next steps. Preserve all facts exactly. Clearly flag missing or conflicting information; do not invent details.',
  minutes:
    'Turn these rough notes into clear meeting minutes. Use headings for meeting details, agenda, discussion summary, decisions, and an action register with action, owner, and due date. Preserve names, dates, figures and wording accurately. Mark missing information as “To be confirmed”; do not infer it.',
  email:
    'Draft a concise executive email using the source material. Keep the requested meaning, use a clear subject and professional, natural language, and do not add facts or commitments that are not in the source.',
  brief:
    'Prepare a decision brief for the CEO with: purpose, background, verified facts, options, risks or dependencies, decision required, and recommended next steps. Separate source facts from any inference and identify information that is missing.',
  actions:
    'Extract every action item into a table with action, owner, deadline, dependency and current status. Do not guess missing owners or dates; label them “Not specified”. Also list decisions made and unresolved questions.',
};

export const AiDeskView: React.FC = () => {
  const [aiType, setAiType] = useState<AiTaskType>('summary');
  const [aiTone, setAiTone] = useState('Concise and professional');
  const [aiSource, setAiSource] = useState('');
  const [promptText, setPromptText] = useState('');
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
      if (saved.aiType && saved.aiType in TASK_INSTRUCTIONS) setAiType(saved.aiType);
      if (saved.aiTone) setAiTone(saved.aiTone);
      if (saved.aiSource) setAiSource(saved.aiSource);
      if (saved.promptText) setPromptText(saved.promptText);
    } catch {
      // ignore invalid storage
    }
  }, []);

  const persistDraft = (next: Partial<{ aiType: AiTaskType; aiTone: string; aiSource: string; promptText: string }>) => {
    try {
      const payload = {
        aiType: next.aiType ?? aiType,
        aiTone: next.aiTone ?? aiTone,
        aiSource: next.aiSource ?? aiSource,
        promptText: next.promptText ?? promptText,
      };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  };

  const handleGeneratePrompt = () => {
    if (!aiSource.trim()) {
      setNotice('Add source notes first.');
      return;
    }
    setNotice(null);
    const built = `You are assisting an Executive Secretary preparing material for executive review.\n\nTask: ${
      TASK_INSTRUCTIONS[aiType] || TASK_INSTRUCTIONS.summary
    }\n\nStyle / format: ${aiTone || 'Concise and professional'}\n\nSource material:\n${aiSource.trim()}\n\nQuality check: Keep names, dates and amounts as provided. Do not create facts. Flag uncertainty and sensitive information for human review.`;
    setPromptText(built);
    persistDraft({ promptText: built });
  };

  const handleClear = () => {
    setAiSource('');
    setPromptText('');
    setNotice(null);
    persistDraft({ aiSource: '', promptText: '' });
  };

  const handleCopy = async () => {
    if (!promptText) return;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice('Press Ctrl+C to copy the selected prompt.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[1.45px] text-[#6031c2]">
          Executive Office
        </p>
        <h2 className="font-display text-2xl font-bold tracking-tight text-[#271c3b]">AI Desk</h2>
        <p className="mt-1 text-xs text-[#655b76]">
          Prepare clear prompts for summaries, meeting minutes, correspondence, and decision briefs.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_0.85fr] gap-4 items-start">
        <section className="cmd-card p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[#271c3b]">
              What would you like help with?
            </h3>
            <p className="text-[11px] text-[#655b76]">
              Choose a task, add source notes, and prepare a structured prompt for your executive assistant workflow.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ai-type" className="block text-[11px] font-semibold text-[#655b76] mb-1.5">
                AI task
              </label>
              <select
                id="ai-type"
                value={aiType}
                onChange={(e) => {
                  const val = e.target.value as AiTaskType;
                  setAiType(val);
                  persistDraft({ aiType: val });
                }}
                className="w-full px-3 py-2 text-xs border border-[#e9e3f3] rounded-lg bg-white text-[#271c3b] focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              >
                <option value="summary">Summarise for the CEO</option>
                <option value="minutes">Draft meeting minutes</option>
                <option value="email">Draft executive correspondence</option>
                <option value="brief">Prepare a decision brief</option>
                <option value="actions">Extract action items</option>
              </select>
            </div>

            <div>
              <label htmlFor="ai-tone" className="block text-[11px] font-semibold text-[#655b76] mb-1.5">
                Tone / format
              </label>
              <select
                id="ai-tone"
                value={aiTone}
                onChange={(e) => {
                  setAiTone(e.target.value);
                  persistDraft({ aiTone: e.target.value });
                }}
                className="w-full px-3 py-2 text-xs border border-[#e9e3f3] rounded-lg bg-white text-[#271c3b] focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              >
                <option>Concise and professional</option>
                <option>Warm and human</option>
                <option>Formal executive style</option>
                <option>Bullet-point brief</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ai-source" className="block text-[11px] font-semibold text-[#655b76] mb-1.5">
                Context and source material
              </label>
              <textarea
                id="ai-source"
                rows={8}
                value={aiSource}
                onChange={(e) => {
                  setAiSource(e.target.value);
                  persistDraft({ aiSource: e.target.value });
                }}
                placeholder="Paste rough notes, department updates, email context, or meeting notes here."
                className="w-full px-3.5 py-2.5 text-xs border border-[#e9e3f3] rounded-lg bg-white text-[#271c3b] focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              />
            </div>
          </div>

          {notice && <p className="text-xs text-[#892154] font-medium">{notice}</p>}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGeneratePrompt}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg shadow-[0_4px_12px_#6733d422] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Create AI Prompt</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="px-4 py-2 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] hover:bg-[#f6f1ff] rounded-lg transition-colors cursor-pointer"
            >
              Clear
            </button>
          </div>

          {promptText && (
            <div className="pt-3 border-t border-[#e9e3f3] space-y-2.5">
              <label htmlFor="prompt-output" className="block text-[11px] font-semibold text-[#655b76]">
                Editable prompt
              </label>
              <textarea
                id="prompt-output"
                rows={10}
                value={promptText}
                onChange={(e) => {
                  setPromptText(e.target.value);
                  persistDraft({ promptText: e.target.value });
                }}
                className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed border border-[#e9e3f3] rounded-lg bg-[#faf7ff] text-[#271c3b] focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] rounded-lg transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Prompt Copied' : 'Copy Prompt'}</span>
              </button>
            </div>
          )}
        </section>

        <section className="cmd-card p-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[#271c3b]">
              Built for executive office work
            </h3>
            <p className="text-[11px] text-[#655b76]">
              Use these prompt templates with sensitive information handled according to company policy.
            </p>
          </div>

          <div className="space-y-2.5">
            {[
              {
                icon: FileText,
                title: 'Department report consolidation',
                desc: 'Progress, KPIs, risks and decisions for CEO review',
              },
              {
                icon: Sparkles,
                title: 'Meeting minutes and action list',
                desc: 'Clear decisions, owners and deadlines from rough notes',
              },
              {
                icon: Mail,
                title: 'Executive correspondence',
                desc: 'Professional emails, memos and stakeholder replies',
              },
              {
                icon: Search,
                title: 'Briefings and prioritisation',
                desc: 'Concise options, open questions and next steps',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="border border-[#e9e3f3] rounded-xl p-3 flex items-start gap-2.5"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#6936dc] text-white grid place-items-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <strong className="block text-xs font-semibold text-[#271c3b]">
                      {item.title}
                    </strong>
                    <small className="block text-[11px] text-[#655b76] mt-0.5">
                      {item.desc}
                    </small>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-3.5 py-2.5 rounded-r-lg border-l-[3px] border-[#6936dc] bg-[#f6f1ff] text-[11px] text-[#543688]">
            Prompts are prepared locally in your browser without sending data to any external AI service. Review every output, especially names, dates, figures, and confidential details.
          </div>
        </section>
      </div>
    </div>
  );
};
