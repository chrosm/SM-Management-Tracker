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
      className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-profile-title"
    >
      <div className="bg-white border border-[#e9e3f3] rounded-[20px] shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between">
          <h2 id="my-profile-title" className="text-base font-bold text-[#271c3b]">
            My Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 flex items-center justify-center text-[#655b76] hover:text-[#271c3b] rounded-lg bg-[#f6f1ff] hover:bg-[#e5d9fa] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="border border-rose-200 bg-rose-50 rounded-xl px-3.5 py-2.5 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          {/* Avatar Preview & Color Selector */}
          <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-[#e9e3f3]">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-lg shrink-0"
              style={{ backgroundColor: avatarColor }}
            >
              {getInitials(fullName || directoryUser.fullName)}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#655b76]">Avatar Color</p>
              <div className="flex items-center gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Select ${c.label} avatar color`}
                    onClick={() => setAvatarColor(c.hex)}
                    className={`w-6 h-6 rounded-lg transition-transform cursor-pointer ${
                      avatarColor === c.hex ? 'ring-2 ring-offset-2 ring-[#6936dc] scale-105' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
              />
            </div>

            <div>
              <label htmlFor="prof-designation" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Designation / Title
              </label>
              <input
                id="prof-designation"
                type="text"
                maxLength={LIMITS.DESIGNATION_MAX}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g. Academic Operations Lead"
                className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-dept" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Department
              </label>
              <input
                id="prof-dept"
                type="text"
                maxLength={LIMITS.DEPARTMENT_MAX}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Curriculum & Operations"
                className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
              />
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Phone / Slack Handle
              </label>
              <input
                id="prof-phone"
                type="text"
                maxLength={LIMITS.PHONE_SLACK_MAX}
                value={phoneOrSlack}
                onChange={(e) => setPhoneOrSlack(e.target.value)}
                placeholder="e.g. @name or +91 98765 43210"
                className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-email" className="block text-xs font-semibold text-[#655b76] mb-1.5">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              required
              maxLength={LIMITS.EMAIL_MAX}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
            />
          </div>

          {/* Read-Only Role & Assigned Access Permissions */}
          <div className="border border-[#e9e3f3] bg-[#faf7ff] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#271c3b]">
                <Shield className="w-3.5 h-3.5 text-[#6936dc]" />
                <span>Assigned Role &amp; Access Permissions</span>
              </div>
              <span className="text-[11px] text-[#655b76]">Read-only (Admin managed)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white border border-[#e9e3f3] rounded-xl p-2.5">
                <p className="text-[#655b76]">Workspace Role</p>
                <p className="mt-1 font-bold text-[#271c3b]">{directoryUser.role}</p>
              </div>
              <div className="bg-white border border-[#e9e3f3] rounded-xl p-2.5">
                <p className="text-[#655b76]">Create Meetings</p>
                <p className={`mt-1 font-bold ${directoryUser.canCreateMeetings ? 'text-[#11654c]' : 'text-[#655b76]'}`}>
                  {directoryUser.canCreateMeetings ? 'Allowed' : 'Restricted'}
                </p>
              </div>
              <div className="bg-white border border-[#e9e3f3] rounded-xl p-2.5">
                <p className="text-[#655b76]">C-Team Confidential</p>
                <p className={`mt-1 font-bold ${directoryUser.canViewCTeamConfidential ? 'text-[#5b2cd1]' : 'text-[#655b76]'}`}>
                  {directoryUser.canViewCTeamConfidential ? 'Authorized' : 'No Access'}
                </p>
              </div>
            </div>

            {directoryUser.assignedDirectReports.length > 0 && (
              <div className="text-xs text-[#655b76]">
                <span className="font-semibold text-[#271c3b]">Assigned Direct Reports: </span>
                <span>{directoryUser.assignedDirectReports.join(', ')}</span>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#e9e3f3] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#5b4c72] bg-[#f6f1ff] hover:bg-[#e5d9fa] rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] disabled:opacity-60 rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
