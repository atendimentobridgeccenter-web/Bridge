// Peças compartilhadas pelas páginas de Aulas e Professores (OS-032).
import type React from 'react'
import { X, Save, Loader2, AlertTriangle } from 'lucide-react'
import { BG_CARD, BORDER2, BORDER, ACCENT } from '@/lib/theme'
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[13px] font-medium text-ink-mute">{label}</label>
      {children}
    </div>
  )
}

export function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pb-5" style={{ borderBottom: `1px solid ${BORDER2}` }}>
      <p className="text-[13px] font-semibold" style={{ color: ACCENT }}>
        {title}
      </p>
      {children}
    </div>
  )
}

export function Drawer({ title, subtitle, onClose, children, footer }: {
  title: string; subtitle?: string; onClose: () => void
  children: React.ReactNode; footer: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative w-full max-w-[520px] h-full overflow-y-auto flex flex-col"
        style={{ background: BG_CARD, borderLeft: `1px solid ${BORDER}` }}
      >
        <div
          className="sticky top-0 z-10 px-6 py-4 flex items-center justify-between gap-3"
          style={{ background: BG_CARD, borderBottom: `1px solid ${BORDER}` }}
        >
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-ink truncate">{title}</p>
            {subtitle && <p className="text-[13px] text-ink-mute truncate mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-mute hover:text-ink hover:bg-tint/6 transition-all shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 px-6 py-5 flex flex-col gap-5">{children}</div>

        <div
          className="sticky bottom-0 px-6 py-4 flex items-center justify-end gap-2"
          style={{ background: BG_CARD, borderTop: `1px solid ${BORDER}` }}
        >
          {footer}
        </div>
      </div>
    </div>
  )
}

export function PrimaryBtn({ onClick, disabled, loading, children }: {
  onClick: () => void; disabled?: boolean; loading?: boolean; children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className="px-4 py-2 rounded-xl text-[13px] font-semibold flex items-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
      style={{ background: ACCENT, color: '#fff' }}
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
      {children}
    </button>
  )
}

export function GhostBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="px-4 py-2 rounded-xl text-[13px] font-medium text-ink-sub hover:text-ink hover:bg-tint/5 transition-all"
    >
      {children}
    </button>
  )
}

// ── Confirm dialog ────────────────────────────────────────────

export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel, loading }: {
  title: string; message: React.ReactNode; confirmLabel: string
  onConfirm: () => void; onCancel: () => void; loading?: boolean
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-5">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel} />
      <div
        className="relative w-full max-w-[400px] rounded-2xl p-6 flex flex-col gap-4"
        style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
      >
        <div className="flex items-start gap-3">
          <div
            className="p-2 rounded-xl shrink-0"
            style={{ background: 'var(--erro-fundo)', border: '1px solid color-mix(in srgb, var(--erro) 20%, transparent)' }}
          >
            <AlertTriangle className="w-4 h-4" style={{ color: 'var(--erro)' }} />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-ink">{title}</p>
            <div className="text-[13px] text-ink-sub mt-1.5 leading-relaxed">{message}</div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          <GhostBtn onClick={onCancel}>Cancelar</GhostBtn>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-[13px] font-semibold flex items-center gap-2 transition-all disabled:opacity-40"
            style={{ background: 'var(--erro)', color: 'var(--superficie)' }}
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Pieces ────────────────────────────────────────────────────

export function EmptyState({ icon: Icon, title, hint }: {
  icon: React.ElementType; title: string; hint?: string
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <Icon className="w-10 h-10 text-ink-mute" />
      <p className="text-[13px] text-ink-mute">{title}</p>
      {hint && <p className="text-[13px] text-ink-faint max-w-[320px] text-center">{hint}</p>}
    </div>
  )
}
