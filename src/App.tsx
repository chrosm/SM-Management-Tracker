import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Columns3,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Shield,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ActionItemModal } from './components/ActionItemModal';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthGate } from './components/AuthGate';
import { BulkUserImportModal } from './components/BulkUserImportModal';
import { CollectiveBoardView } from './components/CollectiveBoardView';
import { DecisionsView } from './components/DecisionsView';
import { HistoricalImportModal } from './components/HistoricalImportModal';
import { MeetingDetailDrawer } from './components/MeetingDetailDrawer';
import { MeetingModal } from './components/MeetingModal';
import { MeetingsView } from './components/MeetingsView';
import { getInitials, MyProfileModal } from './components/MyProfileModal';
import { OverviewView } from './components/OverviewView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { auth, db, handleFirestoreError, OperationType, signOutUser } from './lib/firebase';
import {
  ActionItemInput,
  addTaskCommentAndNotify,
  BOOTSTRAPPED_ADMIN_EMAIL,
  bulkUpsertDirectoryUsers,
  createActionItem,
  createDecision,
  createMeeting,
  DecisionInput,
  deleteActionItem,
  deleteDecision,
  deleteDirectoryUser,
  deleteMeetingWithLinks,
  ensureDirectoryUser,
  ensureUserProfile,
  importHistoricalMeetingsAndTasks,
  markAllNotificationsRead,
  markNotificationRead,
  MeetingInput,
  seedDemoWorkspace,
  updateActionItemDetails,
  updateActionItemStatus,
  updateActionItemTags,
  updateMeetingDetails,
  updateMeetingNotes,
  updateMeetingStatus,
  updateMyProfile,
  upsertDirectoryUserAsAdmin,
} from './lib/firestoreService';
import {
  ActionItem,
  ActionStatus,
  AppNotification,
  Decision,
  DirectoryUser,
  Meeting,
  MeetingStatus,
  normalizeActionStatus,
  UserProfile,
  UserRole,
  WorkspaceTab,
} from './types/meeting';

function mergeDocsById<T extends { id: string }>(buckets: Record<string, T[]>): T[] {
  const map = new Map<string, T>();
  for (const list of Object.values(buckets)) {
    for (const item of list) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [currentDirUser, setCurrentDirUser] = useState<DirectoryUser | null>(null);
  const [directoryReady, setDirectoryReady] = useState(false);

  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Drawers & Modals
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [editingAction, setEditingAction] = useState<ActionItem | null>(null);
  const [myProfileModalOpen, setMyProfileModalOpen] = useState(false);
  const [bulkUserModalOpen, setBulkUserModalOpen] = useState(false);
  const [historicalModalOpen, setHistoricalModalOpen] = useState(false);

  // Top Bar Menus
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifPopoverOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setCurrentDirUser(null);
        setDirectoryReady(false);
        setDirectoryUsers([]);
        setMeetings([]);
        setActionItems([]);
        setDecisions([]);
        setNotifications([]);
        setSelectedMeetingId(null);
        setSelectedTaskId(null);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const userEmail = (user?.email || '').trim().toLowerCase();

  // Step 1: Ensure user profile & directory record exist BEFORE attaching Firestore listeners
  useEffect(() => {
    if (!authReady || !uid || !user) return;
    let active = true;
    setDirectoryReady(false);
    setDataLoading(true);

    Promise.all([ensureUserProfile(user), ensureDirectoryUser(user)])
      .then(([prof, dirUser]) => {
        if (!active) return;
        setProfile(prof);
        setCurrentDirUser(dirUser);
        setDirectoryReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setErrorBanner(err instanceof Error ? err.message : 'Unable to initialize workspace account.');
        setDataLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authReady, uid, user]);

  // Derived effective role (from live directory record if synced, else initial dir record)
  const liveDirUser = useMemo(() => {
    return (
      directoryUsers.find((d) => d.email.toLowerCase() === userEmail) ||
      currentDirUser
    );
  }, [directoryUsers, userEmail, currentDirUser]);

  const effectiveRole: UserRole =
    userEmail === BOOTSTRAPPED_ADMIN_EMAIL
      ? 'Admin'
      : liveDirUser?.role || 'Manager';

  const canCreateMeetings =
    effectiveRole === 'Admin' || (liveDirUser?.canCreateMeetings ?? true);

  const canViewCTeamConfidential =
    effectiveRole === 'Admin' || (liveDirUser?.canViewCTeamConfidential ?? false);

  // Step 2: Attach role-aware bounded Firestore listeners
  useEffect(() => {
    if (!directoryReady || !uid || !userEmail) return;
    let active = true;
    const unsubs: Array<() => void> = [];

    const dirQ = query(collection(db, 'directoryUsers'), limit(100));
    unsubs.push(
      onSnapshot(
        dirQ,
        (snap) => {
          if (!active) return;
          setDirectoryUsers(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DirectoryUser, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'directoryUsers')
      )
    );

    const normalizeMeeting = (id: string, data: Omit<Meeting, 'id'>): Meeting => ({
      id,
      ...data,
      tier: data.tier || 'Leadership & Managers',
      assignedEmails: data.assignedEmails || [],
      ownerEmail: data.ownerEmail || userEmail,
    });

    const normalizeAction = (id: string, data: Omit<ActionItem, 'id'>): ActionItem => ({
      id,
      ...data,
      tier: data.tier || 'Leadership & Managers',
      description: data.description || '',
      ownerEmail: data.ownerEmail || '',
      assignedEmails: data.assignedEmails || [],
      taggedEmails: data.taggedEmails || [],
      isCollective: data.isCollective ?? false,
      status: normalizeActionStatus(data.status),
    });

    const normalizeDecision = (id: string, data: Omit<Decision, 'id'>): Decision => ({
      id,
      ...data,
      assignedEmails: data.assignedEmails || [],
    });

    if (effectiveRole === 'Admin') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'meetings'), limit(100)),
          (snap) => {
            if (!active) return;
            setMeetings(snap.docs.map((d) => normalizeMeeting(d.id, d.data() as Omit<Meeting, 'id'>)));
            setDataLoading(false);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'meetings')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'actionItems'), limit(100)),
          (snap) => {
            if (!active) return;
            setActionItems(snap.docs.map((d) => normalizeAction(d.id, d.data() as Omit<ActionItem, 'id'>)));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'actionItems')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'decisions'), limit(100)),
          (snap) => {
            if (!active) return;
            setDecisions(snap.docs.map((d) => normalizeDecision(d.id, d.data() as Omit<Decision, 'id'>)));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'decisions')
        )
      );
    } else {
      // Role-scoped merged queries for C-Team & Manager
      const meetingBuckets: Record<string, Meeting[]> = {};
      const actionBuckets: Record<string, ActionItem[]> = {};
      const decisionBuckets: Record<string, Decision[]> = {};

      const addMeetingListener = (key: string, q: ReturnType<typeof query>) => {
        unsubs.push(
          onSnapshot(
            q,
            (snap) => {
              if (!active) return;
              meetingBuckets[key] = snap.docs.map((d) =>
                normalizeMeeting(d.id, d.data() as Omit<Meeting, 'id'>)
              );
              setMeetings(mergeDocsById(meetingBuckets));
              setDataLoading(false);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'meetings')
          )
        );
      };

      addMeetingListener('owned', query(collection(db, 'meetings'), where('ownerId', '==', uid), limit(100)));
      addMeetingListener(
        'assigned',
        query(collection(db, 'meetings'), where('assignedEmails', 'array-contains', userEmail), limit(100))
      );
      if (effectiveRole === 'C-Team') {
        addMeetingListener(
          'cteam',
          query(collection(db, 'meetings'), where('tier', '==', 'C-Team Executive'), limit(100))
        );
      }

      const addActionListener = (key: string, q: ReturnType<typeof query>) => {
        unsubs.push(
          onSnapshot(
            q,
            (snap) => {
              if (!active) return;
              actionBuckets[key] = snap.docs.map((d) =>
                normalizeAction(d.id, d.data() as Omit<ActionItem, 'id'>)
              );
              setActionItems(mergeDocsById(actionBuckets));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'actionItems')
          )
        );
      };

      addActionListener('owned', query(collection(db, 'actionItems'), where('ownerId', '==', uid), limit(100)));
      addActionListener(
        'assigned',
        query(collection(db, 'actionItems'), where('assignedEmails', 'array-contains', userEmail), limit(100))
      );
      addActionListener(
        'tagged',
        query(collection(db, 'actionItems'), where('taggedEmails', 'array-contains', userEmail), limit(100))
      );

      const addDecisionListener = (key: string, q: ReturnType<typeof query>) => {
        unsubs.push(
          onSnapshot(
            q,
            (snap) => {
              if (!active) return;
              decisionBuckets[key] = snap.docs.map((d) =>
                normalizeDecision(d.id, d.data() as Omit<Decision, 'id'>)
              );
              setDecisions(mergeDocsById(decisionBuckets));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'decisions')
          )
        );
      };

      addDecisionListener('owned', query(collection(db, 'decisions'), where('ownerId', '==', uid), limit(100)));
      addDecisionListener(
        'assigned',
        query(collection(db, 'decisions'), where('assignedEmails', 'array-contains', userEmail), limit(100))
      );
    }

    // Notifications listener for current verified user email
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientEmail', '==', userEmail), limit(50)),
        (snap) => {
          if (!active) return;
          const rows = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
            .sort((a, b) => {
              const ta = a.createdAt?.toMillis() ?? 0;
              const tb = b.createdAt?.toMillis() ?? 0;
              return tb - ta;
            });
          setNotifications(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    return () => {
      active = false;
      for (const u of unsubs) u();
    };
  }, [directoryReady, uid, userEmail, effectiveRole]);

  const selectedMeeting = useMemo(
    () => meetings.find((m) => m.id === selectedMeetingId) ?? null,
    [meetings, selectedMeetingId]
  );

  const selectedTask = useMemo(
    () => actionItems.find((a) => a.id === selectedTaskId) ?? null,
    [actionItems, selectedTaskId]
  );

  const openActionsCount = useMemo(
    () => actionItems.filter((a) => a.status !== 'Completed').length,
    [actionItems]
  );

  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  if (!authReady || !user) {
    return <AuthGate loading={!authReady} />;
  }

  const activeUid = user.uid;
  const userDisplayName =
    liveDirUser?.fullName || profile?.displayName || user.displayName || 'Workspace Member';

  const notifySuccess = (msg: string) => {
    setSuccessBanner(msg);
    window.setTimeout(() => setSuccessBanner(null), 4000);
  };

  const handleSeedDemo = async () => {
    if (!uid || profile?.seededDemo) return;
    setSeeding(true);
    setErrorBanner(null);
    try {
      await seedDemoWorkspace(uid, userEmail, userDisplayName);
      setProfile((prev) => (prev ? { ...prev, seededDemo: true } : prev));
      notifySuccess('Sample workspace data loaded.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load sample workspace.');
    } finally {
      setSeeding(false);
    }
  };

  const handleMeetingSubmit = async (input: MeetingInput) => {
    if (!uid) return;
    if (editingMeeting) {
      await updateMeetingDetails(editingMeeting.id, input);
    } else {
      const newId = await createMeeting(uid, userEmail, input);
      setSelectedMeetingId(newId);
    }
  };

  const handleActionSubmit = async (input: ActionItemInput) => {
    if (!uid) return;
    if (editingAction) {
      await updateActionItemDetails(editingAction.id, input);
    } else {
      await createActionItem(uid, input);
    }
  };

  const handleOpenMeetingById = (meetingId: string) => {
    const found = meetings.find((m) => m.id === meetingId);
    if (found) {
      setSelectedMeetingId(found.id);
    }
  };

  const handleNotificationClick = async (notif: AppNotification) => {
    setNotifPopoverOpen(false);
    if (!notif.read) {
      await markNotificationRead(notif.id);
    }
    const targetTask = actionItems.find((a) => a.id === notif.taskId);
    if (targetTask) {
      setActiveTab('collective');
      setSelectedTaskId(targetTask.id);
    }
  };

  const tabMeta: Record<WorkspaceTab, { label: string; subtitle: string }> = {
    overview: { label: 'Overview', subtitle: 'Schedule, weekly load, and priority collective tasks' },
    meetings: { label: 'Meetings', subtitle: 'Directory of scheduled and completed sessions with Calendar sync' },
    collective: { label: 'Collective Board', subtitle: 'Shared Kanban board and list view with @mentions and threaded comments' },
    decisions: { label: 'Decisions', subtitle: 'Searchable log of recorded team decisions' },
    admin: { label: 'Admin Panel', subtitle: 'Role-based permissions, direct reports, and bulk Excel/CSV imports' },
  };

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'meetings', label: 'Meetings', icon: CalendarDays, count: meetings.length },
    { id: 'collective', label: 'Collective Board', icon: Columns3, count: openActionsCount },
    { id: 'decisions', label: 'Decisions', icon: FileCheck2, count: decisions.length },
    ...(effectiveRole === 'Admin'
      ? [{ id: 'admin' as WorkspaceTab, label: 'Admin Panel', icon: Shield, count: directoryUsers.length }]
      : []),
  ];

  const handleNavClick = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (272px Desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[272px] bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-2">
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('overview');
              }}
              className="font-display text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              StudyMEDIC Management Tracker
            </a>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="p-1.5 text-slate-400 hover:text-slate-700 lg:hidden cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Workspace navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono tabular-nums text-xs ${
                        isActive ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Role Summary Footer */}
        <div className="p-4 border-t border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Access Role</span>
            <span className="font-semibold text-slate-900">{effectiveRole}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Confidential Notes</span>
            <span className={canViewCTeamConfidential ? 'text-blue-700 font-medium' : 'text-slate-400'}>
              {canViewCTeamConfidential ? 'Authorized' : 'Restricted'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="p-2 -ml-2 text-slate-600 hover:text-slate-900 lg:hidden cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm whitespace-nowrap shrink-0">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900">
                {tabMeta[activeTab].label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {canCreateMeetings && (
              <button
                type="button"
                onClick={() => {
                  setEditingMeeting(null);
                  setMeetingModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Log Meeting</span>
              </button>
            )}

            {/* Top-Bar Notifications Bell for @Tagged Users */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifPopoverOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-blue-600 text-white font-mono tabular-nums text-[10px] font-semibold rounded-full flex items-center justify-center">
                    {unreadNotifsCount}
                  </span>
                )}
              </button>

              {notifPopoverOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      @Mention Alerts ({unreadNotifsCount} unread)
                    </span>
                    {unreadNotifsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead(notifications)}
                        className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No @mention notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                            !n.read ? 'bg-blue-50/40' : 'bg-white'
                          }`}
                        >
                          <p className="text-xs font-medium text-slate-900">{n.taskTitle}</p>
                          <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Top-Bar User Menu (My Profile + Sign Out) */}
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setNotifPopoverOpen(false);
                }}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-semibold shrink-0"
                  style={{ backgroundColor: liveDirUser?.avatarColor || '#1E293B' }}
                >
                  {getInitials(userDisplayName)}
                </div>
                <span className="hidden md:inline text-xs font-medium text-slate-800 max-w-[140px] truncate">
                  {userDisplayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900 truncate">{userDisplayName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{userEmail}</p>
                    <p className="mt-1 text-[11px] font-medium text-blue-700">Role: {effectiveRole}</p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setMyProfileModalOpen(true);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <UserIcon className="w-3.5 h-3.5 text-slate-500" />
                      <span>My Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => signOutUser()}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-7xl w-full mx-auto">
          <div className="mb-6">
            <p className="text-xs text-slate-500">{tabMeta[activeTab].subtitle}</p>
          </div>

          {errorBanner && (
            <div className="mb-6 border border-red-200 bg-red-50 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-red-700">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="font-medium underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {successBanner && (
            <div className="mb-6 border border-emerald-200 bg-emerald-50 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-emerald-800">
              <span>{successBanner}</span>
              <button
                type="button"
                onClick={() => setSuccessBanner(null)}
                className="font-medium underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              loading={dataLoading}
              meetings={meetings}
              actionItems={actionItems}
              decisions={decisions}
              seededDemo={Boolean(profile?.seededDemo)}
              seeding={seeding}
              canCreateMeetings={canCreateMeetings}
              onSeedDemo={handleSeedDemo}
              onOpenNewMeeting={() => {
                setEditingMeeting(null);
                setMeetingModalOpen(true);
              }}
              onSelectMeeting={(m) => setSelectedMeetingId(m.id)}
              onToggleActionStatus={async (item, nextStatus) => {
                await updateActionItemStatus(item.id, nextStatus, {
                  uid: activeUid,
                  name: userDisplayName,
                  email: userEmail,
                  role: effectiveRole,
                  prevStatus: item.status,
                });
              }}
              onSelectTask={(task) => setSelectedTaskId(task.id)}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'meetings' && (
            <MeetingsView
              loading={dataLoading}
              meetings={meetings}
              canCreateMeetings={canCreateMeetings}
              onSelectMeeting={(m) => setSelectedMeetingId(m.id)}
              onOpenNewMeeting={() => {
                setEditingMeeting(null);
                setMeetingModalOpen(true);
              }}
              onOpenHistoricalImport={() => setHistoricalModalOpen(true)}
            />
          )}

          {activeTab === 'collective' && (
            <CollectiveBoardView
              loading={dataLoading}
              actionItems={actionItems}
              directoryUsers={directoryUsers}
              onSelectTask={(task) => setSelectedTaskId(task.id)}
              onMoveTaskStage={async (task, nextStatus) => {
                await updateActionItemStatus(task.id, nextStatus, {
                  uid: activeUid,
                  name: userDisplayName,
                  email: userEmail,
                  role: effectiveRole,
                  prevStatus: task.status,
                });
              }}
              onOpenNewTask={() => {
                setEditingAction(null);
                setActionModalOpen(true);
              }}
              onEditTask={(item) => {
                setEditingAction(item);
                setActionModalOpen(true);
              }}
              onDeleteTask={async (id) => {
                await deleteActionItem(id);
              }}
              onOpenMeetingById={handleOpenMeetingById}
            />
          )}

          {activeTab === 'decisions' && (
            <DecisionsView
              loading={dataLoading}
              decisions={decisions}
              onDeleteDecision={async (id) => {
                await deleteDecision(id);
              }}
              onOpenMeetingById={handleOpenMeetingById}
            />
          )}

          {activeTab === 'admin' && effectiveRole === 'Admin' && (
            <AdminPanelView
              directoryUsers={directoryUsers}
              currentUserEmail={userEmail}
              onUpsertUser={async (input, existing) => {
                await upsertDirectoryUserAsAdmin(input, existing);
                notifySuccess(`Saved permissions for ${input.fullName}.`);
              }}
              onDeleteUser={async (memberId) => {
                await deleteDirectoryUser(memberId);
              }}
              onOpenBulkUserImport={() => setBulkUserModalOpen(true)}
              onOpenHistoricalImport={() => setHistoricalModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Meeting Detail Drawer */}
      <MeetingDetailDrawer
        meeting={selectedMeeting}
        actionItems={actionItems}
        decisions={decisions}
        userName={userDisplayName}
        userEmail={userEmail}
        canViewCTeamConfidential={canViewCTeamConfidential}
        onClose={() => setSelectedMeetingId(null)}
        onEditMeeting={(m) => {
          setEditingMeeting(m);
          setMeetingModalOpen(true);
        }}
        onDeleteMeeting={async (m, linkedDecs, linkedActs) => {
          await deleteMeetingWithLinks(m.id, linkedDecs, linkedActs);
          setSelectedMeetingId(null);
        }}
        onSaveNotes={async (id, agenda, notes) => {
          await updateMeetingNotes(id, agenda, notes);
        }}
        onUpdateStatus={async (id: string, status: MeetingStatus, actualDurationSecs: number) => {
          await updateMeetingStatus(id, status, actualDurationSecs);
        }}
        onCreateActionItem={async (input: ActionItemInput) => {
          if (!uid) return;
          await createActionItem(uid, input);
        }}
        onToggleActionStatus={async (id: string, nextStatus: ActionStatus, prevStatus: ActionStatus) => {
          await updateActionItemStatus(id, nextStatus, {
            uid: activeUid,
            name: userDisplayName,
            email: userEmail,
            role: effectiveRole,
            prevStatus,
          });
        }}
        onDeleteActionItem={async (id: string) => {
          await deleteActionItem(id);
        }}
        onCreateDecision={async (input: DecisionInput) => {
          await createDecision(activeUid, input);
        }}
        onDeleteDecision={async (id: string) => {
          await deleteDecision(id);
        }}
      />

      {/* Collective Task Detail Drawer (@Mentions + Threaded Comments) */}
      <TaskDetailDrawer
        task={selectedTask}
        directoryUsers={directoryUsers}
        currentActor={{
          uid: activeUid,
          name: userDisplayName,
          email: userEmail,
          role: effectiveRole,
        }}
        onClose={() => setSelectedTaskId(null)}
        onChangeStatus={async (task, nextStatus) => {
          await updateActionItemStatus(task.id, nextStatus, {
            uid: activeUid,
            name: userDisplayName,
            email: userEmail,
            role: effectiveRole,
            prevStatus: task.status,
          });
        }}
        onUpdateTags={async (task, taggedEmails) => {
          await updateActionItemTags(task, taggedEmails, {
            uid: activeUid,
            name: userDisplayName,
            email: userEmail,
          });
        }}
        onPostComment={async (task, body, mentionedEmails) => {
          await addTaskCommentAndNotify(
            task,
            {
              uid: activeUid,
              name: userDisplayName,
              email: userEmail,
              role: effectiveRole,
            },
            body,
            mentionedEmails
          );
        }}
        onDeleteTask={async (id) => {
          await deleteActionItem(id);
        }}
        onOpenMeetingById={handleOpenMeetingById}
      />

      {/* Create / Edit Meeting Modal */}
      <MeetingModal
        isOpen={meetingModalOpen}
        onClose={() => {
          setMeetingModalOpen(false);
          setEditingMeeting(null);
        }}
        onSubmit={handleMeetingSubmit}
        initialMeeting={editingMeeting}
        defaultDurationMins={profile?.defaultDurationMins ?? 30}
        directoryUsers={directoryUsers}
        currentUserEmail={userEmail}
      />

      {/* Create / Edit Action Task Modal */}
      <ActionItemModal
        isOpen={actionModalOpen}
        onClose={() => {
          setActionModalOpen(false);
          setEditingAction(null);
        }}
        onSubmit={handleActionSubmit}
        meetings={meetings}
        directoryUsers={directoryUsers}
        initialItem={editingAction}
        defaultAssignee={userDisplayName}
        defaultOwnerEmail={userEmail}
      />

      {/* Module 4: My Profile Modal */}
      <MyProfileModal
        isOpen={myProfileModalOpen}
        onClose={() => setMyProfileModalOpen(false)}
        directoryUser={liveDirUser}
        onSave={async (updates) => {
          if (!liveDirUser || !uid) return;
          await updateMyProfile(liveDirUser.id, uid, updates);
          notifySuccess('Profile updated.');
        }}
      />

      {/* Module 2: Bulk User & Access Control Upload Modal */}
      <BulkUserImportModal
        isOpen={bulkUserModalOpen}
        onClose={() => setBulkUserModalOpen(false)}
        onConfirmImport={async (rows) => {
          const count = await bulkUpsertDirectoryUsers(rows);
          notifySuccess(`Imported ${count} directory user${count === 1 ? '' : 's'}.`);
          return count;
        }}
      />

      {/* Module 3: Historical Meetings & Tasks Import Modal */}
      <HistoricalImportModal
        isOpen={historicalModalOpen}
        onClose={() => setHistoricalModalOpen(false)}
        onConfirmImport={async (rows) => {
          if (!uid) return { meetingsCreated: 0, tasksCreated: 0 };
          const res = await importHistoricalMeetingsAndTasks(uid, userEmail, rows, directoryUsers);
          notifySuccess(
            `Imported ${res.meetingsCreated} meeting${res.meetingsCreated === 1 ? '' : 's'} and ${res.tasksCreated} task${res.tasksCreated === 1 ? '' : 's'}.`
          );
          return res;
        }}
      />
    </div>
  );
}
