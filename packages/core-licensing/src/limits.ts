/**
 * Free vs Pro limits, declared once in the app's `config.ts`:
 *
 * ```ts
 * export const limits = defineLimits({
 *   free: { prompts: 15, variablesPerPrompt: 2, autoBlur: false },
 *   pro:  { prompts: Infinity, variablesPerPrompt: Infinity, autoBlur: true },
 * });
 * limits.get(isPro, 'prompts');            // 15 | Infinity
 * limits.canAdd(isPro, 'prompts', count);  // false when the Free quota is used up
 * limits.allows(isPro, 'autoBlur');        // feature flags
 * ```
 */
export type LimitValue = number | boolean;

export function defineLimits<const T extends Record<string, LimitValue>>(tiers: { free: T; pro: { [K in keyof T]: T[K] extends number ? number : boolean } }) {
  const tier = (isPro: boolean) => (isPro ? tiers.pro : tiers.free) as Record<keyof T, LimitValue>;
  return {
    tiers,
    get<K extends keyof T>(isPro: boolean, key: K): T[K] extends number ? number : boolean {
      return tier(isPro)[key] as T[K] extends number ? number : boolean;
    },
    /** True if one more item fits (`current + 1 <= limit`). */
    canAdd(isPro: boolean, key: { [K in keyof T]: T[K] extends number ? K : never }[keyof T], current: number): boolean {
      return current + 1 <= (tier(isPro)[key] as number);
    },
    /** Remaining slots (Infinity for unlimited). */
    remaining(isPro: boolean, key: { [K in keyof T]: T[K] extends number ? K : never }[keyof T], current: number): number {
      return Math.max(0, (tier(isPro)[key] as number) - current);
    },
    allows(isPro: boolean, key: { [K in keyof T]: T[K] extends boolean ? K : never }[keyof T]): boolean {
      return tier(isPro)[key] === true;
    },
  };
}
