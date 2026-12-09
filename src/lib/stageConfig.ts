export type Stage =
  | 'novo'
  | 'em_contato'
  | 'avaliacao_agendada'
  | 'avaliacao_feita'
  | 'follow_up'
  | 'proposta'
  | 'fechado'
  | 'perdido'

export interface StageDef {
  value:  Stage
  label:  string
  color:  string
  bg:     string
  border: string
}

// A ordem é a do funil e define as colunas do kanban.
// 'proposta' segue na lista porque há contatos parados nele: 'follow_up' descreve
// melhor a etapa, mas remover o valor invalidaria linhas existentes.
export const STAGES: StageDef[] = [
  { value: 'novo',               label: 'Novo',           color: 'color-mix(in srgb, var(--cat-azul) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-azul) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-azul) 35%, transparent)'  },
  { value: 'em_contato',         label: 'Em contato',     color: 'color-mix(in srgb, var(--cat-amarelo) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-amarelo) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-amarelo) 35%, transparent)'  },
  { value: 'avaliacao_agendada', label: 'Avaliação agendada', color: 'color-mix(in srgb, var(--cat-azul) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-azul) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-azul) 35%, transparent)' },
  { value: 'avaliacao_feita',    label: 'Avaliação feita', color: 'color-mix(in srgb, var(--cat-verde) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-verde) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-verde) 35%, transparent)'  },
  { value: 'follow_up',          label: 'Follow-up',      color: 'color-mix(in srgb, var(--cat-laranja) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-laranja) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-laranja) 35%, transparent)' },
  { value: 'proposta',           label: 'Proposta',       color: 'color-mix(in srgb, var(--cat-roxo) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-roxo) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-roxo) 35%, transparent)' },
  { value: 'fechado',            label: 'Fechado',        color: 'color-mix(in srgb, var(--cat-verde) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-verde) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-verde) 35%, transparent)'  },
  { value: 'perdido',            label: 'Perdido',        color: 'color-mix(in srgb, var(--cat-vermelho) 60%, var(--texto))', bg: 'color-mix(in srgb, var(--cat-vermelho) 12%, transparent)', border: 'color-mix(in srgb, var(--cat-vermelho) 35%, transparent)'   },
]

export function stageOf(value: string | undefined | null): StageDef {
  return STAGES.find(s => s.value === value) ?? STAGES[0]
}
