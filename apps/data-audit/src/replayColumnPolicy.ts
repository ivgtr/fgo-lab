import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const expectedIgnoredColumns: Record<string, string[]> = {
  mstBlankEarthSpot: ['script'],
  mstBoxGachaBase: ['script'],
  mstClassBoardBase: ['script'],
  mstClassBoardClass: ['flag'],
  mstEventSvt: ['svtStatusTypeOn'],
  mstFuncDisp: ['targetId'],
  mstGacha: ['featurePickupRarityGroupId', 'gachaListGroupId'],
  mstRestriction: ['priority'],
  mstShopScript: ['commonReleaseId'],
  mstSvtMultiPortrait: ['soloPhotoPosition'],
  mstSvtPassiveSkill: ['condIndividuality'],
  mstSvtTransform: ['script'],
};

const conditionedSkill = 940414;
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rows(value: unknown, reason: string): Record<string, unknown>[] {
  if (!Array.isArray(value) || !value.every(record)) throw new TypeError(reason);
  return value;
}

async function json(path: string): Promise<unknown> {
  return JSON.parse(utf8.decode(await readFile(path))) as unknown;
}

function expectedTrait(value: unknown): boolean {
  return Array.isArray(value) && value.length === 1 && value[0] === 184;
}

export async function auditReplayColumnPolicy(input: {
  rawMaster: string;
  publishedServantsPath: string;
  loadedColumns: Readonly<Record<string, readonly string[]>>;
}): Promise<void> {
  const files = new Set(
    (await readdir(input.rawMaster, { withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name),
  );
  const ignored: Record<string, string[]> = Object.create(null) as Record<string, string[]>;
  const rawOwners = new Set<number>();
  for (const [table, columns] of Object.entries(input.loadedColumns).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(table) || new Set(columns).size !== columns.length)
      throw new TypeError(`replay_column_policy:invalid_loader_metadata:${table}`);
    const name = `${table}.json`;
    if (!files.has(name)) continue;
    const data = rows(
      await json(join(input.rawMaster, name)),
      `replay_column_policy:invalid_raw_table:${table}`,
    );
    const known = new Set(columns);
    const extra = new Set<string>();
    for (const row of data) {
      for (const field of Object.keys(row)) if (!known.has(field)) extra.add(field);
      if (table !== 'mstSvtPassiveSkill') continue;
      const trait = row['condIndividuality'];
      if (Array.isArray(trait) && trait.length === 0) continue;
      const script = row['script'];
      const owner = row['svtId'];
      if (
        !expectedTrait(trait) ||
        row['eventId'] !== 80586 ||
        row['skillId'] !== conditionedSkill ||
        !record(script) ||
        !expectedTrait(script['condIndividuality']) ||
        typeof owner !== 'number' ||
        !Number.isSafeInteger(owner) ||
        owner <= 0
      )
        throw new TypeError('replay_column_policy:unclassified_passive_trait_condition');
      rawOwners.add(owner);
    }
    if (extra.size) ignored[table] = [...extra].sort();
  }
  const ignoredEntries = Object.entries(ignored);
  if (
    ignoredEntries.length !== Object.keys(expectedIgnoredColumns).length ||
    ignoredEntries.some(
      ([table, fields]) =>
        !Object.hasOwn(expectedIgnoredColumns, table) ||
        JSON.stringify(fields) !== JSON.stringify(expectedIgnoredColumns[table]),
    )
  )
    throw new TypeError(`replay_column_policy:unclassified_raw_columns:${JSON.stringify(ignored)}`);

  const publishedOwners = new Set<number>();
  for (const servant of rows(
    await json(input.publishedServantsPath),
    'replay_column_policy:invalid_nice_servant',
  )) {
    for (const source of ['classPassive', 'appendPassive', 'extraPassive']) {
      for (const skill of rows(servant[source], `replay_column_policy:invalid_passive:${source}`)) {
        if (skill['id'] !== conditionedSkill) continue;
        if (source !== 'extraPassive')
          throw new TypeError(
            'replay_column_policy:ignored_trait_condition_reaches_combat_passive',
          );
        const functions = rows(
          skill['functions'],
          'replay_column_policy:invalid_passive_functions',
        );
        if (!functions.length || functions.some((func) => func['funcType'] !== 'eventDropUp'))
          throw new TypeError(
            'replay_column_policy:ignored_trait_condition_reaches_non_drop_effect',
          );
        const owner = servant['id'];
        if (typeof owner !== 'number' || !Number.isSafeInteger(owner) || owner <= 0)
          throw new TypeError('replay_column_policy:invalid_passive_owner');
        publishedOwners.add(owner);
      }
    }
  }
  if (
    rawOwners.size !== publishedOwners.size ||
    [...rawOwners].some((owner) => !publishedOwners.has(owner))
  )
    throw new TypeError('replay_column_policy:ignored_trait_condition_owner_mismatch');
}
