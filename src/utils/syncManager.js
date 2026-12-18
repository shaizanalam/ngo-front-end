/**
 * syncManager — RescuePulse
 *
 * A lightweight offline-first sync utility.
 *
 * Strategy:
 *   - Outgoing mutations that fail (network offline / 5xx) are queued in
 *     IndexedDB under the key `rescuepulse-sync-queue`.
 *   - When the browser comes back online the queue is drained in FIFO order,
 *     retrying each request against the backend.
 *   - Each entry carries a unique id, the request descriptor, and a retry count
 *     so we can cap retries and surface errors to the user if needed.
 *
 * Usage:
 *   import { enqueueRequest, drainQueue, startSyncListener } from '../utils/syncManager';
 *
 *   // Queue a failed mutation
 *   await enqueueRequest({ url: '/api/rescues', method: 'POST', body: payload });
 *
 *   // Start the online-listener once (call from main.jsx or App.jsx)
 *   startSyncListener();
 */

const DB_NAME = 'rescuepulse-db';
const STORE_NAME = 'sync-queue';
const DB_VERSION = 1;
const MAX_RETRIES = 3;

// ── IndexedDB helpers ─────────────────────────────────────────────────────────

const openDB = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const withStore = async (mode, callback) => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const store = tx.objectStore(STORE_NAME);
    const result = callback(store);
    tx.oncomplete = () => resolve(result?.result ?? null);
    tx.onerror = () => reject(tx.error);
  });
};

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Add a failed request to the persistent sync queue.
 * @param {{ url: string, method: string, body?: any, headers?: object }} requestDescriptor
 */
export const enqueueRequest = async (requestDescriptor) => {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    retries: 0,
    enqueuedAt: new Date().toISOString(),
    request: requestDescriptor,
  };

  await withStore('readwrite', (store) => store.add(entry));
  console.info('[SyncManager] Queued request:', entry.id);
};

/**
 * Returns all queued entries without removing them.
 * @returns {Promise<Array>}
 */
export const getQueue = async () => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

/**
 * Remove a single entry from the queue by its id.
 * @param {string} id
 */
const removeEntry = async (id) => {
  await withStore('readwrite', (store) => store.delete(id));
};

/**
 * Update the retry count for an entry.
 * @param {{ id: string, retries: number }} entry
 */
const incrementRetry = async (entry) => {
  await withStore('readwrite', (store) =>
    store.put({ ...entry, retries: entry.retries + 1 })
  );
};

/**
 * Drain the queue — attempt every pending request in order.
 * Successful requests are removed; failed ones increment their retry counter.
 * Entries that exceed MAX_RETRIES are dropped with a warning.
 */
export const drainQueue = async () => {
  const queue = await getQueue();
  if (queue.length === 0) return;

  console.info(`[SyncManager] Draining ${queue.length} queued request(s)…`);

  for (const entry of queue) {
    // Drop entries that exceeded the retry cap
    if (entry.retries >= MAX_RETRIES) {
      console.warn('[SyncManager] Dropping entry after max retries:', entry.id);
      await removeEntry(entry.id);
      continue;
    }

    try {
      const { url, method = 'POST', body, headers = {} } = entry.request;
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'include',
      });

      if (res.ok) {
        await removeEntry(entry.id);
        console.info('[SyncManager] ✅ Synced:', entry.id);
      } else {
        await incrementRetry(entry);
        console.warn(`[SyncManager] ⚠️  ${res.status} — will retry: ${entry.id}`);
      }
    } catch (err) {
      await incrementRetry(entry);
      console.error('[SyncManager] Network error — will retry:', entry.id, err.message);
    }
  }
};

/**
 * Register the browser's online event listener so the queue drains
 * automatically when the device reconnects.
 * Call this ONCE from main.jsx or App.jsx at startup.
 */
export const startSyncListener = () => {
  window.addEventListener('online', () => {
    console.info('[SyncManager] Back online — draining queue…');
    drainQueue();
  });

  // Also attempt a drain immediately in case we start while already online
  if (navigator.onLine) {
    drainQueue();
  }
};

