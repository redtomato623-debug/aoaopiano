import { validate, type Score } from "./import";

export type Entry = {
  id: string;
  favorite?: boolean;
  score?: Score;
  recent?: number;
  history?: { at: number; hand: string; percent: number; section: string }[];
  sections?: Record<string, [number, number]>;
};

const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("aoaopiano-jay", 1);
  request.onupgradeneeded = () =>
    request.result.createObjectStore("songs", { keyPath: "id" });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function readLibrary(): Promise<Entry[]> {
  const db = await database;
  return new Promise((resolve, reject) => {
    const request = db.transaction("songs").objectStore("songs").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function save(entries: Entry[]) {
  const db = await database;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("songs", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore("songs");
    for (const entry of entries) store.put(entry);
  });
}

export function backup(entries: Entry[]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ version: "jay-1", entries })], {
      type: "application/json",
    }),
  );
  link.download = "aoaopiano-jay.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function restore(
  file: File,
  valid: Set<string>,
): Promise<Entry[]> {
  const data = JSON.parse(await file.text());
  if (data.version !== "jay-1" || !Array.isArray(data.entries))
    throw Error("备份格式无效");
  for (const entry of data.entries as Entry[]) {
    if (
      !valid.delete(entry.id) ||
      (entry.recent != null && !Number.isFinite(entry.recent)) ||
      (entry.history &&
        (!Array.isArray(entry.history) ||
          entry.history.some(
            (h) =>
              !Number.isFinite(h.at) ||
              !Number.isFinite(h.percent) ||
              typeof h.hand !== "string" ||
              typeof h.section !== "string",
          )))
    )
      throw Error("记录格式无效");
    if (entry.score != null) validate(entry.score);
    if (
      entry.sections &&
      Object.keys(entry.sections).some(
        (name) => !["前奏", "主歌", "副歌", "自定义"].includes(name),
      )
    )
      throw Error("未知段落");
    for (const range of Object.values(entry.sections ?? {})) {
      if (
        !Array.isArray(range) ||
        range.length !== 2 ||
        !range.every(Number.isInteger) ||
        range[0] < 1 ||
        range[1] < range[0] ||
        range[1] > 2000
      )
        throw Error("小节范围无效");
    }
  }
  return data.entries;
}
