import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { StakeholderInput } from '../lib/firestoreService';
import { LIMITS, Stakeholder } from '../types/meeting';

interface StakeholdersViewProps {
  loading: boolean;
  stakeholders: Stakeholder[];
  onCreateStakeholder: (input: StakeholderInput) => Promise<void>;
  onUpdateStakeholder: (id: string, input: StakeholderInput) => Promise<void>;
  onDeleteStakeholder: (id: string) => Promise<void>;
}

const EditableCell: React.FC<{
  value: string;
  placeholder: string;
  bold?: boolean;
  maxLength?: number;
  onCommit: (next: string) => Promise<void>;
}> = ({ value, placeholder, bold, maxLength = 120, onCommit }) => {
  const [draft, setDraft] = useState(value);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleBlur = async () => {
    const trimmed = draft.trim();
    if (trimmed === value) return;
    if (bold && !trimmed) {
      setDraft(value);
      return;
    }
    await onCommit(trimmed);
  };

  return (
    <input
      type="text"
      value={draft}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setDraft(value);
          e.currentTarget.blur();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className={`w-full min-w-[110px] px-2 py-1.5 text-xs rounded-md border border-transparent bg-transparent hover:bg-[#f5f0ff] hover:border-[#d4bcff] focus:bg-white focus:outline-2 focus:outline-[#8851e0] transition-colors ${
        bold ? 'font-semibold text-[#342846]' : 'text-[#4b3e60]'
      }`}
    />
  );
};

export const StakeholdersView: React.FC<StakeholdersViewProps> = ({
  loading,
  stakeholders,
  onCreateStakeholder,
  onUpdateStakeholder,
  onDeleteStakeholder,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onCreateStakeholder({ name, role, department, email, phone, notes });
      setName('');
      setRole('');
      setDepartment('');
      setEmail('');
      setPhone('');
      setNotes('');
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleFieldCommit = async (
    row: Stakeholder,
    field: keyof StakeholderInput,
    nextVal: string
  ) => {
    await onUpdateStakeholder(row.id, {
      name: field === 'name' ? nextVal : row.name,
      role: field === 'role' ? nextVal : row.role,
      department: field === 'department' ? nextVal : row.department,
      email: field === 'email' ? nextVal : row.email,
      phone: field === 'phone' ? nextVal : row.phone,
      notes: field === 'notes' ? nextVal : row.notes,
    });
  };

  if (loading) {
    return <div className="cmd-card p-6 h-56 animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.45px] text-[#6031c2]">
            Executive Office
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#271c3b]">
            Stakeholders
          </h2>
          <p className="mt-1 text-xs text-[#655b76]">
            Click any field to edit inline. Press Enter or click outside to save; press Esc to cancel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg shadow-[0_4px_12px_#6733d422] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Stakeholder</span>
        </button>
      </div>

      <section className="cmd-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e9e3f3] flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-[#271c3b]">
              Executive &amp; Partner Directory
            </h3>
            <p className="text-[11px] text-[#655b76]">
              {stakeholders.length} stakeholder{stakeholders.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {stakeholders.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#655b76]">
            <p className="font-semibold text-[#271c3b] mb-1">No stakeholders recorded yet</p>
            <p>Select Add Stakeholder to start building your executive contact directory.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[#faf7ff] border-b border-[#e9e3f3] text-[10px] uppercase tracking-wider font-semibold text-[#695e7b]">
                  <th className="py-2.5 px-4 w-10">No.</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Designation</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Notes</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0ebf8]">
                {stakeholders.map((s, idx) => (
                  <tr key={s.id} className="hover:bg-[#faf7ff]/60 transition-colors">
                    <td className="py-2 px-4 text-xs font-mono text-[#655b76]">{idx + 1}</td>
                    <td className="py-1.5 px-2">
                      <EditableCell
                        bold
                        value={s.name}
                        maxLength={LIMITS.STAKEHOLDER_NAME_MAX}
                        placeholder="Add name"
                        onCommit={(val) => handleFieldCommit(s, 'name', val)}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <EditableCell
                        value={s.role}
                        maxLength={LIMITS.STAKEHOLDER_ROLE_MAX}
                        placeholder="Add designation"
                        onCommit={(val) => handleFieldCommit(s, 'role', val)}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <EditableCell
                        value={s.department}
                        maxLength={LIMITS.DEPARTMENT_MAX}
                        placeholder="Add department"
                        onCommit={(val) => handleFieldCommit(s, 'department', val)}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <EditableCell
                        value={s.email}
                        maxLength={LIMITS.EMAIL_MAX}
                        placeholder="Add email"
                        onCommit={(val) => handleFieldCommit(s, 'email', val)}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <EditableCell
                        value={s.phone}
                        maxLength={LIMITS.STAKEHOLDER_PHONE_MAX}
                        placeholder="Add phone"
                        onCommit={(val) => handleFieldCommit(s, 'phone', val)}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <EditableCell
                        value={s.notes}
                        maxLength={LIMITS.ACTION_DESC_MAX}
                        placeholder="Add notes"
                        onCommit={(val) => handleFieldCommit(s, 'notes', val)}
                      />
                    </td>
                    <td className="py-2 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteStakeholder(s.id)}
                        aria-label={`Remove ${s.name}`}
                        className="p-1.5 text-[#655b76] hover:text-[#892154] hover:bg-[#ffd9ec]/40 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Stakeholder Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="cmd-card w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#271c3b]">Add Stakeholder</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#655b76] hover:text-[#271c3b] rounded-lg hover:bg-[#f6f1ff] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.STAKEHOLDER_NAME_MAX}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Designation / Title
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.STAKEHOLDER_ROLE_MAX}
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.DEPARTMENT_MAX}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    maxLength={LIMITS.EMAIL_MAX}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Phone
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.STAKEHOLDER_PHONE_MAX}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#655b76] mb-1.5">Notes</label>
                <textarea
                  rows={2}
                  maxLength={LIMITS.ACTION_DESC_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                />
              </div>

              <div className="pt-2 border-t border-[#e9e3f3] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] hover:bg-[#f6f1ff] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Stakeholder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
