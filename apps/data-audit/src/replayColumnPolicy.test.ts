import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isolatedAtlasPython } from './atlasReplayRuntime';
import { auditReplayColumnPolicy } from './replayColumnPolicy';

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true, force: true })),
  );
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'atlas-column-policy-'));
  directories.push(root);
  const raw: Record<string, Record<string, unknown>[]> = {
    mstBlankEarthSpot: [{ id: 1, script: {} }],
    mstBoxGachaBase: [{ id: 1, script: {} }],
    mstClassBoardBase: [{ id: 1, script: {} }],
    mstClassBoardClass: [{ id: 1, flag: 0 }],
    mstEventSvt: [{ id: 1, svtStatusTypeOn: 0 }],
    mstFuncDisp: [{ id: 1, targetId: 0 }],
    mstGacha: [{ id: 1, gachaListGroupId: 0, featurePickupRarityGroupId: 0 }],
    mstRestriction: [{ id: 1, priority: 0 }],
    mstShopScript: [{ id: 1, commonReleaseId: 0 }],
    mstSvtMultiPortrait: [{ id: 1, soloPhotoPosition: 0 }],
    mstSvtPassiveSkill: [
      {
        svtId: 1000,
        skillId: 940414,
        eventId: 80586,
        condIndividuality: [184],
        script: { condIndividuality: [184] },
      },
    ],
    mstSvtTransform: [{ id: 1, script: {} }],
  };
  const loadedColumns: Record<string, string[]> = {
    ...Object.fromEntries(Object.keys(raw).map((table) => [table, ['id']])),
    mstSvtPassiveSkill: ['svtId', 'skillId', 'eventId', 'script'],
  };
  const writeTable = (table: string) =>
    writeFile(join(root, `${table}.json`), JSON.stringify(raw[table]));
  await Promise.all(Object.keys(raw).map(writeTable));
  const publishedServantsPath = join(root, 'nice_servant.json');
  const skill = { id: 940414, functions: [{ funcType: 'eventDropUp' }] };
  const servant = { id: 1000, classPassive: [], appendPassive: [], extraPassive: [skill] };
  const writeServant = (overrides = {}) =>
    writeFile(publishedServantsPath, JSON.stringify([{ ...servant, ...overrides }]));
  await writeServant();
  const audit = () =>
    auditReplayColumnPolicy({ rawMaster: root, publishedServantsPath, loadedColumns });
  return { audit, raw, writeTable, writeServant, skill, loadedColumns };
}

describe('Atlas replay boundary', () => {
  it('runs the exporter from its own virtual environment, without caller packages or tokens', () => {
    const runtime = isolatedAtlasPython('/run', {
      PATH: '/usr/bin',
      GITHUB_TOKEN: 'do not forward',
      GH_TOKEN: 'do not forward',
      PYTHONPATH: '/unrelated-site-packages',
      PIP_INDEX_URL: 'https://unrelated.invalid',
    });
    expect(runtime.env).toEqual({
      PATH: '/usr/bin',
      HOME: '/run/exporter-home',
      PIP_CONFIG_FILE: '/dev/null',
    });
    expect(runtime.venvArgs).toEqual(['-I', '-m', 'venv', '/run/exporter-venv']);
    expect(runtime.executable).toBe('/run/exporter-venv/bin/python');
    expect(runtime.installArgs).toEqual([
      '-I',
      '-m',
      'pip',
      'install',
      '--disable-pip-version-check',
      '-r',
      'requirements.txt',
    ]);
  });

  it('accepts the known discarded columns and an event-drop-only passive', async () => {
    const { audit } = await fixture();
    await expect(audit()).resolves.toBeUndefined();
  });

  it('rejects added and removed discarded columns', async () => {
    const f = await fixture();
    f.raw['mstBlankEarthSpot']![0]!['newScript'] = {};
    await f.writeTable('mstBlankEarthSpot');
    await expect(f.audit()).rejects.toThrow('unclassified_raw_columns');
    delete f.raw['mstBlankEarthSpot']![0]!['newScript'];
    await f.writeTable('mstBlankEarthSpot');
    f.loadedColumns['mstBlankEarthSpot']!.push('script');
    await expect(f.audit()).rejects.toThrow('unclassified_raw_columns');
  });

  it('rejects unreviewed changes in the raw condition', async () => {
    const f = await fixture();
    f.raw['mstSvtPassiveSkill']![0]!['condIndividuality'] = [185];
    await f.writeTable('mstSvtPassiveSkill');
    await expect(f.audit()).rejects.toThrow('unclassified_passive_trait_condition');
  });

  it('rejects the condition reaching a combat passive, another effect or the wrong owner', async () => {
    const f = await fixture();
    await f.writeServant({ classPassive: [f.skill] });
    await expect(f.audit()).rejects.toThrow('ignored_trait_condition_reaches_combat_passive');
    await f.writeServant({ extraPassive: [{ ...f.skill, functions: [{ funcType: 'gainNp' }] }] });
    await expect(f.audit()).rejects.toThrow('ignored_trait_condition_reaches_non_drop_effect');
    await f.writeServant({ id: 1001 });
    await expect(f.audit()).rejects.toThrow('ignored_trait_condition_owner_mismatch');
  });
});
