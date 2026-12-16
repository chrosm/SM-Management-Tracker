import React, { useEffect, useState } from 'react';
import { Shield, X } from 'lucide-react';
import { MyProfileUpdates } from '../lib/firestoreService';
import { AVATAR_COLORS, DirectoryUser, LIMITS } from '../types/meeting';

interface MyProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  directoryUser: DirectoryUser | null;
  onSave: (updates: MyProfileUpdates) => Promise<void>;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MyProfileModal: React.FC<MyProfileModalProps> = ({
  isOpen,
  onClose,
  directoryUser,
  onSave,
}) => {
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [phoneOrSlack, setPhoneOrSlack] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>(AVATAR_COLORS[0].hex);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !directoryUser) return;
    setError(null);
    setFullName(directoryUser.fullName);
    setDesignation(directoryUser.designation);
    setDepartment(directoryUser.department);
    setEmail(directoryUser.email);
    setPhoneOrSlack(directoryUser.phoneOrSlack);
    setAvatarColor(directoryUser.avatarColor || AVATAR_COLORS[0].hex);
  }, [isOpen, directoryUser]);

  if (!isOpen || !directoryUser) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !LIMITS.EMAIL_PATTERN.test(email.trim())) {
      setError('Please enter your Full Name and a valid Email Address.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        fullName,
        designation,
        department,
        email,
        phoneOrSlack,
        avatarColor,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-profile-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="my-profile-title" className="font-display text-base font-semibold text-slate-900">
            My Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="border border-red-200 bg-red-50 rounded-lg px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Avatar Preview & Color Selector */}
          <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-slate-100">
            <div
              className="w-14 h-14 rounded-xl flex items-center justify-center text-white font-display font-bold text-lg shrink-0"
              style={{ backgroundColor: avatarColor }}
            >
              {getInitials(fullName || directoryUser.fullName)}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-700">Avatar Color</p>
              <div className="flex items-center gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Select ${c.label} avatar color`}
                    onClick={() => setAvatarColor(c.hex)}
                    className={`w-6 h-6 rounded-md transition-transform cursor-pointer ${
                      avatarColor === c.hex ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label htmlFor="prof-designation" className="block text-xs font-medium text-slate-700 mb-1.5">
                Designation / Title
              </label>
              <input
                id="prof-designation"
                type="text"
                maxLength={LIMITS.DESIGNATION_MAX}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g. Academic Operations Lead"
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
                Department
              </label>
              <input
                id="prof-dept"
                type="text"
                maxLength={LIMITS.DEPARTMENT_MAX}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Curriculum & Operations"
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                Phone / Slack Handle
              </label>
              <input
                id="prof-phone"
                type="text"
                maxLength={LIMITS.PHONE_SLACK_MAX}
                value={phoneOrSlack}
                onChange={(e) => setPhoneOrSlack(e.target.value)}
                placeholder="e.g. @elena.vance or +1 555-0192"
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-email" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              required
              maxLength={LIMITS.EMAIL_MAX}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          {/* Read-Only Role & Assigned Access Permissions */}
          <div className="border border-slate-200 bg-slate-50 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Shield className="w-3.5 h-3.5 text-slate-500" />
                <span>Assigned Role &amp; Access Permissions</span>
              </div>
              <span className="text-[11px] text-slate-500">Read-only (Admin managed)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <p className="text-slate-500">Workspace Role</p>
                <p className="mt-1 font-semibold text-slate-900">{directoryUser.role}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <p className="text-slate-500">Create Meetings</p>
                <p className={`mt-1 font-semibold ${directoryUser.canCreateMeetings ? 'text-emerald-700' : 'text-slate-600'}`}>
                  {directoryUser.canCreateMeetings ? 'Allowed' : 'Restricted'}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <p className="text-slate-500">C-Team Confidential</p>
                <p className={`mt-1 font-semibold ${directoryUser.canViewCTeamConfidential ? 'text-blue-700' : 'text-slate-600'}`}>
                  {directoryUser.canViewCTeamConfidential ? 'Authorized' : 'No Access'}
                </p>
              </div>
            </div>

            {directoryUser.assignedDirectReports.length > 0 && (
              <div className="text-xs text-slate-600">
                <span className="font-medium text-slate-700">Assigned Direct Reports: </span>
                <span>{directoryUser.assignedDirectReports.join(', ')}</span>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
