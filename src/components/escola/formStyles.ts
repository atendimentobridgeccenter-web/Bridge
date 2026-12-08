// Estilos de formulário usados em Aulas e Professores.
import type React from 'react'
import { BG_INPUT, BORDER } from '@/lib/theme'

// ── Shared form bits ──────────────────────────────────────────

export const inputCls = 'w-full px-3 py-2 rounded-xl text-[13px] text-ink placeholder:text-ink-faint outline-none transition-all'
export const inputStyle = { background: BG_INPUT, border: `1px solid ${BORDER}` }
export const selectCls = inputCls + ' appearance-none cursor-pointer'

export function focusBorder(e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
  (e.target as HTMLElement).style.borderColor = 'rgba(232,82,26,0.45)'
}
export function blurBorder(e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
  (e.target as HTMLElement).style.borderColor = BORDER
}
