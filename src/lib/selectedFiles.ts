import type { UploadedImage } from "../pages/CargarImagenesPage";

const DATABASE = "microplasticos-lotes-v1";
const STORE = "archivos";

type SavedImage = Pick<UploadedImage, "id" | "name" | "size" | "file">;
const writes = new Map<number, Promise<void>>();

function enqueueWrite(userId: number, write: () => Promise<void>): Promise<void> {
  // Respeta el orden real de selección, incluso cuando se pulsa Iniciar
  // antes de que termine de persistir el último cambio de archivos.
  const previous = writes.get(userId) || Promise.resolve();
  const next = previous.catch(() => undefined).then(write);
  writes.set(userId, next);
  void next.finally(() => {
    if (writes.get(userId) === next) writes.delete(userId);
  }).catch(() => undefined);
  return next;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, mode);
    const request = operation(tx.objectStore(STORE));
    let result: T;
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => reject(request.error);
    tx.onerror = () => { database.close(); reject(tx.error); };
    tx.oncomplete = () => { database.close(); resolve(result); };
    tx.onabort = () => { database.close(); reject(tx.error); };
  });
}

export async function guardarImagenesSeleccionadas(userId: number, images: UploadedImage[]): Promise<void> {
  if (!userId || typeof indexedDB === "undefined") return;
  const saved: SavedImage[] = images.map(({ id, file, name, size }) => ({ id, file, name, size }));
  // Esperar a tx.oncomplete garantiza que los bytes ya están confirmados antes de navegar.
  await enqueueWrite(userId, async () => {
    await transaction("readwrite", (store) => store.put(saved, userId));
  });
}

export async function recuperarImagenesSeleccionadas(userId: number): Promise<UploadedImage[]> {
  if (!userId || typeof indexedDB === "undefined") return [];
  const saved = await transaction<SavedImage[] | undefined>("readonly", (store) => store.get(userId));
  return (saved || []).map((entry) => ({
    ...entry,
    // File y Blob se pueden guardar mediante structured clone en IndexedDB.
    preview: URL.createObjectURL(entry.file),
  }));
}

export async function eliminarImagenesSeleccionadas(userId: number): Promise<void> {
  if (!userId || typeof indexedDB === "undefined") return;
  await enqueueWrite(userId, async () => {
    await transaction("readwrite", (store) => store.delete(userId));
  });
}
