/** Cor com transparência (0–100), aceitando token `var(--x)` ou qualquer cor CSS. */
export const alfa = (cor: string, pct: number) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`
