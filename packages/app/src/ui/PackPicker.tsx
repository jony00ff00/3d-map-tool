import { useEffect, useRef, useState } from 'react';
import type { Pack } from '../packs/pack';
import {
  canPickDirectory,
  directoryPermission,
  openPackFromDirectory,
  openPackFromFiles,
  pickPackDirectory,
  rememberPackDirectory,
  rememberedPackDirectory,
} from '../packs/localPack';

type Remembered = Awaited<ReturnType<typeof rememberedPackDirectory>>;

/** Buttons to open a region pack from disk; reopens the last folder where the browser allows. */
export function PackPicker({ onPack }: { onPack: (p: Pack) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [remembered, setRemembered] = useState<Remembered>();
  const [error, setError] = useState<string | null>(null);

  const open = async (load: () => Promise<Pack>) => {
    try {
      setError(null);
      onPack(await load());
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') setError((e as Error).message);
    }
  };

  useEffect(() => {
    void rememberedPackDirectory().then(async (dir) => {
      if (!dir) return;
      if ((await directoryPermission(dir, false)) === 'granted') void open(() => openPackFromDirectory(dir));
      else setRemembered(dir);
    });
  }, []);

  return (
    <div className="panel">
      {canPickDirectory() && (
        <button
          onClick={() =>
            open(async () => {
              const dir = await pickPackDirectory();
              await rememberPackDirectory(dir);
              setRemembered(undefined);
              return openPackFromDirectory(dir);
            })
          }
        >
          Open pack folder…
        </button>
      )}
      {remembered && (
        <button
          onClick={() =>
            open(async () => {
              if ((await directoryPermission(remembered, true)) !== 'granted') throw new Error('permission to read the folder was refused');
              setRemembered(undefined);
              return openPackFromDirectory(remembered);
            })
          }
        >
          Reopen “{remembered.name}”
        </button>
      )}
      <button onClick={() => input.current?.click()}>Open pack files…</button>
      <input
        ref={input}
        type="file"
        multiple
        accept=".json,.pmtiles,.geojson"
        hidden
        data-testid="pack-files"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void open(() => openPackFromFiles(files));
        }}
      />
      {error && <div className="error">{error}</div>}
    </div>
  );
}
