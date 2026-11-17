import { useState, useEffect, useCallback } from 'react';

/**
 * MeloTwo SHEQ Offline Synchronization Engine
 * Pure TypeScript & Native IndexedDB solution for offline safety audits,
 * inspections, photographic/voice defect evidence, CCP #4 readings,
 * and Pre-Shift Visual DTRA Gate clearance.
 */

export interface PendingSyncItem {
  id?: number;
  timestamp: number;
  endpoint: string;
  payload: any;
  retryCount: number;
  status: 'pending' | 'syncing' | 'failed';
  errorDetails?: string;
}

export interface VisualCheckEvidenceRecord {
  id: string; // e.g., `${sector}:${checkId}` or `'dtra_gate_clearance'` or `'ccp4_latest'`
  category: 'check_result' | 'dtra_gate' | 'ccp4_thermal' | 'defect_evidence';
  sectorId?: string;
  checkId?: string;
  status?: 'PASS' | 'FAIL' | 'PENDING';
  photoBase64?: string;
  audioBase64?: string;
  audioMimeType?: string;
  voiceLanguage?: string;
  rawTranscript?: string;
  formalEnglishCapa?: string;
  statutoryReference?: string;
  temperatureC?: number;
  dtraGateData?: {
    clearedAt: string;
    shiftId: string;
    shaftName: string;
    ppeReady: boolean;
    gasReady: boolean;
    equipmentReady: boolean;
    qrDataUrl: string;
    sealHash: string;
  };
  updatedAt: number;
  syncedToServer: boolean;
}

const DB_NAME = 'MeloTwo_Offline_DB';
const DB_VERSION = 2;
const STORE_NAME = 'pending_logs';
const EVIDENCE_STORE_NAME = 'visual_evidence_cache';

let dbInstance: IDBDatabase | null = null;
const listeners = new Set<() => void>();

function notifySubscribers() {
  listeners.forEach(cb => cb());
}

/**
 * Initialize IndexedDB Object Stores (pending_logs + visual_evidence_cache)
 */
export function initDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (dbInstance) {
      resolve(dbInstance);
      return;
    }

    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('endpoint', 'endpoint', { unique: false });
      }
      if (!db.objectStoreNames.contains(EVIDENCE_STORE_NAME)) {
        const evStore = db.createObjectStore(EVIDENCE_STORE_NAME, { keyPath: 'id' });
        evStore.createIndex('category', 'category', { unique: false });
        evStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;

      dbInstance.onversionchange = () => {
        dbInstance?.close();
        dbInstance = null;
      };

      resolve(dbInstance);
    };

    request.onerror = (event) => {
      const error = (event.target as IDBOpenDBRequest).error;
      reject(error || new Error('Failed to open IndexedDB'));
    };
  });
}

/**
 * Cache visual inspection evidence, photos, voice recordings, CCP #4 temperatures, or Pre-Shift DTRA clearance in IndexedDB.
 */
export async function saveVisualEvidenceOffline(record: VisualCheckEvidenceRecord): Promise<void> {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(EVIDENCE_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(EVIDENCE_STORE_NAME);
      const request = store.put({
        ...record,
        updatedAt: Date.now()
      });

      request.onsuccess = () => {
        notifySubscribers();
        resolve();
      };

      request.onerror = () => {
        reject(request.error || new Error('Failed to save visual evidence to IndexedDB'));
      };
    });
  } catch (err) {
    console.error('[OfflineSync] Error saving visual evidence:', err);
  }
}

/**
 * Retrieve a specific cached visual evidence record by ID from IndexedDB.
 */
export async function getVisualEvidenceById(id: string): Promise<VisualCheckEvidenceRecord | null> {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(EVIDENCE_STORE_NAME, 'readonly');
      const store = transaction.objectStore(EVIDENCE_STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Retrieve all cached visual evidence records (optionally filtered by category).
 */
export async function getAllVisualEvidence(category?: VisualCheckEvidenceRecord['category']): Promise<VisualCheckEvidenceRecord[]> {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(EVIDENCE_STORE_NAME, 'readonly');
      const store = transaction.objectStore(EVIDENCE_STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const all: VisualCheckEvidenceRecord[] = request.result || [];
        resolve(category ? all.filter(r => r.category === category) : all);
      };
      request.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

/**
 * Save a safety audit/form submission offline into IndexedDB when connectivity is lost.
 */
export async function saveLogOffline(data: any, endpoint: string = '/api/audit/sync'): Promise<number> {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      const record: Omit<PendingSyncItem, 'id'> = {
        timestamp: Date.now(),
        endpoint,
        payload: data,
        retryCount: 0,
        status: 'pending'
      };

      const request = store.add(record);

      request.onsuccess = (event) => {
        const generatedId = (event.target as IDBRequest).result as number;
        notifySubscribers();

        if (navigator.onLine) {
          syncPendingLogs(endpoint).catch(() => {});
        }

        resolve(generatedId);
      };

      request.onerror = (event) => {
        reject((event.target as IDBRequest).error || new Error('Failed to save log offline'));
      };
    });
  } catch (err) {
    console.error('[OfflineSync] Error saving log to IndexedDB:', err);
    throw err;
  }
}

/**
 * Get all current pending offline logs.
 */
export async function getPendingLogs(): Promise<PendingSyncItem[]> {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        resolve(request.result || []);
      };

      request.onerror = () => {
        reject(request.error || new Error('Failed to read pending logs'));
      };
    });
  } catch {
    return [];
  }
}

/**
 * Count total pending sync records.
 */
export async function getPendingCount(): Promise<number> {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.count();

      request.onsuccess = () => {
        resolve(request.result || 0);
      };

      request.onerror = () => {
        resolve(0);
      };
    });
  } catch {
    return 0;
  }
}

/**
 * Delete a synced record from IndexedDB.
 */
async function deletePendingLog(id: number): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => {
      notifySubscribers();
      resolve();
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/**
 * Update a record status/retry count.
 */
async function updatePendingLog(item: PendingSyncItem): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(item);

    request.onsuccess = () => {
      notifySubscribers();
      resolve();
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

let isSyncingActive = false;

/**
 * Automatically or manually flushes pending offline logs to the server.
 */
export async function syncPendingLogs(defaultEndpoint: string = '/api/audit/sync'): Promise<{ synced: number; failed: number }> {
  if (!navigator.onLine || isSyncingActive) {
    return { synced: 0, failed: 0 };
  }

  isSyncingActive = true;
  let syncedCount = 0;
  let failedCount = 0;

  try {
    const pendingLogs = await getPendingLogs();
    if (pendingLogs.length === 0) {
      isSyncingActive = false;
      return { synced: 0, failed: 0 };
    }

    for (const item of pendingLogs) {
      if (!item.id) continue;

      const targetEndpoint = item.endpoint || defaultEndpoint;

      try {
        item.status = 'syncing';
        await updatePendingLog(item);

        const response = await fetch(targetEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-MeloTwo-Offline-Sync': 'true',
            'X-MeloTwo-Sync-Timestamp': item.timestamp.toString()
          },
          body: JSON.stringify(item.payload)
        });

        if (response.ok) {
          const responseData = await response.json().catch(() => null);
          // If this was a queued multilingual voice-to-CAPA record, update the local visual_evidence_cache with the formal English translation
          if (targetEndpoint === '/api/voice-to-capa' && responseData?.formalCapaDescription && item.payload?.evidenceRecordId) {
            const existing = await getVisualEvidenceById(item.payload.evidenceRecordId);
            if (existing) {
              await saveVisualEvidenceOffline({
                ...existing,
                rawTranscript: responseData.originalTranscript || existing.rawTranscript,
                formalEnglishCapa: responseData.formalCapaDescription,
                statutoryReference: responseData.statutoryReference,
                syncedToServer: true
              });
            }
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('melotwo_voice_capa_synced', { detail: { payload: item.payload, result: responseData } }));
            }
          }
          await deletePendingLog(item.id);
          syncedCount++;
        } else {
          item.retryCount = (item.retryCount || 0) + 1;
          item.status = item.retryCount > 5 ? 'failed' : 'pending';
          item.errorDetails = `HTTP ${response.status}: ${response.statusText}`;
          await updatePendingLog(item);
          failedCount++;
        }
      } catch (err: any) {
        item.retryCount = (item.retryCount || 0) + 1;
        item.status = item.retryCount > 5 ? 'failed' : 'pending';
        item.errorDetails = err.message || 'Network exception during sync';
        await updatePendingLog(item);
        failedCount++;
      }
    }
  } finally {
    isSyncingActive = false;
    notifySubscribers();
  }

  return { synced: syncedCount, failed: failedCount };
}

/**
 * Attach global event listeners for seamless background synchronization.
 */
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    console.log('[OfflineSync] Network status changed to ONLINE. Initializing queue flush...');
    notifySubscribers();
    syncPendingLogs().catch(err => console.error('[OfflineSync] Auto-sync exception:', err));
  });

  window.addEventListener('offline', () => {
    console.log('[OfflineSync] Network status changed to OFFLINE. Offline engine active.');
    notifySubscribers();
  });

  initDB().catch(() => {});
}

/**
 * Lightweight React Hook providing online/offline status and pending sync queue metrics.
 */
export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const refreshState = useCallback(async () => {
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }
    const count = await getPendingCount();
    setPendingCount(count);
  }, []);

  useEffect(() => {
    refreshState();

    const handleNetworkChange = () => {
      refreshState();
    };

    window.addEventListener('online', handleNetworkChange);
    window.addEventListener('offline', handleNetworkChange);

    listeners.add(refreshState);

    return () => {
      window.removeEventListener('online', handleNetworkChange);
      window.removeEventListener('offline', handleNetworkChange);
      listeners.delete(refreshState);
    };
  }, [refreshState]);

  const triggerManualSync = useCallback(async (endpoint?: string) => {
    setIsSyncing(true);
    try {
      const result = await syncPendingLogs(endpoint);
      await refreshState();
      return result;
    } finally {
      setIsSyncing(false);
    }
  }, [refreshState]);

  return {
    isOnline,
    pendingCount,
    isSyncing,
    syncNow: triggerManualSync,
    saveOffline: saveLogOffline,
    saveVisualEvidence: saveVisualEvidenceOffline,
    getVisualEvidenceById,
    getAllVisualEvidence,
    getPendingLogs
  };
}
