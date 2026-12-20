import { readFileSync } from 'node:fs';
import { masterSnapshotSchema } from '@fgo-lab/master-data';
import { it, expect } from 'vitest';
import { applyVersusBuffs, compareAttacker, emptyBuffs, servantOpponent } from './versus';
it('resolves Dragon, separates skill use from NP effects, and applies only matching card buffs', () => {
  const m = masterSnapshotSchema.parse(
    JSON.parse(readFileSync('packages/test-fixtures/production-master/master.json', 'utf8')),
  );
  const find = (id: string) => m.servants.find((s) => s.id === id)!;
  const run = (enemyId: string, skills = [1, 2, 3]) =>
    compareAttacker(
      m,
      find('100800'),
      { servantBuilds: {} },
      { opponent: { ...servantOpponent(m, find(enemyId)), skills }, saved: false, oc: 1 },
    ).rows[0]!;
  const saved = compareAttacker(
    m,
    find('100800'),
    {
      servantBuilds: {
        '100800': {
          servantId: '100800',
          level: 90,
          npLevel: 4,
          fouAtk: 1650,
          skills: { '1': 10, '2': 10, '3': 10 },
          ascension: 4,
          appends: {},
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
    },
    { opponent: servantOpponent(m, find('300900')), saved: true, oc: 1 },
  );
  expect(saved.rows[0]?.input).toMatchObject({
    attackerLevel: 90,
    npLevel: 4,
    fouAtk: 1650,
    classAffinity: 2,
  });
  const artoria = run('100100'),
    gawain = run('100700'),
    noSkills = run('100100', []);
  expect(artoria.input.npSpecialMultipliers[0]).toBe(1.5);
  expect(gawain.input.npSpecialMultipliers[0]).toBe(1);
  const boosted = compareAttacker(
    m,
    find('100800'),
    { servantBuilds: {} },
    { opponent: servantOpponent(m, find('100100')), saved: false, oc: 5 },
  ).rows[0]!;
  expect(boosted.input.overcharge).toBe(5);
  expect(boosted.input.npSpecialMultipliers[0]).toBe(2);
  expect(noSkills.skills).toEqual([]);
  expect(noSkills.input.npSpecialMultipliers[0]).toBe(1.5);
  const damage = (buffs = emptyBuffs) =>
    applyVersusBuffs(artoria.input, buffs, m.combatRules)!.damage;
  expect(damage()).toHaveLength(5);
  expect(damage()[0].minimum).toBe(60035);
  expect(damage({ ...emptyBuffs, arts: 50 })).toEqual(damage());
  expect(damage({ ...emptyBuffs, buster: 50 })[0].minimum).toBeGreaterThan(60035);
  expect(applyVersusBuffs(artoria.input, { ...emptyBuffs, ce: 10001 }, m.combatRules)).toBeNull();
}, 30000);
