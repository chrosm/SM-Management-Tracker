import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  CalendarDays,
  CheckSquare,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import { ActionItemModal } from './components/ActionItemModal';
import { ActionsView } from './components/ActionsView';
import { AuthGate } from './components/AuthGate';
import { DecisionsView } from './components/DecisionsView';
import { MeetingDetailDrawer } from './components/MeetingDetailDrawer';
import { MeetingModal } from './components/MeetingModal';
import { MeetingsView } from './components/MeetingsView';
import { OverviewView } from './components/OverviewView';
import { auth, db, handleFirestoreError, OperationType, signOutUser } from './lib/firebase';
import {
  ActionItemInput,
  createActionItem,
  createDecision,
  createMeeting,
  DecisionInput,
  deleteActionItem,
  deleteDecision,
  deleteMeetingWithLinks,
  ensureUserProfile,
  MeetingInput,
  seedDemoWorkspace,
  updateActionItemDetails,
  updateActionItemStatus,
  updateMeetingDetails,
  updateMeetingNotes,
  updateMeetingStatus,
} from './lib/firestoreService';
import {
  ActionItem,
  ActionStatus,
  Decision,
  Meeting,
  MeetingStatus,
  UserProfile,
  WorkspaceTab,
} from './types/meeting';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);

  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [editingAction, setEditingAction] = useState<ActionItem | null>(null);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setMeetings([]);
        setActionItems([]);
        setDecisions([]);
        setSelectedMeetingId(null);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid || !user) return;
    let active = true;
    setDataLoading(true);

    ensureUserProfile(user)
      .then((prof) => {
        if (active) setProfile(prof);
      })
      .catch((err) => {
        if (active) {
          setErrorBanner(err instanceof Error ? err.message : 'Unable to initialize profile.');
        }
      });

    let loadedStreams = 0;
    const markLoaded = () => {
      loadedStreams += 1;
      if (loadedStreams >= 3 && active) {
        setDataLoading(false);
      }
    };

    const meetingsQ = query(
      collection(db, 'meetings'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubMeetings = onSnapshot(
      meetingsQ,
      (snap) => {
        if (!active) return;
        const rows: Meeting[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Meeting, 'id'>),
        }));
        setMeetings(rows);
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'meetings');
      }
    );

    const actionsQ = query(
      collection(db, 'actionItems'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubActions = onSnapshot(
      actionsQ,
      (snap) => {
        if (!active) return;
        const rows: ActionItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ActionItem, 'id'>),
        }));
        setActionItems(rows);
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'actionItems');
      }
    );

    const decisionsQ = query(
      collection(db, 'decisions'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubDecisions = onSnapshot(
      decisionsQ,
      (snap) => {
        if (!active) return;
        const rows: Decision[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Decision, 'id'>),
        }));
        setDecisions(rows);
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'decisions');
      }
    );

    return () => {
      active = false;
      unsubMeetings();
      unsubActions();
      unsubDecisions();
    };
  }, [authReady, uid, user]);

  const selectedMeeting = useMemo(
    () => meetings.find((m) => m.id === selectedMeetingId) ?? null,
    [meetings, selectedMeetingId]
  );

  const openActionsCount = useMemo(
    () => actionItems.filter((a) => a.status !== 'Done').length,
    [actionItems]
  );

  if (!authReady || !user) {
    return <AuthGate loading={!authReady} />;
  }

  const userDisplayName = profile?.displayName || user.displayName || 'Workspace Member';

  const handleSeedDemo = async () => {
    if (!uid || profile?.seededDemo) return;
    setSeeding(true);
    setErrorBanner(null);
    try {
      await seedDemoWorkspace(uid, userDisplayName);
      setProfile((prev) => (prev ? { ...prev, seededDemo: true } : prev));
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
      const newId = await createMeeting(uid, input);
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

  const tabMeta: Record<WorkspaceTab, { label: string; subtitle: string }> = {
    overview: { label: 'Overview', subtitle: 'Schedule, weekly load, and priority follow-ups' },
    meetings: { label: 'Meetings', subtitle: 'Directory of scheduled and completed sessions' },
    actions: { label: 'Action Items', subtitle: 'Cross-meeting tasks and ownership tracking' },
    decisions: { label: 'Decisions', subtitle: 'Searchable log of recorded team decisions' },
  };

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'meetings', label: 'Meetings', icon: CalendarDays, count: meetings.length },
    { id: 'actions', label: 'Action Items', icon: CheckSquare, count: openActionsCount },
    { id: 'decisions', label: 'Decisions', icon: FileCheck2, count: decisions.length },
  ];

  const handleNavClick = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Mobile Sidebar Backdrop */}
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

        {/* Account Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-900 truncate">{userDisplayName}</p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-400" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 shrink-0">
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
            <button
              type="button"
              onClick={() => {
                setEditingMeeting(null);
                setMeetingModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log Meeting</span>
            </button>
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

          {activeTab === 'overview' && (
            <OverviewView
              loading={dataLoading}
              meetings={meetings}
              actionItems={actionItems}
              decisions={decisions}
              seededDemo={Boolean(profile?.seededDemo)}
              seeding={seeding}
              onSeedDemo={handleSeedDemo}
              onOpenNewMeeting={() => {
                setEditingMeeting(null);
                setMeetingModalOpen(true);
              }}
              onSelectMeeting={(m) => setSelectedMeetingId(m.id)}
              onToggleActionStatus={async (id, nextStatus) => {
                await updateActionItemStatus(id, nextStatus);
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'meetings' && (
            <MeetingsView
              loading={dataLoading}
              meetings={meetings}
              onSelectMeeting={(m) => setSelectedMeetingId(m.id)}
              onOpenNewMeeting={() => {
                setEditingMeeting(null);
                setMeetingModalOpen(true);
              }}
            />
          )}

          {activeTab === 'actions' && (
            <ActionsView
              loading={dataLoading}
              actionItems={actionItems}
              meetings={meetings}
              onToggleStatus={async (id: string, nextStatus: ActionStatus) => {
                await updateActionItemStatus(id, nextStatus);
              }}
              onOpenNewAction={() => {
                setEditingAction(null);
                setActionModalOpen(true);
              }}
              onEditAction={(item) => {
                setEditingAction(item);
                setActionModalOpen(true);
              }}
              onDeleteAction={async (id) => {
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
        </main>
      </div>

      {/* Meeting Detail Workspace Drawer */}
      <MeetingDetailDrawer
        meeting={selectedMeeting}
        actionItems={actionItems}
        decisions={decisions}
        userName={userDisplayName}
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
        onToggleActionStatus={async (id: string, nextStatus: ActionStatus) => {
          await updateActionItemStatus(id, nextStatus);
        }}
        onDeleteActionItem={async (id: string) => {
          await deleteActionItem(id);
        }}
        onCreateDecision={async (input: DecisionInput) => {
          if (!uid) return;
          await createDecision(uid, input);
        }}
        onDeleteDecision={async (id: string) => {
          await deleteDecision(id);
        }}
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
      />

      {/* Create / Edit Action Item Modal */}
      <ActionItemModal
        isOpen={actionModalOpen}
        onClose={() => {
          setActionModalOpen(false);
          setEditingAction(null);
        }}
        onSubmit={handleActionSubmit}
        meetings={meetings}
        initialItem={editingAction}
        defaultAssignee={userDisplayName}
      />
    </div>
  );
}
