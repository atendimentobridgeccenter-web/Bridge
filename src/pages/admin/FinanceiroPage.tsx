import Cabecalho from '@/components/ui/Cabecalho'
import { alfa } from '@/lib/alfa'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  TrendingUp, CreditCard, ChevronRight, ArrowUpRight, Clock, CheckCircle2, Users,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { BG_CARD, BG_PAGE, BORDER, INK_FAINT, INK_MUTE, INK_SUB } from '@/lib/theme'
import { TZ } from '@/lib/timezone'

// ── Helpers ───────────────────────────────────────────────────


function fmtJPY(v: number) {
  return new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' }).format(v)
}

function fmtDate(iso: string | null) {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ,
    day: '2-digit', month: 'short', year: 'numeric',
  }).format(new Date(iso))
}

function thisMonth() {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  return start.toISOString()
}

function lastNMonths(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date()
    d.setMonth(d.getMonth() - (n - 1 - i))
    return {
      label: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(d),
      year: d.getFullYear(),
      month: d.getMonth(),
      start: new Date(d.getFullYear(), d.getMonth(), 1).toISOString(),
      end:   new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString(),
    }
  })
}

// ── Data ──────────────────────────────────────────────────────

interface FinRow {
  id: string; name: string | null; email: string | null
  payment_status: string; paid_at: string | null
  stripe_session_id: string | null; created_at: string
  products: { name: string } | null
}

interface StudentRow {
  id: string; name: string | null; email: string | null
  status: string; monthly_fee: number | null; payment_method: string | null
  enrollment_date: string | null; teacher: string | null; subject: string | null
}

function useFinanceiro() {
  return useQuery({
    queryKey: ['financeiro-data'],
    staleTime: 60_000,
    queryFn: async () => {
      const [leadsRes, studentsRes] = await Promise.all([
        supabase
          .from('leads')
          .select('id, name, email, payment_status, paid_at, stripe_session_id, created_at, products(name)')
          .neq('payment_status', 'none')
          .order('created_at', { ascending: false })
          .limit(500),
        supabase
          .from('students')
          .select('id, name, email, status, monthly_fee, payment_method, enrollment_date, teacher, subject')
          .order('enrollment_date', { ascending: false })
          .limit(500),
      ])
      return {
        leads:    (leadsRes.data ?? []) as unknown as FinRow[],
        students: (studentsRes.data ?? []) as StudentRow[],
      }
    },
  })
}

// ── Bar chart ─────────────────────────────────────────────────

function MonthlyChart({ leads }: { leads: FinRow[] }) {
  const months = lastNMonths(6)
  const confirmedLeads = leads.filter(l => l.payment_status === 'confirmed' && l.paid_at)

  const bars = months.map(m => {
    const count = confirmedLeads.filter(l => {
      const d = new Date(l.paid_at!)
      return d.getFullYear() === m.year && d.getMonth() === m.month
    }).length
    return { label: m.label, count }
  })

  const max = Math.max(...bars.map(b => b.count), 1)

  return (
    <div className="flex items-end gap-2 h-20 pt-2">
      {bars.map((b, i) => (
        <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1">
          <span className="text-[13px] font-medium tabular-nums" style={{ color: b.count > 0 ? 'var(--ok)' : INK_FAINT }}>
            {b.count > 0 ? b.count : ''}
          </span>
          <div
            className="w-full rounded-t-sm transition-all duration-700"
            style={{
              height: b.count > 0 ? `${Math.max((b.count / max) * 100, 8)}%` : '4px',
              background: i === bars.length - 1
                ? 'color-mix(in srgb, var(--ok) 70%, transparent)'
                : b.count > 0 ? 'color-mix(in srgb, var(--ok) 25%, transparent)' : 'rgba(var(--tint), 0.04)',
            }}
          />
          <span className="text-[13px]" style={{ color: INK_FAINT }}>{b.label}</span>
        </div>
      ))}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────

export default function FinanceiroPage() {
  const { data, isLoading } = useFinanceiro()

  const leads    = data?.leads    ?? []
  const students = data?.students ?? []

  // ── Aggregates ──────────────────────────────────────────────
  const confirmed       = leads.filter(l => l.payment_status === 'confirmed')
  const pending         = leads.filter(l => l.payment_status === 'pending')
  const thisMonthStart  = thisMonth()
  const confirmedMonth  = confirmed.filter(l => l.paid_at && l.paid_at >= thisMonthStart)

  const activeStudents  = students.filter(s => s.status === 'ativo')
  const mrr             = activeStudents.reduce((sum, s) => sum + (s.monthly_fee ?? 0), 0)
  const pendingStudents = activeStudents.filter(s => s.payment_method === 'dinheiro' || s.payment_method === 'deposito')

  const STATS = [
    {
      label: 'Pagamentos Confirmados',
      value: confirmed.length,
      sub:   `${confirmedMonth.length} este mês`,
      color: 'var(--ok)',
      icon:  CheckCircle2,
    },
    {
      label: 'Pendentes',
      value: pending.length,
      sub:   'aguardando confirmação',
      color: 'var(--atencao)',
      icon:  Clock,
    },
    {
      label: 'MRR (Mensalidades)',
      value: isLoading ? '—' : fmtJPY(mrr),
      sub:   `${activeStudents.length} alunos ativos`,
      color: 'var(--info)',
      icon:  TrendingUp,
    },
    {
      label: 'Alunos Ativos',
      value: activeStudents.length,
      sub:   `${pendingStudents.length} com pgto manual`,
      color: 'var(--atencao)',
      icon:  Users,
    },
  ]

  return (
    <div className="flex flex-col min-h-full" style={{ background: BG_PAGE }}>
      <div className="max-w-5xl w-full mx-auto px-6 py-8 flex flex-col gap-6">

        {/* ── Header ── */}
        <Cabecalho
          titulo="Financeiro"
          descricao={<>
            Pagamentos Stripe, mensalidades e receita consolidada
          </>}
          acoes={<>
          <Link
            to="/admin/cupons"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all"
            style={{ background: BG_CARD, border: `1px solid ${BORDER}`, color: 'color-mix(in srgb, var(--cat-roxo) 70%, var(--texto))' }}
          >
            Gerenciar Cupons <ArrowUpRight className="w-3 h-3" />
          </Link>
          </>}
        />

        {/* ── KPI cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {STATS.map(stat => (
            <div
              key={stat.label}
              className="p-4 rounded-xl flex flex-col gap-2.5"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px]" style={{ color: INK_MUTE }}>{stat.label}</span>
                <div className="w-6 h-6 rounded-md flex items-center justify-center"
                  style={{ background: `${alfa(stat.color, 9)}` }}>
                  <stat.icon className="w-3 h-3" style={{ color: stat.color }} />
                </div>
              </div>
              <p className="text-[24px] font-bold tabular-nums leading-none"
                style={{ color: isLoading ? 'var(--linha)' : stat.color }}>
                {isLoading ? '—' : stat.value}
              </p>
              <p className="text-[13px]" style={{ color: INK_FAINT }}>{stat.sub}</p>
            </div>
          ))}
        </div>

        {/* ── Chart + pending ── */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">

          {/* Monthly chart */}
          <div
            className="lg:col-span-3 p-5 rounded-xl"
            style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[13px] font-semibold text-[var(--texto)]">Pagamentos por mês</p>
                <p className="text-[13px] mt-0.5" style={{ color: INK_MUTE }}>
                  últimos 6 meses · confirmados via Stripe
                </p>
              </div>
            </div>
            {isLoading ? (
              <div className="flex items-end gap-2 h-20">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex-1 rounded animate-pulse"
                    style={{ height: `${20 + i * 10}%`, background: 'rgba(var(--tint), 0.04)' }} />
                ))}
              </div>
            ) : (
              <MonthlyChart leads={leads} />
            )}
          </div>

          {/* Pending payments */}
          <div
            className="lg:col-span-2 p-5 rounded-xl"
            style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
          >
            <div className="flex items-center justify-between mb-4">
              <p className="text-[13px] font-semibold text-[var(--texto)]">Pendentes</p>
              {pending.length > 0 && (
                <span
                  className="text-[13px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                  style={{ background: 'color-mix(in srgb, var(--atencao) 12%, transparent)', color: 'var(--atencao)' }}
                >
                  {pending.length}
                </span>
              )}
            </div>
            {isLoading ? (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-10 rounded-lg animate-pulse"
                    style={{ background: 'rgba(var(--tint), 0.04)' }} />
                ))}
              </div>
            ) : pending.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 gap-2">
                <CheckCircle2 className="w-6 h-6" style={{ color: 'var(--ok)' }} />
                <p className="text-[13px]" style={{ color: INK_FAINT }}>Nenhum pendente</p>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {pending.slice(0, 6).map(lead => (
                  <Link
                    key={lead.id}
                    to={`/admin/leads/${lead.id}`}
                    className="group flex items-center gap-3 px-3 py-2 rounded-lg transition-all hover:bg-tint/[0.03]"
                    style={{ border: '1px solid color-mix(in srgb, var(--atencao) 10%, transparent)' }}
                  >
                    <Clock className="w-3 h-3 shrink-0" style={{ color: 'var(--atencao)' }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-medium text-[var(--texto)] truncate">
                        {lead.name ?? lead.email ?? 'Anônimo'}
                      </p>
                      <p className="text-[13px] truncate" style={{ color: INK_MUTE }}>
                        {lead.products?.name ?? '—'}
                      </p>
                    </div>
                    <ChevronRight className="w-3 h-3 text-ink-mute group-hover:text-ink-mute transition-colors shrink-0" />
                  </Link>
                ))}
                {pending.length > 6 && (
                  <p className="text-[13px] text-center mt-1" style={{ color: INK_MUTE }}>
                    +{pending.length - 6} mais
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Confirmed payments list ── */}
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
        >
          <div className="flex items-center justify-between px-5 py-4"
            style={{ borderBottom: '1px solid rgba(var(--tint), 0.05)' }}>
            <div>
              <p className="text-[13px] font-semibold text-[var(--texto)]">Pagamentos Confirmados</p>
              <p className="text-[13px] mt-0.5" style={{ color: INK_MUTE }}>
                {confirmed.length} registros · confirmados via webhook Stripe
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="flex flex-col">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-5 py-3"
                  style={{ borderBottom: '1px solid rgba(var(--tint), 0.03)' }}>
                  <div className="flex-1 h-3 rounded animate-pulse" style={{ background: 'rgba(var(--tint), 0.05)' }} />
                  <div className="w-16 h-3 rounded animate-pulse" style={{ background: 'rgba(var(--tint), 0.04)' }} />
                </div>
              ))}
            </div>
          ) : confirmed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <CreditCard className="w-10 h-10 text-ink-mute" />
              <p className="text-[13px]" style={{ color: INK_FAINT }}>Nenhum pagamento confirmado ainda</p>
              <p className="text-[13px]" style={{ color: INK_FAINT }}>Configure o webhook Stripe para receber confirmações</p>
            </div>
          ) : (
            <div>
              {/* Table header */}
              <div
                className="grid px-5 py-2.5 text-[13px] font-semibold"
                style={{
                  gridTemplateColumns: '1fr 1fr 120px 120px',
                  color: INK_FAINT,
                  borderBottom: '1px solid rgba(var(--tint), 0.04)',
                }}
              >
                <span>Pessoa</span>
                <span>Produto</span>
                <span>Data</span>
                <span>Status</span>
              </div>

              {confirmed.slice(0, 50).map((lead, idx) => (
                <Link
                  key={lead.id}
                  to={`/admin/leads/${lead.id}`}
                  className="group grid px-5 py-3 transition-all hover:bg-tint/[0.025] items-center"
                  style={{
                    gridTemplateColumns: '1fr 1fr 120px 120px',
                    borderBottom: idx < confirmed.length - 1 ? '1px solid rgba(var(--tint), 0.03)' : 'none',
                  }}
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--texto)] truncate">
                      {lead.name ?? lead.email ?? 'Anônimo'}
                    </p>
                    {lead.email && (
                      <p className="text-[13px] truncate" style={{ color: INK_MUTE }}>{lead.email}</p>
                    )}
                  </div>
                  <p className="text-[13px] truncate" style={{ color: INK_SUB }}>
                    {lead.products?.name ?? '—'}
                  </p>
                  <p className="text-[13px] tabular-nums" style={{ color: INK_SUB }}>
                    {fmtDate(lead.paid_at)}
                  </p>
                  <span
                    className="inline-flex items-center gap-1 text-[13px] font-semibold px-2 py-0.5 rounded-full self-center"
                    style={{ background: 'color-mix(in srgb, var(--ok) 10%, transparent)', color: 'var(--ok)' }}
                  >
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    Confirmado
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* ── Mensalidades overview ── */}
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
        >
          <div className="flex items-center justify-between px-5 py-4"
            style={{ borderBottom: '1px solid rgba(var(--tint), 0.05)' }}>
            <div>
              <p className="text-[13px] font-semibold text-[var(--texto)]">Mensalidades — Alunos Ativos</p>
              <p className="text-[13px] mt-0.5" style={{ color: INK_MUTE }}>
                {activeStudents.length} alunos · {fmtJPY(mrr)}/mês estimado
              </p>
            </div>
            <Link
              to="/admin/alunos"
              className="flex items-center gap-1 text-[13px] transition-colors hover:opacity-80"
              style={{ color: 'var(--info)' }}
            >
              Gerenciar <ChevronRight className="w-3 h-3" />
            </Link>
          </div>

          {isLoading ? (
            <div className="flex flex-col gap-2 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 rounded-lg animate-pulse" style={{ background: 'rgba(var(--tint), 0.04)' }} />
              ))}
            </div>
          ) : activeStudents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2">
              <Users className="w-8 h-8 text-ink-mute" />
              <p className="text-[13px]" style={{ color: INK_FAINT }}>Nenhum aluno ativo</p>
            </div>
          ) : (
            <div>
              {activeStudents.slice(0, 10).map((s, idx) => (
                <div
                  key={s.id}
                  className="flex items-center gap-4 px-5 py-3"
                  style={{ borderBottom: idx < Math.min(activeStudents.length, 10) - 1 ? '1px solid rgba(var(--tint), 0.03)' : 'none' }}
                >
                  <div className="w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0"
                    style={{ background: 'color-mix(in srgb, var(--info) 12%, transparent)', color: 'var(--info)' }}>
                    {(s.name ?? s.email ?? '?')[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-[var(--texto)] truncate">{s.name ?? s.email ?? '—'}</p>
                    <p className="text-[13px] truncate" style={{ color: INK_MUTE }}>
                      {s.subject ?? '—'}{s.teacher ? ` · ${s.teacher}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[13px] font-semibold tabular-nums" style={{ color: 'var(--info)' }}>
                      {s.monthly_fee != null ? fmtJPY(s.monthly_fee) : '—'}
                    </p>
                    <p className="text-[13px]" style={{ color: INK_FAINT }}>/mês</p>
                  </div>
                </div>
              ))}
              {activeStudents.length > 10 && (
                <div className="px-5 py-3 text-center">
                  <Link to="/admin/alunos" className="text-[13px] transition-colors hover:opacity-70"
                    style={{ color: INK_MUTE }}>
                    +{activeStudents.length - 10} alunos · Ver todos
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

      </div>
    </div>
  )
}
