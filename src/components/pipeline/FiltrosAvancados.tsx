// src/components/pipeline/FiltrosAvancados.tsx
//
// Filtro avançado (OS-029): um botão "Filtros" com o número de filtros ligados e
// um painel com os campos. Os campos vêm de uma lista (`fields`), então somar um
// filtro novo é somar um item, sem mexer no painel.
//
// Genérico em T: o componente não conhece o Pipeline. Quem usa diz quais campos
// existem e o que cada um aceita.

import { useEffect, useId, useRef, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import Botao from '@/components/ui/Botao'
import { BG_DROP, BG_INPUT, BORDER, LARANJA_ACAO, SOMBRA_FLUTUA } from '@/lib/theme'

export interface FilterOption { value: string; label: string; hint?: string }

export interface DateRangeValue { from: string; to: string }

interface BaseField { key: string; label: string }

/** Uma escolha entre opções; `neutral` é o valor de "sem filtro". */
export interface SingleField extends BaseField { kind: 'single'; options: FilterOption[]; neutral: string }
/** Várias escolhas (OU). Lista vazia = sem filtro. */
export interface MultiField extends BaseField { kind: 'multi'; options: FilterOption[]; emptyHint?: string }
/** Intervalo de datas. `presets` preenchem de/até de uma vez. */
export interface DateRangeField extends BaseField {
  kind: 'dateRange'
  presets: { label: string; range: () => DateRangeValue }[]
}
export type FilterField = SingleField | MultiField | DateRangeField

type AnyValue = Record<string, unknown>

function isActive(field: FilterField, value: unknown): boolean {
  if (field.kind === 'single')    return value !== field.neutral
  if (field.kind === 'multi')     return (value as string[]).length > 0
  const r = value as DateRangeValue
  return !!(r.from || r.to)
}

function fmtDay(day: string): string {
  const [y, m, d] = day.split('-')
  return y && m && d ? `${d}/${m}/${y}` : day
}

/** Texto curto do que o filtro está fazendo, para o chip. */
function summarize(field: FilterField, value: unknown): string {
  if (field.kind === 'single') {
    return field.options.find(o => o.value === value)?.label ?? String(value)
  }
  if (field.kind === 'multi') {
    const picked = (value as string[]).map(v => field.options.find(o => o.value === v)?.label ?? v)
    return picked.length > 2 ? `${picked.slice(0, 2).join(', ')} +${picked.length - 2}` : picked.join(', ')
  }
  const r = value as DateRangeValue
  if (r.from && r.to) return r.from === r.to ? fmtDay(r.from) : `${fmtDay(r.from)} a ${fmtDay(r.to)}`
  return r.from ? `desde ${fmtDay(r.from)}` : `até ${fmtDay(r.to)}`
}

const toggleStyle = (on: boolean) => on
  ? { background: 'color-mix(in srgb, var(--laranja-acao) 15%, transparent)', color: 'var(--laranja-texto)', border: `1px solid ${LARANJA_ACAO}` }
  : { background: BG_INPUT, color: 'var(--texto)', border: `1px solid ${BORDER}` }

const TOGGLE = 'min-h-[42px] px-3 rounded-lg text-[13px] font-medium text-left transition-colors'

export default function FiltrosAvancados<T extends object>({ fields, value, onChange, empty, extraActive = 0, onClear }: {
  fields:   FilterField[]
  value:    T
  onChange: (next: T) => void
  /** Estado sem filtro nenhum, usado por "Limpar filtros". */
  empty:    T
  /** Filtros ligados que não são campos do painel (ex.: a caixa de busca). */
  extraActive?: number
  /** Chamado por "Limpar filtros" (padrão: onChange(empty)). */
  onClear?: () => void
}) {
  const v = value as AnyValue
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel  = useRef<HTMLDivElement>(null)
  const titleId = useId()

  // Em tela estreita o botão pode estar longe da borda direita e o painel
  // sairia da janela; ali ele passa a ocupar a largura da tela, abaixo do botão.
  const [narrow, setNarrow] = useState(false)
  const [belowButton, setBelowButton] = useState(0)
  useEffect(() => {
    if (!open) return
    const measure = () => {
      setNarrow(window.innerWidth < 700)
      setBelowButton((button.current?.getBoundingClientRect().bottom ?? 0) + 8)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open])

  const activeFields = fields.filter(f => isActive(f, v[f.key]))
  const count = activeFields.length

  function set(key: string, next: unknown) { onChange({ ...value, [key]: next } as T) }
  function clearAll() { if (onClear) onClear(); else onChange(empty) }

  function close() { setOpen(false); button.current?.focus() }

  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    function outside(e: MouseEvent) {
      const target = e.target as Node
      if (panel.current?.contains(target) || button.current?.contains(target)) return
      setOpen(false)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus() }
    }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', key) }
  }, [open])

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Botao
          ref={button}
          variante="secundario"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(o => !o)}
          className="whitespace-nowrap"
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          Filtros
          {count > 0 && (
            <span aria-label={`${count} ${count === 1 ? 'filtro ligado' : 'filtros ligados'}`}
              className="ml-1 min-w-[22px] h-[22px] px-1.5 rounded-full text-[13px] font-bold inline-flex items-center justify-center tabular-nums"
              style={{ background: LARANJA_ACAO, color: 'var(--texto)' }}>
              {count}
            </span>
          )}
        </Botao>

        {open && (
          <div
            ref={panel}
            role="dialog"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={narrow
              ? 'fixed left-4 right-4 z-50 rounded-2xl flex flex-col outline-none'
              : 'absolute right-0 top-full mt-2 z-50 rounded-2xl flex flex-col outline-none'}
            style={{
              ...(narrow
                ? { top: belowButton, maxHeight: `calc(100dvh - ${belowButton + 16}px)` }
                : { width: 'min(620px, calc(100vw - 32px))', maxHeight: 'min(72vh, 680px)' }),
              background: BG_DROP, border: `1px solid ${BORDER}`, boxShadow: SOMBRA_FLUTUA,
            }}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3 shrink-0" style={{ borderBottom: `1px solid ${BORDER}` }}>
              <h2 id={titleId} className="text-[15px] font-bold text-ink">Filtros</h2>
              <Botao icone variante="fantasma" aria-label="Fechar filtros" onClick={close}>
                <X className="w-4 h-4" />
              </Botao>
            </div>

            <div className="overflow-y-auto px-5 py-4 flex flex-col gap-5">
              {fields.map(field => (
                <fieldset key={field.key} className="flex flex-col gap-2 min-w-0" data-filter={field.key}>
                  <legend className="text-[13px] font-semibold text-ink-sub mb-1">{field.label}</legend>

                  {field.kind === 'single' && (
                    <div className="flex flex-wrap gap-2">
                      {field.options.map(o => (
                        <button key={o.value} type="button" aria-pressed={v[field.key] === o.value}
                          onClick={() => set(field.key, o.value)}
                          className={TOGGLE} style={toggleStyle(v[field.key] === o.value)}>
                          {o.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {field.kind === 'multi' && (
                    field.options.length === 0
                      ? <p className="text-[13px] text-ink-faint">{field.emptyHint ?? 'Nada para escolher ainda.'}</p>
                      : (
                        <div className="flex flex-wrap gap-2 overflow-y-auto" style={{ maxHeight: 200 }}>
                          {field.options.map(o => {
                            const picked = (v[field.key] as string[]).includes(o.value)
                            return (
                              <button key={o.value} type="button" aria-pressed={picked}
                                onClick={() => set(field.key, picked
                                  ? (v[field.key] as string[]).filter(x => x !== o.value)
                                  : [...(v[field.key] as string[]), o.value])}
                                className={TOGGLE} style={{ ...toggleStyle(picked), maxWidth: '100%', overflowWrap: 'anywhere' }}>
                                {o.label}{o.hint && <span className="ml-1.5 opacity-60 tabular-nums">{o.hint}</span>}
                              </button>
                            )
                          })}
                        </div>
                      )
                  )}

                  {field.kind === 'dateRange' && (() => {
                    const r = v[field.key] as DateRangeValue
                    const inputCls = 'rounded-lg px-3 text-[13px] text-ink min-w-0 flex-1'
                    const inputSty = { height: 42, background: BG_INPUT, border: `1px solid ${BORDER}` }
                    return (
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-wrap gap-2">
                          {field.presets.map(p => (
                            <button key={p.label} type="button" onClick={() => set(field.key, p.range())}
                              className={TOGGLE} style={toggleStyle(false)}>{p.label}</button>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="flex items-center gap-2 text-[13px] text-ink-mute flex-1 min-w-[180px]">
                            De
                            <input type="date" value={r.from} max={r.to || undefined} className={inputCls} style={inputSty}
                              onChange={e => set(field.key, { ...r, from: e.target.value })} />
                          </label>
                          <label className="flex items-center gap-2 text-[13px] text-ink-mute flex-1 min-w-[180px]">
                            Até
                            <input type="date" value={r.to} min={r.from || undefined} className={inputCls} style={inputSty}
                              onChange={e => set(field.key, { ...r, to: e.target.value })} />
                          </label>
                        </div>
                      </div>
                    )
                  })()}
                </fieldset>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-3 shrink-0" style={{ borderTop: `1px solid ${BORDER}` }}>
              <Botao variante="fantasma" onClick={clearAll} disabled={count + extraActive === 0}>Limpar filtros</Botao>
              <Botao onClick={close}>Pronto</Botao>
            </div>
          </div>
        )}
      </div>

      {(activeFields.length > 0) && (
        <ul className="flex flex-wrap items-center gap-2" aria-label="Filtros ligados">
          {activeFields.map(field => (
            <li key={field.key}>
              <button type="button"
                aria-label={`Remover filtro ${field.label}: ${summarize(field, v[field.key])}`}
                onClick={() => set(field.key, field.kind === 'single' ? field.neutral : field.kind === 'multi' ? [] : { from: '', to: '' })}
                className="inline-flex items-center gap-2 min-h-[42px] pl-3.5 pr-3 rounded-full text-[13px] font-medium transition-colors max-w-full"
                style={toggleStyle(true)}>
                <span className="truncate"><span className="opacity-70">{field.label}:</span> {summarize(field, v[field.key])}</span>
                <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
          <li>
            <Botao variante="fantasma" onClick={clearAll}>Limpar filtros</Botao>
          </li>
        </ul>
      )}
    </div>
  )
}
