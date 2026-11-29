import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

interface SwNotificationAction {
  action: string;
  title: string;
}

interface SwWindowClient {
  url: string;
  focused?: boolean;
  focus?: () => Promise<SwWindowClient>;
  postMessage: (message: unknown) => void;
}

interface SwClients {
  claim: () => Promise<void>;
  matchAll: (opts?: { type?: string; includeUncontrolled?: boolean }) => Promise<SwWindowClient[]>;
  openWindow?: (url: string) => Promise<SwWindowClient | null>;
}

interface SwRegistration {
  showNotification: (
    title: string,
    options?: NotificationOptions & { actions?: SwNotificationAction[] }
  ) => Promise<void>;
}

interface SwGlobalScope {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  skipWaiting: () => Promise<void>;
  clients: SwClients;
  registration: SwRegistration;
  addEventListener: (type: string, listener: (event: any) => void) => void;
}

const sw = self as unknown as SwGlobalScope;

// Clean up outdated precaches & precache build assets
cleanupOutdatedCaches();
precacheAndRoute((self as unknown as SwGlobalScope).__WB_MANIFEST);

sw.addEventListener('install', () => {
  void sw.skipWaiting();
});

sw.addEventListener('activate', (event: { waitUntil: (p: Promise<unknown>) => void }) => {
  event.waitUntil(
    Promise.all([sw.clients.claim(), checkAndTriggerSixAmSadaqah()]).then(() => {
      scheduleNextSixAmTimer();
    })
  );
});

// Runtime caching strategies preserved from VitePWA config
registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/api\.alquran\.cloud\/.*/i,
  new StaleWhileRevalidate({
    cacheName: 'quran-api-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 250, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/api\.quran\.com\/.*/i,
  new StaleWhileRevalidate({
    cacheName: 'tafsir-api-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /\/api\/tafsir\/.*/i,
  new StaleWhileRevalidate({
    cacheName: 'local-tafsir-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/cdn\.jsdelivr\.net\/gh\/.*/i,
  new CacheFirst({
    cacheName: 'hadith-cdn-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/raw\.githubusercontent\.com\/fawazahmed0\/quran-api\/.*/i,
  new StaleWhileRevalidate({
    cacheName: 'roman-urdu-quran-api-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/(everyayah\.com|cdn\.islamic\.network|cdn\.mp3quran\.net|download\.quranicaudio\.com)\/.*/i,
  new CacheFirst({
    cacheName: 'quran-audio-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 250, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/api\.aladhan\.com\/.*/i,
  new NetworkFirst({
    cacheName: 'aladhan-timings-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 14 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// =========================================================================
// Automated 6:00 AM Sadaqah Jariyah Local Notification Loop (SW Context)
// =========================================================================
const DB_NAME = 'tas_offline_db_v1';
const DB_VERSION = 2;
const KV_STORE = 'kv';
const SW_SADAQAH_FIRED_KEY = 'tas_sw_sadaqah_fired_date_v1';
const SW_SADAQAH_CONFIG_KEY = 'tas_sw_sadaqah_config_v1';
const SADAQAH_TITLE = 'Share The Authentic Sunnah — Sadaqah Jariyah 🌙';
const SADAQAH_BODY =
  'Start your morning with continuous reward! Click here to share the application link directly from your dashboard.';

let sixAmTimerId: number | null = null;

function getLocalTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function openSwDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const stores = ['kv', 'surahs', 'hadiths', 'tafsirs', 'salah'];
      for (const name of stores) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function swIdbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openSwDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(KV_STORE, 'readonly');
      const req = tx.objectStore(KV_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function swIdbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openSwDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(KV_STORE, 'readwrite');
      tx.objectStore(KV_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  }
}

async function checkAndTriggerSixAmSadaqah(): Promise<void> {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      return;
    }

    const config = await swIdbGet<{ enabled?: boolean }>(SW_SADAQAH_CONFIG_KEY);
    if (!config?.enabled) return;

    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();

    // Trigger strictly at 06:00 AM local time (within the 06:00 - 06:09 window)
    if (hour !== 6 || minute > 9) return;

    const today = getLocalTodayKey(now);
    const lastFiredDate = await swIdbGet<string>(SW_SADAQAH_FIRED_KEY);
    if (lastFiredDate === today) return;

    await swIdbSet(SW_SADAQAH_FIRED_KEY, today);
    await sw.registration.showNotification(SADAQAH_TITLE, {
      body: SADAQAH_BODY,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'tas-sadaqah-6am',
      data: { action: 'share-sadaqah', url: '/?action=share-sadaqah' },
    });
  } catch {
    // ignore background check failure
  }
}

function scheduleNextSixAmTimer(): void {
  if (sixAmTimerId !== null) {
    clearTimeout(sixAmTimerId);
    sixAmTimerId = null;
  }
  const now = new Date();
  const nextSixAm = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    6,
    0,
    0,
    0
  );
  if (now.getTime() >= nextSixAm.getTime()) {
    nextSixAm.setDate(nextSixAm.getDate() + 1);
  }
  const delayMs = Math.max(1000, nextSixAm.getTime() - now.getTime());
  sixAmTimerId = setTimeout(() => {
    void checkAndTriggerSixAmSadaqah().finally(() => {
      scheduleNextSixAmTimer();
    });
  }, delayMs) as unknown as number;
}

sw.addEventListener('message', (event: { data?: { type?: string; enabled?: boolean }; waitUntil?: (p: Promise<unknown>) => void }) => {
  if (event.data?.type === 'SYNC_SADAQAH_SCHEDULE') {
    const enabled = Boolean(event.data.enabled);
    const p = swIdbSet(SW_SADAQAH_CONFIG_KEY, { enabled }).then(() => {
      if (enabled) {
        scheduleNextSixAmTimer();
        return checkAndTriggerSixAmSadaqah();
      }
      if (sixAmTimerId !== null) {
        clearTimeout(sixAmTimerId);
        sixAmTimerId = null;
      }
      return undefined;
    });
    event.waitUntil?.(p);
  } else if (event.data?.type === 'CHECK_SADAQAH_6AM') {
    event.waitUntil?.(checkAndTriggerSixAmSadaqah());
  }
});

sw.addEventListener('periodicsync', (event: { tag?: string; waitUntil: (p: Promise<unknown>) => void }) => {
  if (event.tag === 'sadaqah-daily-6am') {
    event.waitUntil(
      checkAndTriggerSixAmSadaqah().then(() => {
        scheduleNextSixAmTimer();
      })
    );
  }
});

sw.addEventListener(
  'notificationclick',
  (event: {
    notification: { close: () => void; data?: { action?: string; url?: string } };
    waitUntil: (p: Promise<unknown>) => void;
  }) => {
    event.notification.close();
    const targetUrl = event.notification.data?.url || '/?action=share-sadaqah';
    const isSadaqah = event.notification.data?.action === 'share-sadaqah';

    event.waitUntil(
      sw.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then(async (clientList) => {
          for (const client of clientList) {
            if ('focus' in client && typeof client.focus === 'function') {
              await client.focus();
            }
            if (isSadaqah) {
              client.postMessage({ type: 'OPEN_SADAQAH_SHARE' });
            }
            return;
          }
          if (sw.clients.openWindow) {
            await sw.clients.openWindow(targetUrl);
          }
        })
    );
  }
);
