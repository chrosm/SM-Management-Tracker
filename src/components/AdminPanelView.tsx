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
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-slate-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Admin Permission &amp; Assignment Panel
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Manage Admin, C-Team, and Manager roles, confidential note access, direct report assignments, and bulk spreadsheet imports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenBulkUserImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>Bulk Import Users</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistoricalImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
            <span>Import Historical Meetings &amp; Tasks</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {/* Directory Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, department..."
            aria-label="Search directory users"
            className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['All', ...USER_ROLES] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === r
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Member</th>
                <th className="py-3 px-4 whitespace-nowrap">Role</th>
                <th className="py-3 px-4 whitespace-nowrap">Department</th>
                <th className="py-3 px-4 whitespace-nowrap">Create Mtgs</th>
                <th className="py-3 px-4 whitespace-nowrap">C-Team Confidential</th>
                <th className="py-3 px-4 whitespace-nowrap">Direct Reports</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((u) => {
                const isSelf = u.email.toLowerCase() === currentUserEmail.toLowerCase();
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-semibold shrink-0"
                          style={{ backgroundColor: u.avatarColor || '#1E293B' }}
                        >
                          {getInitials(u.fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">{u.fullName}</p>
                          <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {u.role}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {u.department || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span className={u.canCreateMeetings ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                        {u.canCreateMeetings ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span className={u.canViewCTeamConfidential ? 'text-blue-700 font-medium' : 'text-slate-400'}>
                        {u.canViewCTeamConfidential ? 'Authorized' : 'No'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 font-mono tabular-nums">
                      {u.assignedDirectReports.length > 0 ? `${u.assignedDirectReports.length} assigned` : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          aria-label={`Edit ${u.fullName}`}
                          className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => onDeleteUser(u.id)}
                            aria-label={`Remove ${u.fullName}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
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
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingMember ? 'Edit User & Permissions' : 'Add Directory User'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="border border-red-200 bg-red-50 rounded-lg px-3.5 py-2.5 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingMember)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Role</label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const next = e.target.value as UserRole;
                      setRole(next);
                      if (next === 'Admin' || next === 'C-Team') {
                        setCanViewCTeamConfidential(true);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    {USER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Designation</label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canCreateMeetings}
                    onChange={(e) => setCanCreateMeetings(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Can Create &amp; Schedule Meetings</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canViewCTeamConfidential}
                    onChange={(e) => setCanViewCTeamConfidential(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Can View C-Team Confidential Notes</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Assigned Direct Reports (comma-separated emails)
                </label>
                <input
                  type="text"
                  value={reportsText}
                  onChange={(e) => setReportsText(e.target.value)}
                  placeholder="e.g. marcus.chen@studymedic.com, priya.patel@studymedic.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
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
