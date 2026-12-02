// src/lib/timezone.ts
//
// Fuso horário do sistema: Japão. A escola e a equipe trabalham no horário de
// Tóquio, então datas e horas são mostradas e agrupadas nele, e não no fuso do
// navegador de quem está olhando (que muda se alguém abrir de outro país).
// O Japão não tem horário de verão: é sempre UTC+9.

export const TZ = 'Asia/Tokyo'

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

/** Dia (AAAA-MM-DD) de um instante, no horário do Japão. Vazio se a data for inválida. */
export function tokyoDay(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input
  return Number.isNaN(d.getTime()) ? '' : DAY.format(d)
}

/** Soma dias a um dia AAAA-MM-DD (sem depender de fuso). */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10)
}
