import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bell,
  Calendar,
  CalendarDays,
  ChevronDown,
  Columns3,
  Download,
  FileCheck2,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Shield,
  Sparkles,
  Upload,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { ActionItemModal } from './components/ActionItemModal';
import { AdminPanelView } from './components/AdminPanelView';
import { AiDeskView } from './components/AiDeskView';
import { AuthGate } from './components/AuthGate';
import { BulkUserImportModal } from './components/BulkUserImportModal';
import { CollectiveBoardView } from './components/CollectiveBoardView';
import { DecisionsView } from './components/DecisionsView';
import { ExpensesView } from './components/ExpensesView';
import { HistoricalImportModal } from './components/HistoricalImportModal';
import { MeetingDetailDrawer } from './components/MeetingDetailDrawer';
import { MeetingModal } from './components/MeetingModal';
import { MeetingsView } from './components/MeetingsView';
import { getInitials, MyProfileModal } from './components/MyProfileModal';
import { OverviewView } from './components/OverviewView';
import { StakeholdersView } from './components/StakeholdersView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { YearCalendarView } from './components/YearCalendarView';
import { getTodayISO } from './lib/dateUtils';
import { auth, db, handleFirestoreError, OperationType, signOutUser } from './lib/firebase';
import {
  ActionItemInput,
  addTaskCommentAndNotify,
  BOOTSTRAPPED_ADMIN_EMAIL,
  bulkUpsertDirectoryUsers,
  createActionItem,
  createCalendarEvent,
  createDecision,
  createDepartmentPulse,
  createExpenseItem,
  createMeeting,
  createStakeholder,
  DecisionInput,
  deleteActionItem,
  deleteCalendarEvent,
  deleteDecision,
  deleteDepartmentPulse,
  deleteDirectoryUser,
  deleteExpenseItem,
  deleteMeetingWithLinks,
  deleteStakeholder,
  ensureDirectoryUser,
  ensureUserProfile,
  importHistoricalMeetingsAndTasks,
  markAllNotificationsRead,
  markNotificationRead,
  MeetingInput,
  restoreWorkspaceBackup,
  updateActionItemDetails,
  updateActionItemFollowupDates,
  updateActionItemStatus,
  updateActionItemTags,
  updateCalendarEvent,
  updateDepartmentPulse,
  updateExpenseItem,
  updateMeetingDetails,
  updateMeetingNotes,
  updateMeetingStatus,
  updateMeetingWordAttachment,
  updateMyProfile,
  updateStakeholder,
  upsertDirectoryUserAsAdmin,
  WorkspaceBackupPayload,
} from './lib/firestoreService';
import { deleteWordFile, getWordFileDataUrl } from './lib/wordStore';
import {
  ActionItem,
  ActionStatus,
  AppNotification,
  CalendarEvent,
  Decision,
  DepartmentPulse,
  DirectoryUser,
  ExpenseItem,
  Meeting,
  MeetingStatus,
  normalizeActionStatus,
  Stakeholder,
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
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [departmentPulse, setDepartmentPulse] = useState<DepartmentPulse[]>([]);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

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

  // Workspace Backup Restore Confirmation Modal State
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    payload: WorkspaceBackupPayload;
  } | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  // Top Bar Menus
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const [searchPopoverOpen, setSearchPopoverOpen] = useState(false);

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
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchPopoverOpen(false);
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
        setCalendarEvents([]);
        setExpenses([]);
        setDepartmentPulse([]);
        setStakeholders([]);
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

    unsubs.push(
      onSnapshot(
        query(collection(db, 'directoryUsers'), limit(100)),
        (snap) => {
          if (!active) return;
          setDirectoryUsers(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DirectoryUser, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'directoryUsers')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'departmentPulse'), limit(100)),
        (snap) => {
          if (!active) return;
          setDepartmentPulse(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DepartmentPulse, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'departmentPulse')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'stakeholders'), limit(100)),
        (snap) => {
          if (!active) return;
          setStakeholders(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Stakeholder, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stakeholders')
      )
    );

    const normalizeMeeting = (id: string, data: Omit<Meeting, 'id'>): Meeting => ({
      id,
      ...data,
      tier: data.tier || 'Leadership & Managers',
      assignedEmails: data.assignedEmails || [],
      ownerEmail: data.ownerEmail || userEmail,
      wordKey: data.wordKey || '',
      wordName: data.wordName || '',
    });

    const normalizeAction = (id: string, data: Omit<ActionItem, 'id'>): ActionItem => ({
      id,
      ...data,
      tier: data.tier || 'Leadership & Managers',
      description: data.description || '',
      ownerEmail: data.ownerEmail || '',
      assignedEmails: data.assignedEmails || [],
      taggedEmails: data.taggedEmails || [],
      followupDates: Array.isArray(data.followupDates) ? data.followupDates : [],
      isCollective: data.isCollective ?? false,
      status: normalizeActionStatus(data.status),
    });

    const normalizeDecision = (id: string, data: Omit<Decision, 'id'>): Decision => ({
      id,
      ...data,
      assignedEmails: data.assignedEmails || [],
    });

    const normalizeEvent = (id: string, data: Omit<CalendarEvent, 'id'>): CalendarEvent => ({
      id,
      ...data,
      assignedEmails: data.assignedEmails || [],
      notes: data.notes || '',
    });

    const normalizeExpense = (id: string, data: Omit<ExpenseItem, 'id'>): ExpenseItem => ({
      id,
      ...data,
      notes: data.notes || '',
      amount: data.amount || '',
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
      unsubs.push(
        onSnapshot(
          query(collection(db, 'calendarEvents'), limit(100)),
          (snap) => {
            if (!active) return;
            setCalendarEvents(snap.docs.map((d) => normalizeEvent(d.id, d.data() as Omit<CalendarEvent, 'id'>)));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'calendarEvents')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'expenses'), limit(100)),
          (snap) => {
            if (!active) return;
            setExpenses(snap.docs.map((d) => normalizeExpense(d.id, d.data() as Omit<ExpenseItem, 'id'>)));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
        )
      );
    } else {
      // Role-scoped merged queries for C-Team & Manager
      const meetingBuckets: Record<string, Meeting[]> = {};
      const actionBuckets: Record<string, ActionItem[]> = {};
      const decisionBuckets: Record<string, Decision[]> = {};
      const eventBuckets: Record<string, CalendarEvent[]> = {};
      const expenseBuckets: Record<string, ExpenseItem[]> = {};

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

      const addEventListener = (key: string, q: ReturnType<typeof query>) => {
        unsubs.push(
          onSnapshot(
            q,
            (snap) => {
              if (!active) return;
              eventBuckets[key] = snap.docs.map((d) =>
                normalizeEvent(d.id, d.data() as Omit<CalendarEvent, 'id'>)
              );
              setCalendarEvents(mergeDocsById(eventBuckets));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'calendarEvents')
          )
        );
      };

      addEventListener('owned', query(collection(db, 'calendarEvents'), where('ownerId', '==', uid), limit(100)));
      addEventListener('ownerEmail', query(collection(db, 'calendarEvents'), where('ownerEmail', '==', userEmail), limit(100)));
      addEventListener(
        'assigned',
        query(collection(db, 'calendarEvents'), where('assignedEmails', 'array-contains', userEmail), limit(100))
      );

      const addExpenseListener = (key: string, q: ReturnType<typeof query>) => {
        unsubs.push(
          onSnapshot(
            q,
            (snap) => {
              if (!active) return;
              expenseBuckets[key] = snap.docs.map((d) =>
                normalizeExpense(d.id, d.data() as Omit<ExpenseItem, 'id'>)
              );
              setExpenses(mergeDocsById(expenseBuckets));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
          )
        );
      };

      addExpenseListener('owned', query(collection(db, 'expenses'), where('ownerId', '==', uid), limit(100)));
      addExpenseListener('ownerEmail', query(collection(db, 'expenses'), where('ownerEmail', '==', userEmail), limit(100)));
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

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { meetings: [], tasks: [], stakeholders: [], expenses: [] };
    return {
      meetings: meetings
        .filter((m) => `${m.title} ${m.location} ${m.notes}`.toLowerCase().includes(q))
        .slice(0, 4),
      tasks: actionItems
        .filter((t) => `${t.title} ${t.assignee} ${t.meetingTitle}`.toLowerCase().includes(q))
        .slice(0, 4),
      stakeholders: stakeholders
        .filter((s) => `${s.name} ${s.role} ${s.department} ${s.email}`.toLowerCase().includes(q))
        .slice(0, 3),
      expenses: expenses
        .filter((ex) => `${ex.title} ${ex.category} ${ex.notes}`.toLowerCase().includes(q))
        .slice(0, 3),
    };
  }, [globalSearch, meetings, actionItems, stakeholders, expenses]);

  const totalSearchHits =
    searchResults.meetings.length +
    searchResults.tasks.length +
    searchResults.stakeholders.length +
    searchResults.expenses.length;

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

  const handleExportBackup = async () => {
    try {
      const meetingsWithWord = await Promise.all(
        meetings.map(async (m) => {
          const wordData = m.wordKey ? await getWordFileDataUrl(m.wordKey) : undefined;
          return {
            title: m.title,
            meetingType: m.meetingType,
            tier: m.tier,
            status: m.status,
            scheduledDate: m.scheduledDate,
            scheduledTime: m.scheduledTime,
            durationMins: m.durationMins,
            actualDurationSecs: m.actualDurationSecs,
            location: m.location,
            attendees: m.attendees,
            assignedEmails: m.assignedEmails,
            agenda: m.agenda,
            notes: m.notes,
            wordName: m.wordName || '',
            ...(wordData ? { wordData } : {}),
          };
        })
      );

      const payload: WorkspaceBackupPayload = {
        exportedAt: new Date().toISOString(),
        meetings: meetingsWithWord,
        actionItems: actionItems.map((a) => ({
          meetingTitle: a.meetingTitle,
          tier: a.tier,
          title: a.title,
          description: a.description,
          assignee: a.assignee,
          ownerEmail: a.ownerEmail,
          assignedEmails: a.assignedEmails,
          taggedEmails: a.taggedEmails,
          isCollective: a.isCollective,
          dueDate: a.dueDate,
          followupDates: a.followupDates || [],
          priority: a.priority,
          status: a.status,
        })),
        calendarEvents: calendarEvents.map((ev) => ({
          title: ev.title,
          date: ev.date,
          time: ev.time,
          eventType: ev.eventType,
          notes: ev.notes,
          assignedEmails: ev.assignedEmails,
        })),
        expenses: expenses.map((ex) => ({
          title: ex.title,
          category: ex.category,
          date: ex.date,
          amount: ex.amount,
          status: ex.status,
          notes: ex.notes,
        })),
        departmentPulse: departmentPulse.map((p) => ({
          name: p.name,
          coverage: p.coverage,
        })),
        stakeholders: stakeholders.map((s) => ({
          name: s.name,
          role: s.role,
          department: s.department,
          email: s.email,
          phone: s.phone,
          notes: s.notes,
        })),
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `studymedic-command-backup-${getTodayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      notifySuccess('Workspace backup downloaded.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to export backup.');
    }
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as WorkspaceBackupPayload;
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Invalid backup format.');
        }
        setPendingBackup({ fileName: file.name, payload: parsed });
      } catch {
        setErrorBanner('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestoreBackup = async () => {
    if (!pendingBackup) return;
    setRestoringBackup(true);
    setErrorBanner(null);
    try {
      const count = await restoreWorkspaceBackup(activeUid, userEmail, pendingBackup.payload);
      setPendingBackup(null);
      notifySuccess(`Restored ${count} workspace record${count === 1 ? '' : 's'} from backup.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to restore backup.');
    } finally {
      setRestoringBackup(false);
    }
  };

  const tabMeta: Record<WorkspaceTab, { label: string; subtitle: string }> = {
    overview: {
      label: 'Executive Command',
      subtitle: 'Schedule, weekly load, department pulse, and priority follow-ups',
    },
    meetings: {
      label: 'Meetings & Minutes',
      subtitle: 'Meeting directory with Word minutes attachments and Google Calendar sync',
    },
    collective: {
      label: 'Collective Board',
      subtitle: 'Shared Kanban board and follow-up tracker with @mentions and threaded comments',
    },
    yearCalendar: {
      label: 'Year Calendar',
      subtitle: '12-month planning grid combining meetings and executive events',
    },
    decisions: {
      label: 'Decisions',
      subtitle: 'Searchable log of recorded leadership decisions',
    },
    stakeholders: {
      label: 'Stakeholders',
      subtitle: 'Inline-editable leadership and operations contacts directory',
    },
    expenses: {
      label: 'Expenses',
      subtitle: 'Reimbursements, travel, vendor, and operational spend register',
    },
    ai: {
      label: 'AI Desk',
      subtitle: 'Executive Secretary prompt builder for summaries, minutes, and decision briefs',
    },
    admin: {
      label: 'Admin Panel',
      subtitle: 'Role-based permissions, direct reports, and bulk Excel/CSV imports',
    },
  };

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'meetings', label: 'Meetings & Minutes', icon: CalendarDays, count: meetings.length },
    { id: 'collective', label: 'Collective Board', icon: Columns3, count: openActionsCount },
    { id: 'yearCalendar', label: 'Year Calendar', icon: Calendar, count: calendarEvents.length },
    { id: 'decisions', label: 'Decisions', icon: FileCheck2, count: decisions.length },
    { id: 'stakeholders', label: 'Stakeholders', icon: Users, count: stakeholders.length },
    { id: 'expenses', label: 'Expenses', icon: IndianRupee, count: expenses.length },
    { id: 'ai', label: 'AI Desk', icon: Sparkles },
    ...(effectiveRole === 'Admin'
      ? [{ id: 'admin' as WorkspaceTab, label: 'Admin Panel', icon: Shield, count: directoryUsers.length }]
      : []),
  ];

  const handleNavClick = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#271c3b]/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Deep-Plum Command Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[246px] cmd-sidebar flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 shrink-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 flex flex-col gap-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 px-1">
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('overview');
              }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="w-10 h-10 rounded-[14px] bg-[#a7ffdb] text-[#172821] font-extrabold text-[19px] flex items-center justify-center shrink-0">
                S
              </div>
              <div className="min-w-0">
                <span className="block font-display text-sm font-bold text-white truncate">
                  StudyMEDIC
                </span>
                <span className="block text-[11px] text-[#baaee0] truncate">
                  Command Centre
                </span>
              </div>
            </a>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="p-1.5 text-[#baaee0] hover:text-white lg:hidden cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Workspace navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full px-3 py-2.5 rounded-xl text-[13px] font-medium flex items-center justify-between transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#cfbaff] text-[#1f1431] font-bold'
                      : 'text-[#e3dbfb] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#1f1431]' : 'text-[#cbbbf6]'}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span
                      className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        item.id === 'collective'
                          ? 'bg-[#ceff95] text-[#22350e]'
                          : isActive
                            ? 'bg-[#21172f]/15 text-[#1f1431]'
                            : 'bg-white/15 text-[#efe8ff]'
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

        {/* Sidebar Bottom: Workspace Data Backup & Profile Card */}
        <div className="p-4 pt-3 border-t border-white/10 space-y-3">
          <div className="space-y-2">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#b7add4]">
              Workspace Data
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#eee7ff] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#eee7ff] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleBackupFileSelected}
                className="hidden"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMyProfileModalOpen(true)}
            className="w-full text-left flex items-center gap-2.5 p-2.5 rounded-[14px] bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#152821] text-xs font-extrabold shrink-0"
              style={{ backgroundColor: '#a7ffdb' }}
            >
              {getInitials(userDisplayName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{userDisplayName}</p>
              <p className="text-[11px] text-[#b8afd3] truncate">
                {effectiveRole} · {canViewCTeamConfidential ? 'Conf. Access' : 'Standard'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Frosted Top Bar */}
        <header className="h-[70px] sticky top-0 z-20 bg-[#ffffffd9] backdrop-blur-md border-b border-[#e9e3f3] px-4 sm:px-7 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="p-2 -ml-1 text-[#271c3b] hover:bg-[#f0eaff] rounded-xl lg:hidden cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm whitespace-nowrap shrink-0">
              <span className="text-[#8a7ea1] hidden sm:inline font-medium">Workspace</span>
              <span className="text-[#cfc4e4] hidden sm:inline">/</span>
              <h1 className="font-display font-bold text-[#271c3b]">
                {tabMeta[activeTab].label}
              </h1>
            </div>
          </div>

          {/* Global Search Bar */}
          <div className="relative flex-1 max-w-md hidden md:block" ref={searchRef}>
            <Search className="w-4 h-4 text-[#7c7192] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={globalSearch}
              onFocus={() => setSearchPopoverOpen(true)}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setSearchPopoverOpen(true);
              }}
              placeholder="Search meetings, follow-ups, stakeholders, expenses..."
              aria-label="Global workspace search"
              className="w-full pl-10 pr-3.5 py-2 text-xs font-medium text-[#271c3b] bg-[#f6f1ff] border border-[#e5d9fa] rounded-xl focus:outline-2 focus:outline-[#8851e0] focus:bg-white transition-colors"
            />

            {searchPopoverOpen && globalSearch.trim() !== '' && (
              <div className="absolute left-0 right-0 mt-2 bg-white border border-[#e9e3f3] rounded-2xl shadow-xl z-50 overflow-hidden max-h-96 overflow-y-auto p-2 space-y-2">
                {totalSearchHits === 0 ? (
                  <p className="p-4 text-center text-xs text-[#655b76]">
                    No workspace records match “{globalSearch}”.
                  </p>
                ) : (
                  <>
                    {searchResults.meetings.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6e6088]">
                          Meetings
                        </p>
                        {searchResults.meetings.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSearchPopoverOpen(false);
                              setSelectedMeetingId(m.id);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#faf7ff] text-xs flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-semibold text-[#271c3b] truncate">{m.title}</span>
                            <span className="font-mono text-[11px] text-[#655b76] shrink-0">
                              {m.scheduledDate}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.tasks.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6e6088]">
                          Follow-ups &amp; Tasks
                        </p>
                        {searchResults.tasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSearchPopoverOpen(false);
                              setActiveTab('collective');
                              setSelectedTaskId(t.id);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#faf7ff] text-xs flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-semibold text-[#271c3b] truncate">{t.title}</span>
                            <span className="text-[11px] text-[#5b2cd1] shrink-0">{t.assignee}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.stakeholders.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6e6088]">
                          Stakeholders
                        </p>
                        {searchResults.stakeholders.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSearchPopoverOpen(false);
                              setActiveTab('stakeholders');
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#faf7ff] text-xs flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-semibold text-[#271c3b] truncate">{s.name}</span>
                            <span className="text-[11px] text-[#655b76] shrink-0">{s.department || s.role}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.expenses.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6e6088]">
                          Expenses
                        </p>
                        {searchResults.expenses.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() => {
                              setSearchPopoverOpen(false);
                              setActiveTab('expenses');
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#faf7ff] text-xs flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-semibold text-[#271c3b] truncate">{ex.title}</span>
                            <span className="font-mono text-[11px] text-[#655b76] shrink-0">₹{ex.amount || '0'}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingAction(null);
                setActionModalOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#5b2cd1] bg-[#f0eaff] hover:bg-[#e5d9fa] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Follow-Up</span>
            </button>

            {canCreateMeetings && (
              <button
                type="button"
                onClick={() => {
                  setEditingMeeting(null);
                  setMeetingModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                className="relative p-2 text-[#473b5d] hover:text-[#271c3b] bg-[#f6f1ff] hover:bg-[#e5d9fa] rounded-xl transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#6936dc] text-white font-mono tabular-nums text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unreadNotifsCount}
                  </span>
                )}
              </button>

              {notifPopoverOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#e9e3f3] rounded-2xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#e9e3f3] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#271c3b]">
                      @Mention Alerts ({unreadNotifsCount} unread)
                    </span>
                    {unreadNotifsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead(notifications)}
                        className="text-[11px] font-semibold text-[#6936dc] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#f0eaf9]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#655b76]">
                        No @mention notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#faf7ff] transition-colors cursor-pointer ${
                            !n.read ? 'bg-[#f6f1ff]' : 'bg-white'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#271c3b]">{n.taskTitle}</p>
                          <p className="mt-0.5 text-xs text-[#655b76] line-clamp-2">{n.message}</p>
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
                className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-[#f6f1ff] transition-colors cursor-pointer"
              >
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                  style={{ backgroundColor: liveDirUser?.avatarColor || '#6936dc' }}
                >
                  {getInitials(userDisplayName)}
                </div>
                <span className="hidden md:inline text-xs font-semibold text-[#271c3b] max-w-[130px] truncate">
                  {userDisplayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#655b76]" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-[#e9e3f3] rounded-2xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#f0eaf9]">
                    <p className="text-xs font-bold text-[#271c3b] truncate">{userDisplayName}</p>
                    <p className="text-[11px] text-[#655b76] truncate">{userEmail}</p>
                    <p className="mt-1 text-[11px] font-semibold text-[#5b2cd1]">
                      Role: {effectiveRole}
                    </p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setMyProfileModalOpen(true);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-[#271c3b] hover:bg-[#f6f1ff] rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <UserIcon className="w-3.5 h-3.5 text-[#6936dc]" />
                      <span>My Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => signOutUser()}
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-[#b52762] hover:bg-rose-50 rounded-xl flex items-center gap-2 cursor-pointer"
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
        <main className="flex-1 px-4 sm:px-7 py-6 max-w-7xl w-full mx-auto">
          <div className="mb-5">
            <p className="text-xs font-medium text-[#655b76]">{tabMeta[activeTab].subtitle}</p>
          </div>

          {errorBanner && (
            <div className="mb-5 border border-rose-200 bg-rose-50 rounded-2xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-rose-700 font-medium">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="font-bold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {successBanner && (
            <div className="mb-5 border border-emerald-200 bg-[#e6fbf3] rounded-2xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-[#11654c] font-semibold">
              <span>{successBanner}</span>
              <button
                type="button"
                onClick={() => setSuccessBanner(null)}
                className="font-bold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              loading={dataLoading}
              userDisplayName={userDisplayName}
              meetings={meetings}
              actionItems={actionItems}
              calendarEvents={calendarEvents}
              expenses={expenses}
              departmentPulse={departmentPulse}
              canCreateMeetings={canCreateMeetings}
              onOpenNewMeeting={() => {
                setEditingMeeting(null);
                setMeetingModalOpen(true);
              }}
              onOpenNewTask={() => {
                setEditingAction(null);
                setActionModalOpen(true);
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
              onCreatePulse={async (name, coverage) => {
                await createDepartmentPulse(activeUid, name, coverage);
              }}
              onUpdatePulse={async (id, name, coverage) => {
                await updateDepartmentPulse(id, name, coverage);
              }}
              onDeletePulse={async (id) => {
                await deleteDepartmentPulse(id);
              }}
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
              onAttachWordFile={async (meetingId, wordKey, wordName) => {
                await updateMeetingWordAttachment(meetingId, wordKey, wordName);
                notifySuccess(`Attached ${wordName} to meeting minutes.`);
              }}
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

          {activeTab === 'yearCalendar' && (
            <YearCalendarView
              loading={dataLoading}
              calendarEvents={calendarEvents}
              meetings={meetings}
              currentUserEmail={userEmail}
              onCreateEvent={async (input) => {
                await createCalendarEvent(activeUid, userEmail, input);
                notifySuccess('Calendar event added.');
              }}
              onUpdateEvent={async (eventId, input) => {
                await updateCalendarEvent(eventId, input);
                notifySuccess('Calendar event updated.');
              }}
              onDeleteEvent={async (eventId) => {
                await deleteCalendarEvent(eventId);
              }}
              onSelectMeeting={(m) => setSelectedMeetingId(m.id)}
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

          {activeTab === 'stakeholders' && (
            <StakeholdersView
              loading={dataLoading}
              stakeholders={stakeholders}
              onCreateStakeholder={async (input) => {
                await createStakeholder(activeUid, input);
                notifySuccess(`Added ${input.name} to stakeholders.`);
              }}
              onUpdateStakeholder={async (id, input) => {
                await updateStakeholder(id, input);
              }}
              onDeleteStakeholder={async (id) => {
                await deleteStakeholder(id);
              }}
            />
          )}

          {activeTab === 'expenses' && (
            <ExpensesView
              loading={dataLoading}
              expenses={expenses}
              onCreateExpense={async (input) => {
                await createExpenseItem(activeUid, userEmail, input);
                notifySuccess('Expense recorded.');
              }}
              onUpdateExpense={async (id, input) => {
                await updateExpenseItem(id, input);
              }}
              onDeleteExpense={async (id) => {
                await deleteExpenseItem(id);
              }}
            />
          )}

          {activeTab === 'ai' && <AiDeskView />}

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
          if (m.wordKey) {
            await deleteWordFile(m.wordKey);
          }
          await deleteMeetingWithLinks(m.id, linkedDecs, linkedActs);
          setSelectedMeetingId(null);
        }}
        onSaveNotes={async (id, agenda, notes) => {
          await updateMeetingNotes(id, agenda, notes);
        }}
        onUpdateStatus={async (id: string, status: MeetingStatus, actualDurationSecs: number) => {
          await updateMeetingStatus(id, status, actualDurationSecs);
        }}
        onAttachWordFile={async (meetingId, wordKey, wordName) => {
          await updateMeetingWordAttachment(meetingId, wordKey, wordName);
          notifySuccess(`Attached ${wordName} to meeting minutes.`);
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

      {/* Collective Task Detail Drawer (@Mentions + Follow-up History + Comments) */}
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
        onUpdateFollowupDates={async (task, followupDates) => {
          await updateActionItemFollowupDates(task.id, followupDates);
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

      {/* Workspace JSON Backup Restore Confirmation Dialog */}
      {pendingBackup && (
        <div
          className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-backup-title"
        >
          <div className="bg-white border border-[#e9e3f3] rounded-[20px] shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between">
              <h2 id="restore-backup-title" className="text-base font-bold text-[#271c3b]">
                Restore Workspace Backup
              </h2>
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="w-8 h-8 flex items-center justify-center text-[#655b76] hover:text-[#271c3b] rounded-lg bg-[#f6f1ff] hover:bg-[#e5d9fa] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs text-[#655b76]">
              <p>
                Import records from <strong className="text-[#271c3b]">{pendingBackup.fileName}</strong> into your workspace?
              </p>
              <ul className="bg-[#faf7ff] border border-[#e9e3f3] rounded-xl p-3 space-y-1 font-mono text-[11px] text-[#271c3b]">
                <li>Meetings: {pendingBackup.payload.meetings?.length ?? 0}</li>
                <li>Tasks / Follow-ups: {(pendingBackup.payload.actionItems?.length ?? pendingBackup.payload.tasks?.length) ?? 0}</li>
                <li>Calendar Events: {(pendingBackup.payload.calendarEvents?.length ?? pendingBackup.payload.events?.length) ?? 0}</li>
                <li>Expenses: {pendingBackup.payload.expenses?.length ?? 0}</li>
                <li>Stakeholders: {(pendingBackup.payload.stakeholders?.length ?? pendingBackup.payload.contacts?.length) ?? 0}</li>
                <li>Department Pulse: {(pendingBackup.payload.departmentPulse?.length ?? pendingBackup.payload.pulse?.length) ?? 0}</li>
              </ul>
              <p className="text-[11px] text-[#655b76]">
                Records will be appended under your account alongside any attached Word minutes.
              </p>
            </div>
            <div className="px-6 py-4 border-t border-[#e9e3f3] bg-[#faf7ff] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="px-4 py-2 text-xs font-semibold text-[#5b4c72] bg-white border border-[#e5d9fa] rounded-xl hover:bg-[#f6f1ff] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoringBackup}
                onClick={handleConfirmRestoreBackup}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] disabled:opacity-50 rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] cursor-pointer"
              >
                {restoringBackup ? 'Restoring...' : 'Restore Records'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
