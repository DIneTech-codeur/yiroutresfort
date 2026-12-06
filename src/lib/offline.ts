import type { Snapshot } from "./domain";
export type PendingVisit = { id: string; userId: string; memberId: string; occurredAt: string; error?: string };
const DB_NAME = "yirou-private-v1";
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore("private"); req.result.createObjectStore("pending", { keyPath: "id" }); };
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
async function transaction<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode); const req = run(tx.objectStore(store));
    tx.oncomplete = () => { db.close(); resolve(req.result as T); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
export const loadSnapshot = () => transaction<Snapshot | undefined>("private", "readonly", s => s.get("snapshot"));
export const saveSnapshot = (snapshot: Snapshot) => transaction("private", "readwrite", s => s.put(snapshot, "snapshot"));
export const savePending = (visit: PendingVisit) => transaction("pending", "readwrite", s => s.put(visit));
export const removePending = (id: string) => transaction("pending", "readwrite", s => s.delete(id));
export const allPending = () => transaction<PendingVisit[]>("pending", "readonly", s => s.getAll());
export async function clearLocal() { await transaction("private", "readwrite", s => s.clear()); await transaction("pending", "readwrite", s => s.clear()); }
export class RequestError extends Error { constructor(message: string, public status: number) { super(message); } }

// Compatible avec les vieux navigateurs (remplace AbortSignal.timeout)
async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Le serveur met trop de temps à répondre.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T = { ok: boolean; id?: string; url?: string }>(action: string, body?: unknown): Promise<T> {
  const response = await fetchWithTimeout(`/api/manage?action=${action}`, { method: body === undefined ? "GET" : "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", "x-yirou": "1" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, 20000);
  const result = await response.json();
  if (!response.ok) throw new RequestError(result.error || "Le serveur est momentanément indisponible.", response.status);
  return result as T;
}
export async function serverAvailable() {
  const response = await fetchWithTimeout(`/api/health?t=${Date.now()}`, { cache: "no-store" }, 5000);
  if (!response.ok || !(await response.json()).ok) throw new Error("Le serveur est momentanément indisponible.");
}
