import type { OrderFeature } from '../../src/types';

const KS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10];

/** Build an order-feature list; unspecified orders are silent (level -80 dB, prominence 0 dB). */
export function mkOrders(spec: Record<number, [number, number]> = {}): OrderFeature[] {
  return KS.map((k) => {
    const [levelDb, promDb] = spec[k] ?? [-80, 0];
    return { k, levelDb, promDb };
  });
}