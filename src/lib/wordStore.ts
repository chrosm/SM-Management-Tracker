const DB_NAME = 'ExecutiveMinutes';
const STORE_NAME = 'files';

function wordStoreOp<T = unknown>(
  op: 'get' | 'put' | 'delete',
  key: string,
  data?: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const reqOpen = indexedDB.open(DB_NAME, 1);
    reqOpen.onupgradeneeded = () => {
      if (!reqOpen.result.objectStoreNames.contains(STORE_NAME)) {
        reqOpen.result.createObjectStore(STORE_NAME);
      }
    };
    reqOpen.onerror = () => reject(reqOpen.error);
    reqOpen.onsuccess = () => {
      const db = reqOpen.result;
      const tx = db.transaction(STORE_NAME, op === 'get' ? 'readonly' : 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req =
        op === 'put' ? store.put(data, key) : op === 'get' ? store.get(key) : store.delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve(req.result as T);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export function isValidWordFilename(name: string): boolean {
  return /\.docx?$/i.test(name.trim());
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Unable to read file'));
    reader.readAsDataURL(file);
  });
}

export async function saveWordFileDataUrl(dataUrl: string): Promise<string> {
  if (
    typeof dataUrl !== 'string' ||
    !/^data:[^,]*;base64,[A-Za-z0-9+/]+=*$/.test(dataUrl)
  ) {
    throw new Error('Invalid Word document encoding.');
  }
  const key = crypto.randomUUID();
  await wordStoreOp('put', key, dataUrl);
  return key;
}

export async function saveWordFile(file: File): Promise<{ wordKey: string; wordName: string }> {
  if (!isValidWordFilename(file.name) || file.size === 0) {
    throw new Error('Choose a non-empty .doc or .docx file.');
  }
  const dataUrl = await readFileAsDataUrl(file);
  const wordKey = await saveWordFileDataUrl(dataUrl);
  return { wordKey, wordName: file.name };
}

export async function getWordFileDataUrl(wordKey: string): Promise<string | undefined> {
  if (!wordKey) return undefined;
  return wordStoreOp<string | undefined>('get', wordKey);
}

export async function deleteWordFile(wordKey?: string): Promise<void> {
  if (!wordKey) return;
  try {
    await wordStoreOp('delete', wordKey);
  } catch {
    // Best-effort cleanup in browser IndexedDB
  }
}

export async function downloadWordAttachment(wordKey: string, wordName: string): Promise<void> {
  const dataUrl = await getWordFileDataUrl(wordKey);
  if (!dataUrl || !dataUrl.includes(',')) {
    throw new Error('File unavailable in this browser. Upload it again or restore a backup.');
  }
  const base64Part = dataUrl.split(',')[1];
  const raw = atob(base64Part);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = wordName || 'minutes.docx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
