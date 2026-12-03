import { describe, expect, it } from 'vitest';
import { guardRoute, parseRoute, routeHash } from '../../src/app/router';

describe('parseRoute', () => {
  it('parses every known route', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/machine/new')).toEqual({ name: 'machine-new' });
    expect(parseRoute('#/machine/m1')).toEqual({ name: 'machine', id: 'm1' });
    expect(parseRoute('#/listen/m1')).toEqual({ name: 'listen', machineId: 'm1' });
    expect(parseRoute('#/diagnosis')).toEqual({ name: 'diagnosis' });
    expect(parseRoute('#/grimoire')).toEqual({ name: 'grimoire' });
    expect(parseRoute('#/grimoire/imbalance')).toEqual({ name: 'grimoire', id: 'imbalance' });
    expect(parseRoute('#/ghost-lab')).toEqual({ name: 'ghost-lab' });
  });

  it('treats unknown or malformed hashes as not-found without throwing', () => {
    for (const h of ['#/nope', '#foo', '#/machine', '#/listen', '#/diagnosis/x', '#/grimoire/a/b', '#/machine/%E0%A4%A']) {
      expect(parseRoute(h)).toEqual({ name: 'not-found' });
    }
  });

  it('redirects diagnosis without a result to home', () => {
    expect(guardRoute({ name: 'diagnosis' }, false)).toEqual({ name: 'home' });
    expect(guardRoute({ name: 'diagnosis' }, true)).toEqual({ name: 'diagnosis' });
  });

  it('round-trips through routeHash', () => {
    const r = { name: 'machine', id: 'a b/c' } as const;
    expect(parseRoute(routeHash(r))).toEqual(r);
  });
});
