// src/lib/customer.ts
//
// Regra única de "cliente" e agrupamento de inscrições por pessoa (OS-026).
// Lógica pura, sem React: as telas só consomem, e é por isso que dá para testar.
//
// POR QUE UM MÓDULO SÓ: o Leads CRM e a Central de Clientes precisam concordar
// sobre quem é lead e quem é cliente. Com a regra copiada em duas telas, uma
// inscrição pode cair nas duas (era o defeito) ou em nenhuma. Aqui há uma
// definição só, e as duas telas são complementares por construção.
//
// REGRA (palavras do Everton: "fecharam ou compraram algum produto"):
//   cliente = a PESSOA (contactKey) que
//     (a) está no estágio `fechado`, OU
//     (b) tem ao menos uma inscrição com payment_status = 'confirmed'.
//   Todo o resto é lead — inclusive `perdido`, que não fechou.
//
// A regra é por PESSOA, não por inscrição: quem tem 2 inscrições e pagou numa
// delas é cliente, e as duas inscrições saem do CRM.

import { contactKey } from '@/lib/contactKey'
import type { Lead } from '@/lib/types'

/** Estágio por chave de contato, como devolve useContactStagesBatch. */
export type StageLookup = Record<string, { stage: string } | undefined>

export interface ContactGroup {
  /** contactKey() da pessoa (e-mail em minúsculas, ou telefone, ou o id). */
  key: string
  /** Todas as inscrições da pessoa, da mais recente para a mais antiga. */
  leads: Lead[]
  /** A inscrição mais recente: é a que a linha ou o cartão mostra. */
  primary: Lead
  /** Data da primeira inscrição (quando a pessoa virou lead). */
  firstCreatedAt: string
  /** Data da inscrição mais recente. */
  lastCreatedAt: string
  /** Alguma inscrição da pessoa tem pagamento confirmado. */
  paid: boolean
}

/**
 * A regra em si. `stage` ausente (pessoa sem registro de estágio) conta como
 * `novo`, que é o que as telas já assumem — então não é cliente.
 */
export function isCustomer(paid: boolean, stage: string | null | undefined): boolean {
  return paid || stage === 'fechado'
}

/**
 * Chaves de contato das pessoas que são clientes.
 * O estágio entra por `contactKey()`, nunca por `email ?? phone ?? id` cru:
 * o estágio é gravado com o e-mail em minúsculas, então uma chave montada à mão
 * com maiúscula nunca o encontra.
 */
export function customerKeySet(leads: Lead[], stages: StageLookup): Set<string> {
  const customers = new Set<string>()
  const paidKeys = new Set<string>()

  for (const lead of leads) {
    if (lead.payment_status === 'confirmed') paidKeys.add(contactKey(lead))
  }
  for (const lead of leads) {
    const key = contactKey(lead)
    if (isCustomer(paidKeys.has(key), stages[key]?.stage)) customers.add(key)
  }
  return customers
}

function timeOf(lead: Lead): number {
  const t = Date.parse(lead.created_at)
  return Number.isNaN(t) ? 0 : t
}

/**
 * Agrupa as inscrições por pessoa. A ordem dos grupos é a da inscrição mais
 * recente de cada um (mais novo primeiro), sem depender de a entrada já vir
 * ordenada.
 */
export function groupLeadsByContact(leads: Lead[]): ContactGroup[] {
  const ordered = leads
    .map((lead, index) => ({ lead, index }))
    .sort((a, b) => timeOf(b.lead) - timeOf(a.lead) || a.index - b.index)
    .map(item => item.lead)

  const byKey = new Map<string, Lead[]>()
  for (const lead of ordered) {
    const key = contactKey(lead)
    const list = byKey.get(key)
    if (list) list.push(lead)
    else byKey.set(key, [lead])
  }

  // O Map guarda a ordem de inserção, que aqui é a da inscrição mais recente.
  const groups: ContactGroup[] = []
  for (const [key, list] of byKey) {
    groups.push({
      key,
      leads: list,
      primary: list[0],
      firstCreatedAt: list[list.length - 1].created_at,
      lastCreatedAt: list[0].created_at,
      paid: list.some(l => l.payment_status === 'confirmed'),
    })
  }
  return groups
}
