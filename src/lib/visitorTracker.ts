import { doc, setDoc, updateDoc, serverTimestamp, increment } from 'firebase/firestore';
import { db } from './firebase';
import { detectDeviceInfo } from './deviceTelemetry';
import { Language } from '../types';

const VISITOR_ID_KEY = 'sst_visitor_uid_v1';
const VISITOR_SEEN_KEY = 'sst_visitor_seen_v1';
const SESSION_ID_KEY = 'sst_session_id_v1';
const SESSION_SECRET_KEY = 'sst_session_secret_v1';
const SESSION_TOOLS_KEY = 'sst_session_tools_v1';

const MAX_HEARTBEATS = 40;
const HEARTBEAT_INTERVAL_MS = 45_000;

function generateSafeId(prefix: string, length = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const array = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(array);
  } else {
    for (let i = 0; i < length; i++) {
      array[i] = Math.floor(Math.random() * 256);
    }
  }
  let result = `${prefix}_`;
  for (let i = 0; i < length; i++) {
    result += chars[array[i] % chars.length];
  }
  return result;
}

function getOrCreateVisitorId(): { visitorId: string; isReturning: boolean } {
  try {
    const existingId = localStorage.getItem(VISITOR_ID_KEY);
    const hasVisitedBefore = localStorage.getItem(VISITOR_SEEN_KEY) === '1';
    if (existingId && /^[a-zA-Z0-9_-]{8,64}$/.test(existingId)) {
      return { visitorId: existingId, isReturning: hasVisitedBefore };
    }
    const newId = generateSafeId('vis', 20);
    localStorage.setItem(VISITOR_ID_KEY, newId);
    return { visitorId: newId, isReturning: false };
  } catch {
    return { visitorId: generateSafeId('vis', 20), isReturning: false };
  }
}

class LiveVisitorTracker {
  private sessionId: string | null = null;
  private sessionSecret: string | null = null;
  private initialized = false;
  private creating = false;
  private heartbeatTimer: number | null = null;
  private heartbeatCount = 0;
  private lastTool = 'none';
  private toolsUsed: string[] = [];
  private appLanguage: Language = 'so';
  private lastActivityPing = 0;

  public async init(initialLang: Language): Promise<void> {
    if (this.initialized || this.creating) return;
    this.creating = true;
    this.appLanguage = initialLang;

    try {
      const { visitorId, isReturning } = getOrCreateVisitorId();
      const device = detectDeviceInfo();

      let existingSessionId: string | null = null;
      let existingSecret: string | null = null;
      let savedTools: string[] = [];
      try {
        existingSessionId = sessionStorage.getItem(SESSION_ID_KEY);
        existingSecret = sessionStorage.getItem(SESSION_SECRET_KEY);
        const rawTools = sessionStorage.getItem(SESSION_TOOLS_KEY);
        if (rawTools) {
          const parsed = JSON.parse(rawTools);
          if (Array.isArray(parsed)) {
            savedTools = parsed
              .filter((t): t is string => typeof t === 'string' && t.length <= 64)
              .slice(0, 15);
          }
        }
      } catch {
        // Ignore sessionStorage restrictions
      }

      if (
        existingSessionId &&
        existingSecret &&
        /^[a-zA-Z0-9_-]{12,128}$/.test(existingSessionId) &&
        /^[a-zA-Z0-9_-]{12,64}$/.test(existingSecret)
      ) {
        this.sessionId = existingSessionId;
        this.sessionSecret = existingSecret;
        this.toolsUsed = savedTools;
        if (savedTools.length > 0) {
          this.lastTool = savedTools[savedTools.length - 1];
        }
        try {
          await updateDoc(doc(db, 'visitor_sessions', this.sessionId), {
            lastSeenAt: serverTimestamp(),
            appLanguage: this.appLanguage,
            pageViews: increment(1),
          });
          this.initialized = true;
          this.lastActivityPing = Date.now();
          this.startHeartbeat();
          return;
        } catch {
          // Existing session doc unavailable or expired, create a fresh session below
        }
      }

      const newSessionId = generateSafeId('sess', 24);
      const newSecret = generateSafeId('sec', 24);

      this.sessionId = newSessionId;
      this.sessionSecret = newSecret;
      this.lastTool = 'none';
      this.toolsUsed = [];

      await setDoc(doc(db, 'visitor_sessions', newSessionId), {
        visitorId,
        sessionSecret: newSecret,
        deviceType: device.deviceType,
        deviceModel: device.deviceModel,
        os: device.os,
        browser: device.browser,
        screenRes: device.screenRes,
        language: device.language,
        appLanguage: this.appLanguage,
        timezone: device.timezone,
        referrer: device.referrer,
        isReturning,
        pageViews: 1,
        toolsOpenedCount: 0,
        lastTool: 'none',
        toolsUsed: [],
        createdAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });

      try {
        sessionStorage.setItem(SESSION_ID_KEY, newSessionId);
        sessionStorage.setItem(SESSION_SECRET_KEY, newSecret);
        sessionStorage.setItem(SESSION_TOOLS_KEY, JSON.stringify([]));
        localStorage.setItem(VISITOR_SEEN_KEY, '1');
      } catch {
        // Ignore storage restrictions
      }

      this.initialized = true;
      this.lastActivityPing = Date.now();
      this.startHeartbeat();
    } catch (err) {
      // Telemetry fails silently for public users so it never interrupts toolkit usage
      console.warn('Visitor tracking skipped:', err);
    } finally {
      this.creating = false;
    }
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
    }

    this.heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void this.sendHeartbeat();
      }
    }, HEARTBEAT_INTERVAL_MS);

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = (): void => {
    if (
      document.visibilityState === 'visible' &&
      Date.now() - this.lastActivityPing > 25_000
    ) {
      void this.sendHeartbeat();
    }
  };

  private async sendHeartbeat(): Promise<void> {
    if (!this.initialized || !this.sessionId || !this.sessionSecret) return;
    if (this.heartbeatCount >= MAX_HEARTBEATS) return;

    this.heartbeatCount += 1;
    this.lastActivityPing = Date.now();

    try {
      await updateDoc(doc(db, 'visitor_sessions', this.sessionId), {
        lastSeenAt: serverTimestamp(),
        appLanguage: this.appLanguage,
      });
    } catch {
      // Fail silently
    }
  }

  public async trackToolOpen(toolId: string): Promise<void> {
    const cleanId = toolId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!cleanId) return;

    this.lastTool = cleanId;
    if (!this.toolsUsed.includes(cleanId) && this.toolsUsed.length < 15) {
      this.toolsUsed = [...this.toolsUsed, cleanId];
      try {
        sessionStorage.setItem(SESSION_TOOLS_KEY, JSON.stringify(this.toolsUsed));
      } catch {
        // Ignore storage restrictions
      }
    }

    if (!this.initialized || !this.sessionId) return;
    this.lastActivityPing = Date.now();

    try {
      await updateDoc(doc(db, 'visitor_sessions', this.sessionId), {
        lastSeenAt: serverTimestamp(),
        lastTool: this.lastTool,
        toolsOpenedCount: increment(1),
        pageViews: increment(1),
        toolsUsed: this.toolsUsed,
      });
    } catch {
      // Fail silently
    }
  }

  public async trackLanguageChange(lang: Language): Promise<void> {
    if (this.appLanguage === lang) return;
    this.appLanguage = lang;
    if (!this.initialized || !this.sessionId) return;

    try {
      await updateDoc(doc(db, 'visitor_sessions', this.sessionId), {
        lastSeenAt: serverTimestamp(),
        appLanguage: lang,
      });
    } catch {
      // Fail silently
    }
  }

  public destroy(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
}

export const visitorTracker = new LiveVisitorTracker();
