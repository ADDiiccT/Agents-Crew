// The tests' in-memory stores keep a plain view of each value (what a test
// seeds and checks), while the mod reads back the signed envelope it wrote
// (hooks/seal.ts). A plain value a test puts in by hand reads as unsigned.

import { SEALED_KEYS, canonical, isEnvelope, seal } from '../hooks/seal'

const envelopes = new WeakMap<object, Map<string, unknown>>()

const envelopesOf = (stored: object): Map<string, unknown> => {
  let map = envelopes.get(stored)
  if (!map) envelopes.set(stored, (map = new Map()))

  return map
}

/** Saves what the mod wrote: the plain value in `stored`, the envelope kept beside it. */
export function put(stored: Record<string, unknown>, key: string, value: unknown): void {
  const copy = JSON.parse(JSON.stringify(value)) as unknown
  if (isEnvelope(copy)) {
    envelopesOf(stored).set(key, copy)
    stored[key] = copy.v
  } else {
    envelopesOf(stored).delete(key)
    stored[key] = copy
  }
}

/** What the store holds for `key`: the mod's envelope while the plain view still matches it. */
export function held(stored: Record<string, unknown>, key: string): unknown {
  const env = envelopesOf(stored).get(key)
  if (isEnvelope(env) && stored[key] !== undefined && canonical(env.v) === canonical(stored[key])) return env

  return stored[key]
}

/** A write as another session of the mod makes it: signed when the key is sealed. */
export function putAsMod(stored: Record<string, unknown>, key: string, value: unknown): void {
  put(stored, key, (SEALED_KEYS as readonly string[]).includes(key) ? seal(key, value) : value)
}
