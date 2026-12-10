import { FileSource, PMTiles } from 'pmtiles';
import { validateManifest } from '@3dmt/core';
import type { Pack } from './pack';

/**
 * Opens a pack from files on the user's disk: manifest.json plus the two .pmtiles files it
 * names. Works in every browser via <input type="file" multiple>.
 */
export async function openPackFromFiles(files: File[]): Promise<Pack> {
  const byName = new Map(files.map((f) => [f.name, f]));
  const manifestFile = byName.get('manifest.json');
  if (!manifestFile) throw new Error('choose the pack folder\'s manifest.json together with its .pmtiles files');
  const manifest = validateManifest(JSON.parse(await manifestFile.text()));
  const need = (name: string) => {
    const f = byName.get(name);
    if (!f) throw new Error(`pack file "${name}" was not selected`);
    return new PMTiles(new FileSource(f));
  };
  return { manifest, basemap: need(manifest.basemap.file), terrain: need(manifest.terrain.file), origin: `local files (${manifest.name})` };
}

type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'read' }) => Promise<PermissionState>;
};

/** Opens a pack folder chosen with the File System Access API (Chrome, Edge). */
export async function openPackFromDirectory(dir: FileSystemDirectoryHandle): Promise<Pack> {
  const files: File[] = [];
  for (const name of ['manifest.json']) files.push(await (await dir.getFileHandle(name)).getFile());
  const manifest = validateManifest(JSON.parse(await files[0]!.text()));
  for (const name of [manifest.basemap.file, manifest.terrain.file]) {
    files.push(await (await dir.getFileHandle(name)).getFile());
  }
  const pack = await openPackFromFiles(files);
  return { ...pack, origin: `folder "${dir.name}"` };
}

export const canPickDirectory = (): boolean => 'showDirectoryPicker' in window;

export async function pickPackDirectory(): Promise<FileSystemDirectoryHandle> {
  const picker = (window as unknown as { showDirectoryPicker: (o?: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  return picker({ id: 'region-pack', mode: 'read' });
}

// --- Remembering the last folder between sessions (IndexedDB stores directory handles). ---

const DB = '3dmt';
const STORE = 'handles';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function rememberPackDirectory(dir: FileSystemDirectoryHandle): Promise<void> {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(dir, 'lastPack');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function rememberedPackDirectory(): Promise<DirHandle | undefined> {
  try {
    const d = await db();
    return await new Promise((resolve) => {
      const req = d.transaction(STORE).objectStore(STORE).get('lastPack');
      req.onsuccess = () => resolve(req.result as DirHandle | undefined);
      req.onerror = () => resolve(undefined);
    });
  } catch {
    return undefined;
  }
}

/** 'granted' if the folder can be read without asking; reading may otherwise need a click. */
export async function directoryPermission(dir: DirHandle, ask: boolean): Promise<PermissionState> {
  if (!dir.queryPermission) return 'granted';
  const now = await dir.queryPermission({ mode: 'read' });
  if (now === 'granted' || !ask || !dir.requestPermission) return now;
  return dir.requestPermission({ mode: 'read' });
}
