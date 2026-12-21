import type { Attachment, SessionSettings, Transaction } from '../types/debt';

const TRANSACTIONS_KEY = 'debtnote_session_transactions_v1';
const SETTINGS_KEY = 'debtnote_session_settings_v1';
const EXPORTED_KEY = 'debtnote_session_has_unexported_v1';
const IDB_NAME = 'debtnote_temp_blobs_v1';
const IDB_STORE = 'attachments';

// In-memory attachment cache so previews & PDF generation are instant
const memoryBlobCache = new Map<string, string>();

export const DEFAULT_SETTINGS: SessionSettings = {
  theme: 'light',
  defaultCurrency: 'IDR',
  bankInfo: {
    bankName: '',
    accountNumber: '',
    accountHolder: '',
  },
  paymentInstructions:
    'Mohon cantumkan nomor transaksi pada berita transfer dan kirimkan bukti pembayaran untuk pencatatan kuitansi.',
  lenderSignature: null,
  borrowerSignature: null,
};

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutBlob(id: string, dataUrl: string): Promise<boolean> {
  memoryBlobCache.set(id, dataUrl);
  const db = await openBlobDb();
  if (!db) return true; // Keep in-memory safely when IndexedDB unavailable
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, id);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbGetBlob(id: string): Promise<string | null> {
  const cached = memoryBlobCache.get(id);
  if (cached) return cached;
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        const val = typeof req.result === 'string' ? req.result : null;
        if (val) memoryBlobCache.set(id, val);
        db.close();
        resolve(val);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbClearAllBlobs(): Promise<void> {
  memoryBlobCache.clear();
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function stripAttachmentBlob(att: Attachment): Attachment {
  if (att.dataUrl) {
    memoryBlobCache.set(att.id, att.dataUrl);
  }
  return { ...att, dataUrl: '' };
}

function stripLargeBlobsForSessionStorage(transactions: Transaction[]): Transaction[] {
  return transactions.map((trx) => ({
    ...trx,
    attachments: (trx.attachments || []).map(stripAttachmentBlob),
    payments: (trx.payments || []).map((p) => ({
      ...p,
      attachment: p.attachment ? stripAttachmentBlob(p.attachment) : p.attachment,
    })),
  }));
}

export function loadSessionTransactions(): Transaction[] {
  try {
    const raw = window.sessionStorage.getItem(TRANSACTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Attach any already-cached blobs synchronously
    return parsed.map((trx: Transaction) => ({
      ...trx,
      attachments: (trx.attachments || []).map((att) => ({
        ...att,
        dataUrl: att.dataUrl || memoryBlobCache.get(att.id) || '',
      })),
      payments: (trx.payments || []).map((p) => ({
        ...p,
        attachment: p.attachment
          ? {
              ...p.attachment,
              dataUrl: p.attachment.dataUrl || memoryBlobCache.get(p.attachment.id) || '',
            }
          : p.attachment,
      })),
    }));
  } catch {
    return [];
  }
}

/**
 * Hydrates attachment dataUrls from session-local IndexedDB after page reload
 * within the same browser session without risking sessionStorage QuotaExceededError.
 */
export async function hydrateTransactionBlobs(
  transactions: Transaction[]
): Promise<{ transactions: Transaction[]; restoredCount: number }> {
  let restoredCount = 0;
  const next = await Promise.all(
    transactions.map(async (trx) => {
      const attachments = await Promise.all(
        (trx.attachments || []).map(async (att) => {
          if (att.dataUrl) return att;
          const blob = await idbGetBlob(att.id);
          if (blob) {
            restoredCount += 1;
            return { ...att, dataUrl: blob };
          }
          return att;
        })
      );
      const payments = await Promise.all(
        (trx.payments || []).map(async (p) => {
          if (!p.attachment || p.attachment.dataUrl) return p;
          const blob = await idbGetBlob(p.attachment.id);
          if (blob) {
            restoredCount += 1;
            return { ...p, attachment: { ...p.attachment, dataUrl: blob } };
          }
          return p;
        })
      );
      return { ...trx, attachments, payments };
    })
  );
  return { transactions: next, restoredCount };
}

/**
 * Saves transaction metadata in sessionStorage and offloads large image/PDF
 * payloads to local ephemeral IndexedDB so multiple smartphone photos never
 * crash sessionStorage quota limits.
 */
export function saveSessionTransactions(
  transactions: Transaction[]
): { ok: boolean; error?: string } {
  try {
    // Persist attachment payloads asynchronously into IndexedDB
    for (const trx of transactions) {
      for (const att of trx.attachments || []) {
        if (att.dataUrl) {
          void idbPutBlob(att.id, att.dataUrl);
        }
      }
      for (const p of trx.payments || []) {
        if (p.attachment?.dataUrl) {
          void idbPutBlob(p.attachment.id, p.attachment.dataUrl);
        }
      }
    }

    // Store lightweight JSON metadata in sessionStorage (zero base64 bloat)
    const light = stripLargeBlobsForSessionStorage(transactions);
    window.sessionStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(light));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof DOMException && err.name === 'QuotaExceededError'
          ? 'Kapasitas penyimpanan browser penuh. Kurangi ukuran lampiran atau ekspor laporan PDF.'
          : 'Gagal menyimpan perubahan data.',
    };
  }
}

export function loadSessionSettings(): SessionSettings {
  try {
    const raw = window.sessionStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      bankInfo: {
        ...DEFAULT_SETTINGS.bankInfo,
        ...(parsed?.bankInfo || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSessionSettings(settings: SessionSettings): boolean {
  try {
    window.sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadUnexportedFlag(): boolean {
  try {
    return window.sessionStorage.getItem(EXPORTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveUnexportedFlag(hasUnexported: boolean): void {
  try {
    window.sessionStorage.setItem(EXPORTED_KEY, hasUnexported ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function clearSessionAll(): void {
  try {
    window.sessionStorage.removeItem(TRANSACTIONS_KEY);
    window.sessionStorage.removeItem(SETTINGS_KEY);
    window.sessionStorage.removeItem(EXPORTED_KEY);
    void idbClearAllBlobs();
  } catch {
    // ignore
  }
}
