import type { Database } from '../database';

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** Réglages par clé (docs/architecture.md, 4.7). Une clé jamais écrite est absente. */
export type Settings = Record<string, JsonValue>;

/** Une valeur illisible compte comme absente : elle ne prive pas l'app des autres réglages. */
export async function readSettings(db: Database): Promise<Settings> {
  const rows = await db.getAll<{ key: string; value: string }>('SELECT key, value FROM settings');
  const entries: [string, JsonValue][] = [];
  for (const { key, value } of rows) {
    try {
      entries.push([key, JSON.parse(value) as JsonValue]);
    } catch {
      // La ligne reste en base telle quelle, jusqu'à la prochaine écriture de cette clé.
    }
  }
  return Object.fromEntries(entries);
}

/** Rend la valeur lue dans la ligne écrite. */
export async function writeSetting(
  db: Database,
  key: string,
  value: JsonValue,
): Promise<JsonValue> {
  const encoded = JSON.stringify(value) as string | undefined;
  if (encoded === undefined) throw new TypeError(`Réglage ${key} : valeur sans équivalent JSON.`);
  const [row] = await db.getAll<{ value: string }>(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value RETURNING value`,
    [key, encoded],
  );
  if (row === undefined) throw new Error(`Réglage ${key} : aucune ligne écrite.`);
  return JSON.parse(row.value) as JsonValue;
}
