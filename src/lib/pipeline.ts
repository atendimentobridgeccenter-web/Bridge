// src/lib/pipeline.ts
//
// Lógica pura do quadro do Pipeline (OS-028). Sem React, para poder ser testada.
//
// O quadro tem UM CARTÃO POR PESSOA, não por inscrição: o estágio é guardado por
// pessoa (contact_stages, chave contactKey()), então com um cartão por inscrição
// mover um faria o outro da mesma pessoa pular de coluna sem explicação. Em
// 02/12/2026 eram 164 inscrições para 137 pessoas.

import type { Lead } from '@/lib/types'
import type { ContactGroup, StageLookup } from '@/lib/customer'
import { tokyoDay, addDays } from '@/lib/timezone'

/** Valor guardado no filtro de origem/campanha para "inscrição sem esse dado". */
export const NONE_VALUE = '__none__'

export interface DateRange {
  /** Dia local no formato AAAA-MM-DD. Vazio = sem limite deste lado. */
  from: string
  to:   string
}

export interface PipelineFilters {
  /** Texto livre. Já em minúsculas e sem espaços nas pontas; vazio = sem busca. */
  search:    string
  /** Produto: '' = todos. É aplicado na consulta, não em `filterGroups`. */
  product:   string
  /** Estágios (da PESSOA). Vazio = todos. */
  stages:    string[]
  qualified: 'all' | 'qualified' | 'unqualified'
  payment:   'all' | 'confirmed' | 'pending' | 'none'
  /** Dia do cadastro da pessoa (a primeira inscrição). */
  date:      DateRange
  /** utm_source; NONE_VALUE para inscrição sem origem. Vazio = todas. */
  sources:   string[]
  /** utm_campaign; NONE_VALUE para inscrição sem campanha. Vazio = todas. */
  campaigns: string[]
}

export const EMPTY_FILTERS: PipelineFilters = {
  search: '', product: '', stages: [], qualified: 'all', payment: 'all',
  date: { from: '', to: '' }, sources: [], campaigns: [],
}

/** Estágio da pessoa. Sem registro de estágio conta como `novo`. */
export function stageOfKey(stages: StageLookup, key: string): string {
  return stages[key]?.stage ?? 'novo'
}

/** Dia (AAAA-MM-DD) de um instante, no horário do Japão. Vazio se a data for inválida. */
export function localDay(iso: string): string {
  return tokyoDay(iso)
}

/** Atalhos de período, contando o dia de hoje (7 dias = hoje e os 6 anteriores). */
export function datePreset(preset: 'today' | '7d' | '30d', now: Date = new Date()): DateRange {
  const back = preset === 'today' ? 0 : preset === '7d' ? 6 : 29
  const today = tokyoDay(now)
  return { from: addDays(today, -back), to: today }
}

/**
 * Quantos grupos de filtro estão ligados (a busca por texto não conta: ela tem a
 * própria caixa). Serve para o número no botão "Filtros".
 */
export function activeFilterCount(f: PipelineFilters): number {
  return (f.product ? 1 : 0)
    + (f.stages.length ? 1 : 0)
    + (f.qualified !== 'all' ? 1 : 0)
    + (f.payment !== 'all' ? 1 : 0)
    + (f.date.from || f.date.to ? 1 : 0)
    + (f.sources.length ? 1 : 0)
    + (f.campaigns.length ? 1 : 0)
}

/** Valores distintos de um campo, do mais comum para o menos comum. */
export function distinctValues(leads: Lead[], pick: (lead: Lead) => string | null | undefined): { value: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const lead of leads) {
    const v = (pick(lead) ?? '').trim()
    if (!v) continue
    counts.set(v, (counts.get(v) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'pt-BR'))
}

function matchesList(selected: string[], value: string | null | undefined): boolean {
  if (selected.length === 0) return true
  const v = (value ?? '').trim()
  return selected.includes(v === '' ? NONE_VALUE : v)
}

/**
 * Filtra pessoas. Entre campos é E; dentro de um campo de várias escolhas é OU.
 *
 * Os campos da inscrição (qualificação, pagamento, origem, campanha, busca)
 * precisam casar TODOS na MESMA inscrição, e basta uma inscrição da pessoa casar.
 * O estágio e a data de cadastro são da pessoa (a data é a da primeira inscrição,
 * a mesma que o cartão mostra).
 *
 * O cartão mostra a inscrição mais recente QUE CASA, para nunca contradizer o
 * filtro que o trouxe até a tela. `leads` segue com todas as inscrições da pessoa.
 */
export function filterGroups(
  groups:       ContactGroup[],
  stages:       StageLookup,
  filters:      PipelineFilters,
  searchFields: (lead: Lead) => string[],
): ContactGroup[] {
  const out: ContactGroup[] = []
  const { from, to } = filters.date

  for (const group of groups) {
    if (filters.stages.length && !filters.stages.includes(stageOfKey(stages, group.key))) continue

    if (from || to) {
      const day = localDay(group.firstCreatedAt)
      if (!day || (from && day < from) || (to && day > to)) continue
    }

    // `leads` já vem da mais recente para a mais antiga: o primeiro que casa
    // é a inscrição mais recente que casa.
    const match = group.leads.find(lead => {
      if (filters.qualified === 'qualified'   && !lead.qualified) return false
      if (filters.qualified === 'unqualified' &&  lead.qualified) return false
      if (filters.payment !== 'all' && (lead.payment_status ?? 'none') !== filters.payment) return false
      if (!matchesList(filters.sources,   lead.utm_source))   return false
      if (!matchesList(filters.campaigns, lead.utm_campaign)) return false
      if (filters.search && !searchFields(lead).some(field => field.toLowerCase().includes(filters.search))) return false
      return true
    })
    if (!match) continue

    out.push(match === group.primary ? group : { ...group, primary: match })
  }
  return out
}

/**
 * Data de cadastro como no dia a dia da escola: "12/11" no ano corrente e
 * "12/11/2025" nos outros. Usa o horário do Japão.
 */
export function formatCardDate(iso: string, now: Date = new Date()): string {
  const day = tokyoDay(iso)
  if (!day) return '—'
  const [y, m, d] = day.split('-')
  return y === tokyoDay(now).slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y}`
}

/**
 * Quantos cartões a coluna precisa mostrar para que o cartão na posição `index`
 * (base 0) apareça. Nunca diminui o que já estava à vista.
 */
export function limitToReveal(currentLimit: number, index: number): number {
  return Math.max(currentLimit, index + 1)
}
