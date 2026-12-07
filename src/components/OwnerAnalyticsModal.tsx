import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Language, Tool } from '../types';
import {
  auth,
  db,
  googleProvider,
  OWNER_EMAIL,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  getCountFromServer,
  where,
  Timestamp,
  deleteDoc,
  updateDoc,
  doc,
} from 'firebase/firestore';
import {
  X,
  Lock,
  Smartphone,
  Monitor,
  Tablet,
  Globe,
  RefreshCw,
  LogOut,
  Download,
  Activity,
  Users,
  Clock,
  ShieldAlert,
  Trash2,
  Wrench,
  Mail,
  CheckCircle2,
} from 'lucide-react';

interface ContactMessageRecord {
  id: string;
  senderName: string;
  senderEmail: string;
  message: string;
  appLanguage: 'so' | 'en';
  isRead: boolean;
  createdAtMs: number;
}

interface VisitorSessionRecord {
  id: string;
  visitorId: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  deviceModel: string;
  os: string;
  browser: string;
  screenRes: string;
  language: string;
  appLanguage: 'so' | 'en';
  timezone: string;
  referrer: string;
  isReturning: boolean;
  pageViews: number;
  toolsOpenedCount: number;
  lastTool: string;
  toolsUsed: string[];
  createdAtMs: number;
  lastSeenAtMs: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  user: User | null;
  authReady: boolean;
  tools: Tool[];
}

type FilterTab = 'all' | 'online' | 'mobile' | 'desktop';

const ACTIVE_WINDOW_MS = 2 * 60 * 1000; // 2 minutes = Live Online

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function formatRelativeTime(ms: number, nowMs: number, isSo: boolean): string {
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return isSo ? `${diffSec} ilbiriqsi kahor` : `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isSo ? `${diffMin} daqiiqo kahor` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isSo ? `${diffHr} saac kahor` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return isSo ? `${diffDays} maalin kahor` : `${diffDays}d ago`;
}

export const OwnerAnalyticsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  language,
  user,
  authReady,
  tools,
}) => {
  const isSo = language === 'so';
  const [activeTab, setActiveTab] = useState<'analytics' | 'inbox'>('analytics');
  const [sessions, setSessions] = useState<VisitorSessionRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessageRecord[]>([]);
  const [totalAllTime, setTotalAllTime] = useState<number | null>(null);
  const [totalToday, setTotalToday] = useState<number | null>(null);
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const isOwner = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );

  const toolNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tools) {
      map.set(t.id, isSo ? t.nameSo : t.nameEn);
    }
    return map;
  }, [tools, isSo]);

  const fetchAggregateCounts = useCallback(async () => {
    if (!isOwner) return;
    setLoadingCounts(true);
    try {
      const colRef = collection(db, 'visitor_sessions');
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const startTs = Timestamp.fromDate(startOfDay);

      const [allSnap, todaySnap] = await Promise.all([
        getCountFromServer(colRef),
        getCountFromServer(query(colRef, where('createdAt', '>=', startTs))),
      ]);
      setTotalAllTime(allSnap.data().count);
      setTotalToday(todaySnap.data().count);
    } catch (err) {
      console.error('Count query error:', err);
    } finally {
      setLoadingCounts(false);
    }
  }, [isOwner]);

  // Live ticker so "Active Now" and relative timestamps stay fresh
  useEffect(() => {
    if (!isOpen || !isOwner) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, [isOpen, isOwner]);

  // Real-time Firestore subscription (ONLY when modal is open and user is verified owner)
  useEffect(() => {
    if (!isOpen || !authReady || !isOwner) return;

    void fetchAggregateCounts();
    const path = 'visitor_sessions';
    const liveQuery = query(
      collection(db, path),
      orderBy('lastSeenAt', 'desc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const list: VisitorSessionRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            visitorId: String(data.visitorId || ''),
            deviceType: (data.deviceType as 'mobile' | 'tablet' | 'desktop') || 'desktop',
            deviceModel: String(data.deviceModel || 'Unknown'),
            os: String(data.os || 'Unknown'),
            browser: String(data.browser || 'Unknown'),
            screenRes: String(data.screenRes || '-'),
            language: String(data.language || 'so'),
            appLanguage: (data.appLanguage as 'so' | 'en') || 'so',
            timezone: String(data.timezone || 'UTC'),
            referrer: String(data.referrer || 'Direct'),
            isReturning: Boolean(data.isReturning),
            pageViews: Number(data.pageViews || 1),
            toolsOpenedCount: Number(data.toolsOpenedCount || 0),
            lastTool: String(data.lastTool || 'none'),
            toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed.map(String) : [],
            createdAtMs: toMillis(data.createdAt),
            lastSeenAtMs: toMillis(data.lastSeenAt),
          };
        });
        setSessions(list);
        setLastSyncedAt(Date.now());
        setStreamError(null);
      },
      (error) => {
        setStreamError(
          isSo
            ? 'Cillad ayaa ka dhacday helitaanka xogta tooska ah.'
            : 'Unable to load live visitor stream.'
        );
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    const msgPath = 'contact_messages';
    const msgQuery = query(
      collection(db, msgPath),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubMessages = onSnapshot(
      msgQuery,
      (snapshot) => {
        const list: ContactMessageRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderName: String(data.senderName || 'Visitor'),
            senderEmail: String(data.senderEmail || ''),
            message: String(data.message || ''),
            appLanguage: (data.appLanguage as 'so' | 'en') || 'so',
            isRead: Boolean(data.isRead),
            createdAtMs: toMillis(data.createdAt),
          };
        });
        setMessages(list);
      },
      (error) => {
        console.error('Contact messages stream error:', error);
      }
    );

    return () => {
      unsubscribe();
      unsubMessages();
    };
  }, [isOpen, authReady, isOwner, fetchAggregateCounts, isSo]);

  // Keyboard Escape handler
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'auto';
    };
  }, [isOpen, onClose]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-blocked')) {
        setAuthError(
          isSo
            ? 'Browser-kaaga ayaa xiray daaqadda (Popup). Fadlan oggolow popups-ka si aad Google ugu soo gasho.'
            : 'Your browser blocked the sign-in popup. Please allow popups and try again.'
        );
      } else if (msg.includes('unauthorized-domain')) {
        setAuthError(
          isSo
            ? 'Domain-kan weli laguma darin Firebase Authorized Domains.'
            : 'This domain is not yet listed in Firebase Authorized Domains.'
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError(
          isSo
            ? 'Gelitaanka Google waa la joojiyay ama cilad ayaa dhacday.'
            : 'Google sign-in was cancelled or failed.'
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleDeleteSession = async (sessionId: string) => {
    const path = `visitor_sessions/${sessionId}`;
    try {
      await deleteDoc(doc(db, 'visitor_sessions', sessionId));
      void fetchAggregateCounts();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleMarkMessageRead = async (msg: ContactMessageRecord) => {
    const path = `contact_messages/${msg.id}`;
    try {
      await updateDoc(doc(db, 'contact_messages', msg.id), {
        isRead: !msg.isRead,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    const path = `contact_messages/${messageId}`;
    try {
      await deleteDoc(doc(db, 'contact_messages', messageId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const unreadMessagesCount = useMemo(
    () => messages.filter((m) => !m.isRead).length,
    [messages]
  );

  // Compute breakdown metrics from live sessions
  const metrics = useMemo(() => {
    const onlineSessions = sessions.filter(
      (s) => nowMs - s.lastSeenAtMs <= ACTIVE_WINDOW_MS
    );

    const uniqueVisitorsSet = new Set(sessions.map((s) => s.visitorId));
    const returningCount = sessions.filter((s) => s.isReturning).length;

    const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 };
    const osMap = new Map<string, number>();
    const modelMap = new Map<string, number>();
    const browserMap = new Map<string, number>();
    const timezoneMap = new Map<string, number>();
    const toolMap = new Map<string, number>();
    const langCounts = { so: 0, en: 0 };

    for (const s of sessions) {
      deviceCounts[s.deviceType] = (deviceCounts[s.deviceType] || 0) + 1;
      osMap.set(s.os, (osMap.get(s.os) || 0) + 1);
      modelMap.set(s.deviceModel, (modelMap.get(s.deviceModel) || 0) + 1);
      browserMap.set(s.browser, (browserMap.get(s.browser) || 0) + 1);
      timezoneMap.set(s.timezone, (timezoneMap.get(s.timezone) || 0) + 1);
      langCounts[s.appLanguage] = (langCounts[s.appLanguage] || 0) + 1;
      for (const toolId of s.toolsUsed) {
        if (toolId && toolId !== 'none') {
          toolMap.set(toolId, (toolMap.get(toolId) || 0) + 1);
        }
      }
    }

    const sortTop = (m: Map<string, number>, max = 5) =>
      Array.from(m.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, max);

    return {
      onlineCount: onlineSessions.length,
      uniqueVisitors: uniqueVisitorsSet.size,
      returningPct: sessions.length
        ? Math.round((returningCount / sessions.length) * 100)
        : 0,
      deviceCounts,
      topOS: sortTop(osMap, 5),
      topModels: sortTop(modelMap, 5),
      topBrowsers: sortTop(browserMap, 5),
      topTimezones: sortTop(timezoneMap, 5),
      topTools: sortTop(toolMap, 6),
      langCounts,
    };
  }, [sessions, nowMs]);

  const filteredSessions = useMemo(() => {
    if (filterTab === 'online') {
      return sessions.filter((s) => nowMs - s.lastSeenAtMs <= ACTIVE_WINDOW_MS);
    }
    if (filterTab === 'mobile') {
      return sessions.filter((s) => s.deviceType === 'mobile');
    }
    if (filterTab === 'desktop') {
      return sessions.filter(
        (s) => s.deviceType === 'desktop' || s.deviceType === 'tablet'
      );
    }
    return sessions;
  }, [sessions, filterTab, nowMs]);

  const handleExportCsv = () => {
    const headers = [
      'SessionID',
      'Status',
      'DeviceType',
      'DeviceModel',
      'OS',
      'Browser',
      'Screen',
      'Timezone',
      'AppLanguage',
      'Referrer',
      'Returning',
      'PageViews',
      'ToolsOpened',
      'LastSeenISO',
    ];
    const rows = sessions.map((s) => [
      s.id,
      nowMs - s.lastSeenAtMs <= ACTIVE_WINDOW_MS ? 'ONLINE' : 'OFFLINE',
      s.deviceType,
      s.deviceModel,
      s.os,
      s.browser,
      s.screenRes,
      s.timezone,
      s.appLanguage,
      s.referrer,
      s.isReturning ? 'Yes' : 'No',
      String(s.pageViews),
      s.toolsUsed.join(' | '),
      new Date(s.lastSeenAtMs).toISOString(),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `somali-toolkit-visitors-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-900/70 backdrop-blur-xs overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-6xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-[#0A2342] text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-white/10 flex items-center justify-center">
              <Activity className="w-4 h-4 text-[#64B5F6]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold tracking-tight">
                  {isSo
                    ? 'Xarunta Xogta Booqdayaasha (Private)'
                    : 'Private Visitor & Device Analytics'}
                </h2>
                {isOwner && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 rounded">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    LIVE
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300">
                {isSo
                  ? 'Qayb qarsoon oo kaliya u gaar ah milkiilaha website-ka'
                  : 'Restricted owner-only live telemetry dashboard'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOwner && (
              <>
                <button
                  onClick={() => void fetchAggregateCounts()}
                  disabled={loadingCounts}
                  className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded transition-colors"
                  title={isSo ? 'Cusbooneysii tirada' : 'Refresh counts'}
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loadingCounts ? 'animate-spin' : ''}`}
                  />
                </button>
                <button
                  onClick={handleExportCsv}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-rose-600/80 text-white rounded transition-colors"
                  title={isSo ? 'Ka bax' : 'Sign Out'}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isSo ? 'Ka bax' : 'Sign Out'}</span>
                </button>
              </>
            )}
            <button
              onClick={onClose}
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded transition-colors"
              title={isSo ? 'Xir' : 'Close'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6">
          {!authReady ? (
            <div className="py-16 text-center text-xs text-slate-500">
              {isSo ? 'Xaqiijinaya gelitaanka...' : 'Checking authentication...'}
            </div>
          ) : !user ? (
            /* Gate 1: Sign-in Required */
            <div className="max-w-md mx-auto my-8 bg-white border border-slate-200 rounded-lg p-6 text-center shadow-xs">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-[#0A2342] flex items-center justify-center mx-auto mb-4">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#0A2342] mb-2">
                {isSo ? 'Xaqiijinta Milkiilaha' : 'Owner Verification Required'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mb-5">
                {isSo
                  ? 'Xogta booqdayaasha iyo aaladaha waa sir u gaar ah maamulaha. Fadlan ku soo gal akoonkaaga Google ee rasmiga ah si aad u aragto xogta tooska ah (Live).'
                  : 'Visitor and device analytics are private. Sign in with the verified owner Google account to access real-time data.'}
              </p>

              {authError && (
                <div className="mb-4 p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded">
                  {authError}
                </div>
              )}

              <button
                onClick={() => void handleGoogleSignIn()}
                disabled={authLoading}
                className="w-full py-2.5 px-4 bg-[#1E88E5] hover:bg-[#1976D2] disabled:opacity-60 text-white text-xs font-semibold rounded transition-colors flex items-center justify-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" />
                {authLoading
                  ? isSo
                    ? 'Sug...'
                    : 'Signing in...'
                  : isSo
                  ? 'Ku soo gal Google (Milkiilaha)'
                  : 'Sign in with Google'}
              </button>
            </div>
          ) : !isOwner ? (
            /* Gate 2: Signed in as someone else -> Access Denied */
            <div className="max-w-md mx-auto my-8 bg-white border border-rose-200 rounded-lg p-6 text-center shadow-xs">
              <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                {isSo ? 'Gelitaan Lama Oggola' : 'Access Restricted'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                {isSo
                  ? `Akoonka (${user.email}) uma diiwaangashana maamulaha rasmiga ah ee website-kan.`
                  : `The signed-in account (${user.email}) is not authorized to view private analytics.`}
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => void handleSignOut()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0A2342] hover:bg-slate-800 rounded transition-colors"
                >
                  {isSo ? 'Beddel Akoonka' : 'Switch Account'}
                </button>
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors"
                >
                  {isSo ? 'Xir' : 'Close'}
                </button>
              </div>
            </div>
          ) : (
            /* Verified Owner Live Dashboard */
            <div className="space-y-5">
              {/* Top Section Switcher: Live Visitors vs Private Inbox */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                  onClick={() => setActiveTab('analytics')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    activeTab === 'analytics'
                      ? 'bg-[#0A2342] text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{isSo ? 'Booqdayaasha (Live)' : 'Live Visitors'}</span>
                </button>
                <button
                  onClick={() => setActiveTab('inbox')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    activeTab === 'inbox'
                      ? 'bg-[#0A2342] text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{isSo ? 'Fariimaha Dadka (Inbox)' : 'Contact Messages'}</span>
                  {unreadMessagesCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#1E88E5] text-white rounded-full">
                      {unreadMessagesCount}
                    </span>
                  )}
                </button>
              </div>

              {activeTab === 'inbox' ? (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2342]">
                        {isSo ? 'Fariimaha Nala Soo Xiriir (Qarsoodi)' : 'Private Contact Inbox'}
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {isSo
                          ? 'Fariimaha ay dadku ka soo diraan qaybta Nala Soo Xiriir'
                          : 'Messages submitted via the Contact & Feedback modal'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {messages.length} {isSo ? 'fariin' : 'total'}
                    </span>
                  </div>

                  {messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      {isSo
                        ? 'Weli wax fariin ah lama soo dirin.'
                        : 'No contact messages received yet.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                            msg.isRead ? 'bg-white' : 'bg-[#E3F2FD]/35'
                          }`}
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {!msg.isRead && (
                                <span className="w-2 h-2 rounded-full bg-[#1E88E5] shrink-0" />
                              )}
                              <span className="text-xs font-bold text-[#0A2342]">
                                {msg.senderName}
                              </span>
                              {msg.senderEmail && (
                                <span className="text-[11px] text-[#1E88E5] font-medium">
                                  ({msg.senderEmail})
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400 uppercase font-mono">
                                {msg.appLanguage} •{' '}
                                {new Date(msg.createdAtMs).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                              {msg.message}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => void handleMarkMessageRead(msg)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-[#0A2342] bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                              title={msg.isRead ? (isSo ? 'Calaamadee cusub' : 'Mark unread') : (isSo ? 'La akhriyay' : 'Mark read')}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {msg.isRead
                                  ? isSo
                                    ? 'Dib u fur'
                                    : 'Unread'
                                  : isSo
                                  ? 'La akhriyay'
                                  : 'Mark read'}
                              </span>
                            </button>
                            <button
                              onClick={() => void handleDeleteMessage(msg.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                              title={isSo ? 'Tirtir' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <>
              {streamError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded">
                  {streamError}
                </div>
              )}

              {/* KPI Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span>{isSo ? 'Online Hadda' : 'Online Now'}</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </div>
                  <div className="text-2xl font-bold text-[#0A2342] tabular-nums">
                    {metrics.onlineCount}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {isSo ? '2-dii daqiiqo ee u dambeysay' : 'Active in last 2 mins'}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span>{isSo ? 'Booqashooyinka Maanta' : "Today's Visits"}</span>
                    <Clock className="w-3.5 h-3.5 text-[#1E88E5]" />
                  </div>
                  <div className="text-2xl font-bold text-[#0A2342] tabular-nums">
                    {totalToday !== null ? totalToday.toLocaleString() : '—'}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {isSo ? 'Laga bilaabo 00:00 saaka' : 'Since midnight local time'}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span>{isSo ? 'Wadarta Guud' : 'All-Time Visits'}</span>
                    <Users className="w-3.5 h-3.5 text-[#1E88E5]" />
                  </div>
                  <div className="text-2xl font-bold text-[#0A2342] tabular-nums">
                    {totalAllTime !== null ? totalAllTime.toLocaleString() : '—'}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {isSo
                      ? `${metrics.uniqueVisitors} qof oo gaar ah (200kii u dambeeyay)`
                      : `${metrics.uniqueVisitors} unique in recent stream`}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span>{isSo ? 'Soo Noqoshada' : 'Returning Rate'}</span>
                    <Smartphone className="w-3.5 h-3.5 text-[#1E88E5]" />
                  </div>
                  <div className="text-2xl font-bold text-[#0A2342] tabular-nums">
                    {metrics.returningPct}%
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {isSo
                      ? `${sessions.length} booqasho oo la keydiyay`
                      : `Across latest ${sessions.length} sessions`}
                  </p>
                </div>
              </div>

              {/* Breakdown 2x2 Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. Device Categories & Models */}
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2342]">
                      {isSo
                        ? 'Aaladaha & Noocyada Teleefanka / PC'
                        : 'Devices & Hardware Breakdown'}
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      {sessions.length} {isSo ? 'fadhiga' : 'sessions'}
                    </span>
                  </div>

                  {/* Mobile / Desktop / Tablet bars */}
                  <div className="space-y-2.5 mb-4">
                    {(
                      [
                        {
                          key: 'mobile',
                          label: isSo ? 'Moobil (Mobile)' : 'Mobile',
                          icon: Smartphone,
                          count: metrics.deviceCounts.mobile,
                        },
                        {
                          key: 'desktop',
                          label: isSo ? 'Kumbuyuutar (Desktop)' : 'Desktop',
                          icon: Monitor,
                          count: metrics.deviceCounts.desktop,
                        },
                        {
                          key: 'tablet',
                          label: isSo ? 'Tablet / iPad' : 'Tablet',
                          icon: Tablet,
                          count: metrics.deviceCounts.tablet,
                        },
                      ] as const
                    ).map((item) => {
                      const pct = sessions.length
                        ? Math.round((item.count / sessions.length) * 100)
                        : 0;
                      const IconComp = item.icon;
                      return (
                        <div key={item.key}>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                              <IconComp className="w-3.5 h-3.5 text-[#1E88E5]" />
                              {item.label}
                            </span>
                            <span className="font-semibold text-[#0A2342] tabular-nums">
                              {item.count} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#1E88E5] rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                      {isSo ? 'Aaladaha Ugu Badan' : 'Top Detected Devices'}
                    </div>
                    {metrics.topModels.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {isSo ? 'Weli xog ma jirto' : 'No device data yet'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {metrics.topModels.map(([model, count]) => (
                          <div
                            key={model}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="text-slate-700 truncate pr-2">{model}</span>
                            <span className="font-mono text-slate-600 tabular-nums">
                              {count}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. OS, Browsers & Language */}
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2342] mb-3">
                    {isSo
                      ? 'Nidaamyada (OS), Browsers & Luqadda'
                      : 'Operating Systems, Browsers & Language'}
                  </h4>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        {isSo ? 'Nidaamka (OS)' : 'Operating System'}
                      </div>
                      <div className="space-y-1.5">
                        {metrics.topOS.length === 0 ? (
                          <p className="text-xs text-slate-400">—</p>
                        ) : (
                          metrics.topOS.map(([osName, count]) => (
                            <div
                              key={osName}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-slate-700 truncate pr-2">
                                {osName}
                              </span>
                              <span className="font-mono text-slate-600 tabular-nums">
                                {count}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        Browser
                      </div>
                      <div className="space-y-1.5">
                        {metrics.topBrowsers.length === 0 ? (
                          <p className="text-xs text-slate-400">—</p>
                        ) : (
                          metrics.topBrowsers.map(([br, count]) => (
                            <div
                              key={br}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-slate-700 truncate pr-2">{br}</span>
                              <span className="font-mono text-slate-600 tabular-nums">
                                {count}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                      {isSo ? 'Luqadda la Isticmaalay' : 'Toolkit UI Language'}
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <span className="text-slate-700">
                        Soomaali:{' '}
                        <strong className="text-[#0A2342] tabular-nums">
                          {metrics.langCounts.so}
                        </strong>
                      </span>
                      <span className="text-slate-700">
                        English:{' '}
                        <strong className="text-[#0A2342] tabular-nums">
                          {metrics.langCounts.en}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. Regions / Timezones */}
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center gap-1.5 mb-3">
                    <Globe className="w-3.5 h-3.5 text-[#1E88E5]" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2342]">
                      {isSo ? 'Aagagga Waqtiga (Regions)' : 'Visitor Timezones / Regions'}
                    </h4>
                  </div>
                  <div className="space-y-1.5">
                    {metrics.topTimezones.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {isSo ? 'Weli xog ma jirto' : 'No region data yet'}
                      </p>
                    ) : (
                      metrics.topTimezones.map(([tz, count]) => (
                        <div
                          key={tz}
                          className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-b-0"
                        >
                          <span className="text-slate-700 font-medium">{tz}</span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {count} {isSo ? 'booqasho' : 'visits'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 4. Top Tools Opened */}
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center gap-1.5 mb-3">
                    <Wrench className="w-3.5 h-3.5 text-[#1E88E5]" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2342]">
                      {isSo ? 'Qalabka Ugu Isticmaalka Badan' : 'Most Opened Tools'}
                    </h4>
                  </div>
                  <div className="space-y-1.5">
                    {metrics.topTools.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {isSo
                          ? 'Weli qalab lama furin fadhiyadan'
                          : 'No tool opens recorded yet'}
                      </p>
                    ) : (
                      metrics.topTools.map(([toolId, count]) => (
                        <div
                          key={toolId}
                          className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-b-0"
                        >
                          <span className="text-slate-700 font-medium truncate pr-2">
                            {toolNameMap.get(toolId) || toolId}
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {count}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Live Visitor Table */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2342]">
                      {isSo
                        ? 'Diiwaanka Booqdayaasha Tooska ah (Live Log)'
                        : 'Live Visitor & Device Stream'}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {lastSyncedAt
                        ? `${isSo ? 'Cusbooneysiintii u dambeysay:' : 'Last live sync:'} ${new Date(
                            lastSyncedAt
                          ).toLocaleTimeString()}`
                        : isSo
                        ? 'Ku xiran xogta tooska ah...'
                        : 'Connected to live stream...'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: isSo ? 'Dhammaan' : 'All' },
                        {
                          id: 'online',
                          label: isSo
                            ? `Online (${metrics.onlineCount})`
                            : `Online (${metrics.onlineCount})`,
                        },
                        { id: 'mobile', label: isSo ? 'Moobil' : 'Mobile' },
                        { id: 'desktop', label: isSo ? 'PC / Tablet' : 'Desktop / Tablet' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setFilterTab(tab.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                          filterTab === tab.id
                            ? 'bg-[#0A2342] text-white border-[#0A2342]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-3 font-semibold">
                          {isSo ? 'Xaaladda' : 'Status'}
                        </th>
                        <th className="py-2.5 px-3 font-semibold">
                          {isSo ? 'Aaladda & Shaashadda' : 'Device & Screen'}
                        </th>
                        <th className="py-2.5 px-3 font-semibold">
                          {isSo ? 'OS & Browser' : 'OS & Browser'}
                        </th>
                        <th className="py-2.5 px-3 font-semibold">
                          {isSo ? 'Aagga & Isha' : 'Region & Source'}
                        </th>
                        <th className="py-2.5 px-3 font-semibold">
                          {isSo ? 'Qalabka la Furay' : 'Activity'}
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          {isSo ? 'Tir' : 'Del'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSessions.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-8 text-center text-xs text-slate-400"
                          >
                            {isSo
                              ? 'Ma jiraan booqashooyin ku habboon shaandhayntan.'
                              : 'No visitor sessions match this filter yet.'}
                          </td>
                        </tr>
                      ) : (
                        filteredSessions.map((s) => {
                          const isOnline = nowMs - s.lastSeenAtMs <= ACTIVE_WINDOW_MS;
                          const DeviceIcon =
                            s.deviceType === 'mobile'
                              ? Smartphone
                              : s.deviceType === 'tablet'
                              ? Tablet
                              : Monitor;
                          return (
                            <tr key={s.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      isOnline
                                        ? 'bg-emerald-500 animate-pulse'
                                        : 'bg-slate-300'
                                    }`}
                                  />
                                  <span
                                    className={`font-medium ${
                                      isOnline ? 'text-emerald-700' : 'text-slate-600'
                                    }`}
                                  >
                                    {isOnline
                                      ? 'Online'
                                      : formatRelativeTime(s.lastSeenAtMs, nowMs, isSo)}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  {s.isReturning
                                    ? isSo
                                      ? 'Soo noqday'
                                      : 'Returning'
                                    : isSo
                                    ? 'Cusub'
                                    : 'New'}
                                </div>
                              </td>

                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1.5 font-medium text-[#0A2342]">
                                  <DeviceIcon className="w-3.5 h-3.5 text-[#1E88E5] shrink-0" />
                                  <span>{s.deviceModel}</span>
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                  {s.deviceType.toUpperCase()} • {s.screenRes}
                                </div>
                              </td>

                              <td className="py-2.5 px-3">
                                <div className="text-slate-700 font-medium">{s.os}</div>
                                <div className="text-[10px] text-slate-500">
                                  {s.browser} ({s.appLanguage.toUpperCase()})
                                </div>
                              </td>

                              <td className="py-2.5 px-3">
                                <div className="text-slate-700">{s.timezone}</div>
                                <div className="text-[10px] text-slate-400">
                                  {s.referrer}
                                </div>
                              </td>

                              <td className="py-2.5 px-3">
                                <div className="text-slate-700">
                                  {s.toolsOpenedCount > 0 ? (
                                    <span className="font-medium text-[#0A2342]">
                                      {s.toolsUsed
                                        .slice(0, 3)
                                        .map((id) => toolNameMap.get(id) || id)
                                        .join(', ')}
                                      {s.toolsUsed.length > 3
                                        ? ` +${s.toolsUsed.length - 3}`
                                        : ''}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">
                                      {isSo ? 'Bogga hore' : 'Browsing home'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  {s.pageViews} {isSo ? 'actions' : 'views'} •{' '}
                                  {new Date(s.createdAtMs).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </div>
                              </td>

                              <td className="py-2.5 px-3 text-right">
                                <button
                                  onClick={() => void handleDeleteSession(s.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                                  title={isSo ? 'Tirtir' : 'Delete'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <span>
            {isOwner
              ? `${isSo ? 'Maamule xaqiijisan:' : 'Verified owner:'} ${user?.email}`
              : isSo
              ? 'Xogta waxaa ilaaliya xeerarka Firestore Security'
              : 'Protected by server-enforced Firestore Security Rules'}
          </span>
          <button
            onClick={onClose}
            className="px-3 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
          >
            {isSo ? 'Xir' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
