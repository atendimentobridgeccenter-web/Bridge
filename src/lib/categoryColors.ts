// Paleta das categorias de aula (OS-033). Os valores vivem em src/index.css.

export const CATEGORY_COLORS = [
  { key: 'vermelho', label: 'Vermelho' }, { key: 'laranja', label: 'Laranja' },
  { key: 'amarelo',  label: 'Amarelo'  }, { key: 'verde',   label: 'Verde'   },
  { key: 'azul',     label: 'Azul'     }, { key: 'roxo',    label: 'Roxo'    },
  { key: 'rosa',     label: 'Rosa'     }, { key: 'cinza',   label: 'Cinza'   },
] as const

export type CategoryColor = typeof CATEGORY_COLORS[number]['key']

/** Fundo suave + barra na cor; sem categoria, cartão neutro. */
export function categoryStyle(color: CategoryColor | undefined) {
  return color
    ? { background: `color-mix(in srgb, var(--cat-${color}) 20%, var(--superficie))`, borderLeft: `4px solid var(--cat-${color})` }
    : { background: 'var(--superficie-2)', borderLeft: '4px solid var(--linha)' }
}
