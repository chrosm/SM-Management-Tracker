import React, { useMemo, useState } from 'react';
import { Edit3, FileSpreadsheet, Plus, Search, Shield, Trash2, Upload, X } from 'lucide-react';
import { AdminUserUpdate } from '../lib/firestoreService';
import {
  DirectoryUser,
  LIMITS,
  USER_ROLES,
  UserRole,
} from '../types/meeting';
import { getInitials } from './MyProfileModal';

interface AdminPanelViewProps {
  directoryUsers: DirectoryUser[];
  currentUserEmail: string;
  onUpsertUser: (input: AdminUserUpdate, existing?: DirectoryUser | null) => Promise<void>;
  onDeleteUser: (memberId: string) => Promise<void>;
  onOpenBulkUserImport: () => void;
  onOpenHistoricalImport: () => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  directoryUsers,
  currentUserEmail,
  onUpsertUser,
  onDeleteUser,
  onOpenBulkUserImport,
  onOpenHistoricalImport,
}) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | UserRole>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<DirectoryUser | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Manager');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [canCreateMeetings, setCanCreateMeetings] = useState(true);
  const [canViewCTeamConfidential, setCanViewCTeamConfidential] = useState(false);
  const [reportsText, setReportsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return directoryUsers
      .filter((u) => {
        if (roleFilter !== 'All' && u.role !== roleFilter) return false;
        if (q) {
          const hay = `${u.fullName} ${u.email} ${u.department} ${u.designation}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [directoryUsers, search, roleFilter]);

  const openCreateModal = () => {
    setEditingMember(null);
    setFullName('');
    setEmail('');
    setRole('Manager');
    setDepartment('');
    setDesignation('');
    setCanCreateMeetings(true);
    setCanViewCTeamConfidential(false);
    setReportsText('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: DirectoryUser) => {
    setEditingMember(u);
    setFullName(u.fullName);
    setEmail(u.email);
    setRole(u.role);
    setDepartment(u.department);
    setDesignation(u.designation);
    setCanCreateMeetings(u.canCreateMeetings);
    setCanViewCTeamConfidential(u.canViewCTeamConfidential);
    setReportsText(u.assignedDirectReports.join(', '));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !LIMITS.EMAIL_PATTERN.test(email.trim())) {
      setFormError('Valid Full Name and Email are required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const assignedDirectReports = reportsText
        .split(/[,;\n]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => LIMITS.EMAIL_PATTERN.test(s));
      await onUpsertUser(
        {
          fullName,
          email,
          role,
          department,
          designation,
          canCreateMeetings,
          canViewCTeamConfidential,
          assignedDirectReports,
        },
        editingMember
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save user permissions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Admin Action Banner */}
      <div className="cmd-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#6936dc]" />
            <h2 className="text-base font-bold text-[#271c3b]">
              Admin Permission &amp; Assignment Panel
            </h2>
          </div>
          <p className="text-xs text-[#655b76]">
            Manage Admin, C-Team, and Manager roles, confidential note access, direct report assignments, and bulk spreadsheet imports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenBulkUserImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5b2cd1] bg-[#f0eaff] hover:bg-[#e5d9fa] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Import Users</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistoricalImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5b2cd1] bg-[#f0eaff] hover:bg-[#e5d9fa] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import Historical Meetings &amp; Tasks</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {/* Directory Filter Toolbar */}
      <div className="cmd-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#7c7192] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, department..."
            aria-label="Search directory users"
            className="w-full pl-9 pr-3 py-2 text-xs font-medium text-[#271c3b] bg-[#f8f5ff] border border-[#e5d9fa] rounded-xl focus:outline-2 focus:outline-[#8851e0] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#f6f1ff] rounded-xl">
          {(['All', ...USER_ROLES] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === r
                  ? 'bg-white text-[#271c3b] shadow-xs'
                  : 'text-[#655b76] hover:text-[#271c3b]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Table */}
      <div className="cmd-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e9e3f3] bg-[#faf7ff] text-[11px] font-bold uppercase tracking-wider text-[#6e6088]">
                <th className="py-3 px-5">Member</th>
                <th className="py-3 px-4 whitespace-nowrap">Role</th>
                <th className="py-3 px-4 whitespace-nowrap">Department</th>
                <th className="py-3 px-4 whitespace-nowrap">Create Mtgs</th>
                <th className="py-3 px-4 whitespace-nowrap">C-Team Confidential</th>
                <th className="py-3 px-4 whitespace-nowrap">Direct Reports</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0eaf9] text-sm">
              {filtered.map((u) => {
                const isSelf = u.email.toLowerCase() === currentUserEmail.toLowerCase();
                return (
                  <tr key={u.id} className="hover:bg-[#faf7ff] transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                          style={{ backgroundColor: u.avatarColor || '#6936dc' }}
                        >
                          {getInitials(u.fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#271c3b] truncate">{u.fullName}</p>
                          <p className="text-xs text-[#655b76] truncate">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-bold text-[#271c3b] whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-full bg-[#f0eaff] text-[#5b2cd1]">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#655b76]">
                      {u.department || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span className={u.canCreateMeetings ? 'text-[#11654c] font-semibold' : 'text-[#9e93b3]'}>
                        {u.canCreateMeetings ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span className={u.canViewCTeamConfidential ? 'text-[#5b2cd1] font-semibold' : 'text-[#9e93b3]'}>
                        {u.canViewCTeamConfidential ? 'Authorized' : 'No'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#655b76] font-mono tabular-nums">
                      {u.assignedDirectReports.length > 0 ? `${u.assignedDirectReports.length} assigned` : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          aria-label={`Edit ${u.fullName}`}
                          className="p-1.5 text-[#655b76] hover:text-[#271c3b] hover:bg-[#f0eaff] rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => onDeleteUser(u.id)}
                            aria-label={`Remove ${u.fullName}`}
                            className="p-1.5 text-[#655b76] hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Directory User Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#e9e3f3] rounded-[20px] shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#271c3b]">
                {editingMember ? 'Edit User & Permissions' : 'Add Directory User'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center text-[#655b76] hover:text-[#271c3b] rounded-lg bg-[#f6f1ff] hover:bg-[#e5d9fa] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="border border-rose-200 bg-rose-50 rounded-xl px-3.5 py-2.5 text-xs text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 text-sm text-[#271c3b] border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">Email</label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingMember)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm text-[#271c3b] border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0] disabled:bg-[#faf7ff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">Role</label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const next = e.target.value as UserRole;
                      setRole(next);
                      if (next === 'Admin' || next === 'C-Team') {
                        setCanViewCTeamConfidential(true);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm text-[#271c3b] border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
                  >
                    {USER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">Department</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm text-[#271c3b] border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">Designation</label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-sm text-[#271c3b] border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#271c3b] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canCreateMeetings}
                    onChange={(e) => setCanCreateMeetings(e.target.checked)}
                    className="rounded border-[#d9ceee] accent-[#6936dc]"
                  />
                  <span>Can Create &amp; Schedule Meetings</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#271c3b] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canViewCTeamConfidential}
                    onChange={(e) => setCanViewCTeamConfidential(e.target.checked)}
                    className="rounded border-[#d9ceee] accent-[#6936dc]"
                  />
                  <span>Can View C-Team Confidential Notes</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                  Assigned Direct Reports (comma-separated emails)
                </label>
                <input
                  type="text"
                  value={reportsText}
                  onChange={(e) => setReportsText(e.target.value)}
                  placeholder="e.g. lead@studymedic.com, manager@studymedic.com"
                  className="w-full px-3 py-2 text-sm text-[#271c3b] border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
                />
              </div>

              <div className="pt-3 border-t border-[#e9e3f3] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#5b4c72] bg-[#f6f1ff] hover:bg-[#e5d9fa] rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
