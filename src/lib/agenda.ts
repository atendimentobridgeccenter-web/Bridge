// src/lib/agenda.ts
//
// Montagem da agenda (OS-033) a partir dos encontros semanais. Sem datas de
// início/fim nem feriados: o mês repete a grade da semana.

import { addDays } from './timezone'

export interface AgendaSession { weekday: number; time_start: string | null; time_end: string | null }

export interface Slot<C> { row: C; start: string; end: string }

/** Encontros de um dia da semana, ordenados por horário (sem horário no fim). */
export function slotsOfDay<C extends { name: string; sessions: AgendaSession[] }>(classes: C[], weekday: number): Slot<C>[] {
  return classes
    .flatMap(row => row.sessions
      .filter(s => s.weekday === weekday)
      .map(s => ({ row, start: s.time_start?.slice(0, 5) ?? '', end: s.time_end?.slice(0, 5) ?? '' })))
    .sort((a, b) => (a.start || '99').localeCompare(b.start || '99') || a.row.name.localeCompare(b.row.name))
}

/** Colunas da semana: segunda a sábado, e domingo só se houver aula nele. */
export function weekColumns(classes: { sessions: AgendaSession[] }[]): number[] {
  const sunday = classes.some(c => c.sessions.some(s => s.weekday === 0))
  return sunday ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5, 6]
}

export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** Primeiro dia do mês `delta` meses depois do mês de `day` (AAAA-MM-DD). */
export function shiftMonth(day: string, delta: number): string {
  const [y, m] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 10)
}

/** Dias da grade mensal, em semanas inteiras começando na segunda-feira. */
export function monthDays(month: string): string[] {
  const first = `${month.slice(0, 7)}-01`
  const next = shiftMonth(first, 1)
  const days: string[] = []
  for (let d = addDays(first, -((weekdayOf(first) + 6) % 7)); d < next || days.length % 7; d = addDays(d, 1)) days.push(d)
  return days
}
