import { describe, expect, it } from 'vitest';
import type { EffectExecutionOperation } from '@fgo-lab/master-data';
import { searchableServantEffect } from './servantEffectSearch';

const charge = {
  kind: 'resourceMutation',
  resource: 'npGauge',
  direction: 'gain',
  unit: 'fixed',
  recipient: 'partyMember',
  subjectId: null,
  amount: { kind: 'fixed', values: [[2000], [], [], [], []] },
} satisfies EffectExecutionOperation;

const artsBuff = {
  kind: 'damageModifier',
  modifier: 'cardBuff',
  card: 'arts',
  sign: 1,
  semanticSupport: 'supported',
  route: {
    target: 'sourceSelf',
    contributionScope: 'personal',
    eligibility: { kind: 'anyRecipient', onMissing: 'ignore' },
  },
  values: [[300], [], [], [], []],
  valueExpressions: [[null], [], [], [], []],
} satisfies EffectExecutionOperation;

describe('searchableServantEffect', () => {
  it('indexes positive friendly immediate charge, not losses, transfers or zero gains', () => {
    expect(searchableServantEffect(charge)).toBe('npCharge');
    expect(searchableServantEffect({ ...charge, direction: 'loss' })).toBeNull();
    expect(searchableServantEffect({ ...charge, recipient: 'enemy' })).toBeNull();
    expect(
      searchableServantEffect({
        ...charge,
        amount: { kind: 'currentGaugeRatio', values: [[2000], [], [], [], []] },
      }),
    ).toBeNull();
    expect(
      searchableServantEffect({
        ...charge,
        amount: { kind: 'fixed', values: [[0], [], [], [], []] },
      }),
    ).toBeNull();
  });

  it('indexes explicit positive buffs and rejects defensive, enemy or unresolved operations', () => {
    expect(searchableServantEffect(artsBuff)).toBe('arts');
    expect(searchableServantEffect({ ...artsBuff, modifier: 'attackBuff', card: null })).toBe(
      'attackBuff',
    );
    expect(searchableServantEffect({ ...artsBuff, modifier: 'npDamageBuff', card: null })).toBe(
      'npDamageBuff',
    );
    expect(searchableServantEffect({ ...artsBuff, sign: -1 })).toBeNull();
    expect(searchableServantEffect({ ...artsBuff, semanticSupport: 'unresolved' })).toBeNull();
    expect(searchableServantEffect({ ...artsBuff, modifier: 'cardResistance' })).toBeNull();
    expect(
      searchableServantEffect({ ...artsBuff, route: { ...artsBuff.route, target: 'enemy' } }),
    ).toBeNull();
  });
});
