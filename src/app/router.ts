import { useCallback, useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'machine-new' }
  | { name: 'machine'; id: string }
  | { name: 'listen'; machineId: string }
  | { name: 'diagnosis' }
  | { name: 'grimoire'; id?: string }
  | { name: 'ghost-lab' }
  | { name: 'not-found' };

function decode(s: string): string | null {
  try {
    const v = decodeURIComponent(s);
    return v.length > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Pure: turns a location hash ("#/machine/abc") into a Route. Never throws. */
export function parseRoute(hash: string): Route {
  let h = typeof hash === 'string' ? hash : '';
  if (h.startsWith('#')) h = h.slice(1);
  if (h === '' || h === '/') return { name: 'home' };
  if (!h.startsWith('/')) return { name: 'not-found' };
  const parts = h.slice(1).split('/');
  if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop(); // trailing slash
  const [head, arg, ...rest] = parts;
  if (rest.length > 0) return { name: 'not-found' };
  switch (head) {
    case 'machine': {
      if (arg === undefined) return { name: 'not-found' };
      if (arg === 'new') return { name: 'machine-new' };
      const id = decode(arg);
      return id === null ? { name: 'not-found' } : { name: 'machine', id };
    }
    case 'listen': {
      const id = arg === undefined ? null : decode(arg);
      return id === null ? { name: 'not-found' } : { name: 'listen', machineId: id };
    }
    case 'diagnosis':
      return arg === undefined ? { name: 'diagnosis' } : { name: 'not-found' };
    case 'grimoire': {
      if (arg === undefined) return { name: 'grimoire' };
      const id = decode(arg);
      return id === null ? { name: 'not-found' } : { name: 'grimoire', id };
    }
    case 'ghost-lab':
      return arg === undefined ? { name: 'ghost-lab' } : { name: 'not-found' };
    default:
      return { name: 'not-found' };
  }
}

/** Pure: `#/diagnosis` without an in-memory result redirects home (no "not found" copy). */
export function guardRoute(r: Route, hasAnalysis: boolean): Route {
  return r.name === 'diagnosis' && !hasAnalysis ? { name: 'home' } : r;
}

/** Pure: builds the hash for a route. */
export function routeHash(r: Route): string {
  switch (r.name) {
    case 'home':
    case 'not-found':
      return '#/';
    case 'machine-new':
      return '#/machine/new';
    case 'machine':
      return `#/machine/${encodeURIComponent(r.id)}`;
    case 'listen':
      return `#/listen/${encodeURIComponent(r.machineId)}`;
    case 'diagnosis':
      return '#/diagnosis';
    case 'grimoire':
      return r.id ? `#/grimoire/${encodeURIComponent(r.id)}` : '#/grimoire';
    case 'ghost-lab':
      return '#/ghost-lab';
  }
}

/** Changing the hash adds a history entry, so browser back works without a library. */
export function navigate(hash: string): void {
  if (typeof window !== 'undefined') window.location.hash = hash;
}

/** Replaces the current history entry (used for redirects so back does not loop). */
export function redirect(hash: string): void {
  if (typeof window === 'undefined') return;
  const url = window.location.pathname + window.location.search + hash;
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new Event('hashchange'));
}

export function useHashRoute(): Route {
  const [hash, setHash] = useState(() => (typeof window === 'undefined' ? '' : window.location.hash));
  const onChange = useCallback(() => setHash(window.location.hash), []);
  useEffect(() => {
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, [onChange]);
  return parseRoute(hash);
}
