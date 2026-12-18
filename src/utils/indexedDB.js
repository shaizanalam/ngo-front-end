/**
 * indexedDB.js — RescuePulse Offline Cache & Mutation Store
 *
 * Provides:
 *   1. Response caching for GET requests (offline reads)
 *   2. Request queueing for POST / PUT / PATCH / DELETE mutations (offline writes)
 *   3. Auto-sync queue drain integration
 */

const DB_NAME = 'rescuepulse-offline-db';
const DB_VERSION = 2;
const CACHE_STORE = 'response-cache';
const QUEUE_STORE = 'mutation-queue';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// ── Database Initialization ──────────────────────────────────────────────────
const openDB = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE, { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const withStore = async (storeName, mode, callback) => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = callback(store);
    tx.oncomplete = () => resolve(req?.result ?? null);
    tx.onerror = () => reject(tx.error);
  });
};

// ── GET Response Caching ─────────────────────────────────────────────────────
/**
 * Retrieve a cached response by its request key.
 * @param {string} cacheKey
 * @returns {Promise<any|null>}
 */
export const getCachedResponse = async (cacheKey) => {
  try {
    const record = await withStore(CACHE_STORE, 'readonly', (store) =>
      store.get(cacheKey)
    );

    if (!record) return null;

    // Invalidate stale cache
    if (Date.now() - record.timestamp > CACHE_TTL_MS) {
      withStore(CACHE_STORE, 'readwrite', (store) => store.delete(cacheKey)).catch(() => {});
      return null;
    }

    return record.data;
  } catch (err) {
    console.warn('[IndexedDB] Cache read failed:', err);
    return null;
  }
};

/**
 * Cache a successful GET response.
 * @param {string} cacheKey
 * @param {any} data
 */
export const setCachedResponse = async (cacheKey, data) => {
  try {
    await withStore(CACHE_STORE, 'readwrite', (store) =>
      store.put({
        key: cacheKey,
        data,
        timestamp: Date.now(),
      })
    );
  } catch (err) {
    console.warn('[IndexedDB] Cache write failed:', err);
  }
};

// ── Mutation Request Queueing (Offline Writes) ────────────────────────────────
/**
 * Queue a failed or offline mutation request.
 * @param {{ url: string, method: string, data?: any, headers?: object }} request
 */
export const addQueuedRequest = async (request) => {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    retries: 0,
    timestamp: Date.now(),
    url: request.url,
    method: request.method?.toLowerCase() || 'post',
    data: request.data,
    headers: request.headers || {},
  };

  await withStore(QUEUE_STORE, 'readwrite', (store) => store.add(entry));
  console.info('[IndexedDB] Offline request queued:', entry.id, entry.method.toUpperCase(), entry.url);
  return entry;
};

/**
 * Get all queued requests.
 * @returns {Promise<Array>}
 */
export const getQueuedRequests = async () => {
  try {
    return await withStore(QUEUE_STORE, 'readonly', (store) => store.getAll());
  } catch {
    return [];
  }
};

/**
 * Delete a processed request from the queue.
 * @param {string} id
 */
export const removeQueuedRequest = async (id) => {
  try {
    await withStore(QUEUE_STORE, 'readwrite', (store) => store.delete(id));
  } catch (err) {
    console.warn('[IndexedDB] Queue delete failed:', err);
  }
};

