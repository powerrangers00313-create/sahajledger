/**
 * Integer-based monetary helpers.
 * All authoritative financial amounts are stored and calculated in integer paise (1 INR = 100 paise).
 */

export function rupeesToPaise(rupees: number): bigint {
  if (!Number.isFinite(rupees)) {
    throw new Error('Invalid rupee amount');
  }
  return BigInt(Math.round(rupees * 100));
}

export function paiseToRupeesNumber(paise: bigint | number): number {
  const value = typeof paise === 'bigint' ? Number(paise) : paise;
  return Math.round(value) / 100;
}

export function formatINR(paise: bigint | number): string {
  const rupees = paiseToRupeesNumber(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

/**
 * Recursively converts BigInt values to numbers for JSON API responses.
 */
export function serializeBigInts<T>(data: T): T {
  if (typeof data === 'bigint') {
    return Number(data) as unknown as T;
  }
  if (Array.isArray(data)) {
    return data.map((item) => serializeBigInts(item)) as unknown as T;
  }
  if (data !== null && typeof data === 'object' && !(data instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
      out[key] = serializeBigInts(val);
    }
    return out as T;
  }
  return data;
}
