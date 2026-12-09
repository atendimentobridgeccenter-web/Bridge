import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Mail, Phone, User, MapPin, FileText,
  Calendar, CheckCircle2, XCircle, ShoppingBag,
  ExternalLink, ChevronDown, ChevronUp, RefreshCw,
  CreditCard, Link2,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { contactKey } from '@/lib/contactKey'
import ContactPipelinePanel from '@/components/ContactPipelinePanel'
import { useLeadProfile } from '@/hooks/useLeadProfile'
import type { LeadInteraction, LeadPurchase } from '@/hooks/useLeadProfile'
import type { FormNode } from '@/components/form-builder/FormBuilder'
import { useContactStage, useContactStageHistory } from '@/hooks/useContactStage'
import { STAGES, stageOf } from '@/lib/stageConfig'
import StageSelector from '@/components/StageSelector'
import { BG_PAGE, BG_CARD2, BG_CARD, BORDER2, BORDER } from '@/lib/theme'
import { scoreAssessment } from '@/lib/assessment'
import { TZ } from '@/lib/timezone'

// ── Helpers ───────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ,
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))
}

function fmtDateShort(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ,
    day: '2-digit', month: 'short', year: 'numeric',
  }).format(new Date(iso))
}

function displayName(i: LeadInteraction) {
  if (i.name) return i.name
  const a = i.answers ?? {}
  return a['name'] ?? a['nome'] ?? a['full_name'] ?? ''
}

function resolveTitle(nodeId: string, nodes: FormNode[]) {
  return nodes.find(n => n.id === nodeId)?.title ?? `Campo ${nodeId.slice(0, 6)}`
}

// ── Avaliação de nivelamento (OS-013) ──────────────────────────
// O nível/pontuação SEMPRE são recalculados aqui a partir de `{nodeId}.q.*`
// com a mesma função pura da OS-012 (src/lib/assessment.ts) — nunca lemos o
// `{nodeId}` gravado pelo navegador. Isso garante que o perfil bate com a
// ficha do aluno, que o servidor (OS-010) recalcula do mesmo jeito.

interface AssessmentRow {
  questionTitle: string
  optionLabel:   string
  points:        number | null  // null = questão/alternativa não existe mais na config atual
}

interface AssessmentDisplay {
  nodeId:     string
  nodeTitle:  string
  level:      string | null
  incomplete: boolean  // true = há questão da config atual sem resposta válida (regra da migration 034)
  score:      number
  maxScore:   number
  rows:       AssessmentRow[]
}

// Mesma regra de completude da migration 034 (create_student_draft_from_lead):
// toda questão da configuração atual precisa de uma resposta que aponte para
// uma alternativa existente com pontos numéricos. Se faltar uma, o servidor
// não calcula o nível — o perfil não pode mostrar um nível que a ficha não tem.
function isAssessmentComplete(config: NonNullable<FormNode['assessment']>, questionAnswers: Record<string, string>): boolean {
  for (const question of config.questions) {
    const optionId = questionAnswers[question.id]
    if (!optionId) return false
    const option = question.options.find(o => o.id === optionId)
    if (!option || typeof option.points !== 'number' || Number.isNaN(option.points)) return false
  }
  return true
}

function buildAssessmentDisplays(nodes: FormNode[], answers: Record<string, string>): AssessmentDisplay[] {
  const displays: AssessmentDisplay[] = []
  for (const node of nodes) {
    if (node.type !== 'assessment' || !node.assessment) continue

    const prefix = `${node.id}.q.`
    const questionAnswers: Record<string, string> = {}
    for (const [key, value] of Object.entries(answers)) {
      if (key.startsWith(prefix) && value) questionAnswers[key.slice(prefix.length)] = value
    }
    // Lead não fez esta avaliação — nada a mostrar, nada muda na tela.
    if (Object.keys(questionAnswers).length === 0) continue

    const result   = scoreAssessment(node.assessment, questionAnswers)
    const complete = isAssessmentComplete(node.assessment, questionAnswers)
    const rows: AssessmentRow[] = Object.entries(questionAnswers).map(([questionId, optionId]) => {
      const question = node.assessment!.questions.find(q => q.id === questionId)
      if (!question) return { questionTitle: 'Questão removida', optionLabel: '—', points: null }
      const option = question.options.find(o => o.id === optionId)
      if (!option) return { questionTitle: question.title, optionLabel: 'Alternativa removida', points: null }
      return { questionTitle: question.title, optionLabel: option.label, points: option.points }
    })

    displays.push({
      nodeId:     node.id,
      nodeTitle:  node.title || 'Avaliação de nivelamento',
      level:      complete ? result.level : null,
      incomplete: !complete,
      score:      result.score,
      maxScore:   result.maxScore,
      rows,
    })
  }
  return displays
}

// Chaves técnicas de blocos `assessment` que nunca devem aparecer cruas na
// lista genérica de respostas: `{nodeId}`, `{nodeId}.score` e `{nodeId}.q.*`.
function isAssessmentTechnicalKey(key: string, nodes: FormNode[]): boolean {
  for (const node of nodes) {
    if (node.type !== 'assessment') continue
    if (key === node.id || key === `${node.id}.score` || key.startsWith(`${node.id}.q.`)) return true
  }
  return false
}

function AssessmentBlock({ display }: { display: AssessmentDisplay }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-lg px-3 py-2.5" style={{ background: BG_CARD2, border: `1px solid ${BORDER2}` }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-[13px] font-semibold text-ink-faint mb-0.5">
            {display.nodeTitle}
          </p>
          <p className="text-[13px] text-ink">
            {display.level
              ? `Nível ${display.level}`
              : display.incomplete
                ? 'Nível não calculado (avaliação incompleta)'
                : 'Nível não calculado'}
            <span className="text-ink-faint">
              {' · '}{display.score} de {display.maxScore} pontos
            </span>
          </p>
        </div>
        {display.rows.length > 0 && (
          <button
            onClick={() => setOpen(o => !o)}
            className="shrink-0 flex items-center gap-1 text-[13px] text-ink-mute hover:text-ink-sub transition-colors"
          >
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {open ? 'Ocultar questões' : `${display.rows.length} ${display.rows.length === 1 ? 'questão' : 'questões'}`}
          </button>
        )}
      </div>

      {open && display.rows.length > 0 && (
        <div className="mt-2.5 pt-2.5 border-t flex flex-col gap-1.5" style={{ borderColor: BORDER2 }}>
          {display.rows.map((row, i) => (
            <div key={i} className="flex items-start justify-between gap-3 text-[13px]">
              <span className="text-ink-mute">{row.questionTitle}</span>
              <span className={cn('text-right shrink-0', row.points === null ? 'text-ink-faint italic' : 'text-ink')}>
                {row.optionLabel}{row.points !== null && ` (${row.points} pt${row.points !== 1 ? 's' : ''})`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const PRODUCT_COLORS = [
  { bg: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)',  text: 'var(--laranja-acao)', border: 'color-mix(in srgb, var(--laranja-acao) 25%, transparent)'   },
  { bg: 'color-mix(in srgb, var(--info) 10%, transparent)', text: 'var(--info)', border: 'color-mix(in srgb, var(--info) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--cat-roxo) 10%, transparent)',text: 'var(--cat-roxo)', border: 'color-mix(in srgb, var(--cat-roxo) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--ok) 10%, transparent)', text: 'var(--ok)', border: 'color-mix(in srgb, var(--ok) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--atencao) 10%, transparent)', text: 'var(--atencao)', border: 'color-mix(in srgb, var(--atencao) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--cat-rosa) 10%, transparent)',text: 'var(--cat-rosa)', border: 'color-mix(in srgb, var(--cat-rosa) 25%, transparent)' },
]

function productColor(name: string | null | undefined) {
  if (!name) return PRODUCT_COLORS[0]
  return PRODUCT_COLORS[name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % PRODUCT_COLORS.length]
}

function initials(name: string | null | undefined, fallback: string) {
  const n = name?.trim() || fallback
  return n.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}

// ── Interaction card ──────────────────────────────────────────

function InteractionCard({
  interaction,
  isPrimary,
  purchase,
}: {
  interaction:  LeadInteraction
  isPrimary:    boolean
  purchase?:    LeadPurchase
}) {
  const [expanded, setExpanded] = useState(false)
  const color = productColor(interaction.product_name)
  const assessmentDisplays = buildAssessmentDisplays(interaction.product_nodes, interaction.answers ?? {})
  const entries = Object.entries(interaction.answers ?? {})
    .filter(([k, v]) => !!v && !isAssessmentTechnicalKey(k, interaction.product_nodes))
  const hasUtm = interaction.utm_source || interaction.utm_campaign || interaction.utm_medium

  return (
    <div
      className={cn('rounded-xl overflow-hidden transition-all', isPrimary && 'ring-1 ring-[color-mix(in_srgb,var(--laranja-acao)_20%,transparent)]')}
      style={{ background: BG_CARD, border: `1px solid ${isPrimary ? 'color-mix(in srgb, var(--laranja-acao) 20%, transparent)' : BORDER}` }}
    >
      {/* Card header */}
      <div className="px-5 py-4 flex items-start gap-4">
        {/* Timeline dot */}
        <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
          <div className="w-3 h-3 rounded-full ring-2"
            style={{
              background: purchase ? 'var(--ok)' : interaction.qualified ? 'var(--laranja-acao)' : 'var(--superficie-2)',
              outline: `2px solid ${BG_CARD}`,
            }} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Product badge */}
              {interaction.product_name ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[13px] font-semibold"
                  style={{ background: color.bg, color: color.text, border: `1px solid ${color.border}` }}>
                  {interaction.product_name}
                </span>
              ) : (
                <span className="text-[13px] text-ink-faint italic">Produto removido</span>
              )}

              {/* Qualified badge */}
              {purchase ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[13px] font-semibold"
                  style={{ background: 'color-mix(in srgb, var(--ok) 12%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 25%, transparent)' }}>
                  <ShoppingBag className="w-2.5 h-2.5" /> Compra confirmada
                </span>
              ) : interaction.qualified ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[13px] font-semibold"
                  style={{ background: 'color-mix(in srgb, var(--laranja-acao) 8%, transparent)', color: 'var(--laranja-texto)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 20%, transparent)' }}>
                  <CheckCircle2 className="w-2.5 h-2.5" /> Qualificado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[13px] font-medium"
                  style={{ background: 'color-mix(in srgb, var(--erro) 6%, transparent)', color: 'var(--erro)', border: '1px solid color-mix(in srgb, var(--erro) 12%, transparent)' }}>
                  <XCircle className="w-2.5 h-2.5" /> Desqualificado
                </span>
              )}

              {isPrimary && (
                <span className="text-[13px] px-1.5 py-0.5 rounded font-medium"
                  style={{ background: 'color-mix(in srgb, var(--laranja-acao) 8%, transparent)', color: 'color-mix(in srgb, var(--laranja-acao) 60%, transparent)' }}>
                  Esta entrada
                </span>
              )}
            </div>

            <p className="text-[13px] text-ink-mute whitespace-nowrap">{fmtDate(interaction.created_at)}</p>
          </div>

          {/* Purchase stripe session */}
          {purchase?.stripe_session_id && (
            <p className="text-[13px] font-mono text-ink-faint mt-1.5 truncate">
              Session: {purchase.stripe_session_id}
            </p>
          )}

          {/* UTM quick info */}
          {hasUtm && (
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {interaction.utm_source && (
                <span className="text-[13px] px-1.5 py-0.5 rounded"
                  style={{ background: 'rgba(var(--tint), 0.04)', color: 'var(--texto-mute)' }}>
                  {interaction.utm_source}
                  {interaction.utm_medium && ` / ${interaction.utm_medium}`}
                </span>
              )}
              {interaction.utm_campaign && (
                <span className="text-[13px] text-ink-faint">{interaction.utm_campaign}</span>
              )}
            </div>
          )}
        </div>

        {/* Toggle answers */}
        {entries.length > 0 && (
          <button
            onClick={() => setExpanded(e => !e)}
            className="shrink-0 flex items-center gap-1 text-[13px] text-ink-mute hover:text-ink-sub transition-colors mt-0.5"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {expanded ? 'Ocultar' : `${entries.length} resposta${entries.length !== 1 ? 's' : ''}`}
          </button>
        )}
      </div>

      {/* Avaliação de nivelamento (OS-013) — sempre visível quando o lead fez a avaliação */}
      {assessmentDisplays.length > 0 && (
        <div className="px-5 pb-4 flex flex-col gap-2">
          {assessmentDisplays.map(d => <AssessmentBlock key={d.nodeId} display={d} />)}
        </div>
      )}

      {/* Answers accordion */}
      {expanded && entries.length > 0 && (
        <div className="px-5 pb-4 flex flex-col gap-2 border-t" style={{ borderColor: BORDER2 }}>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {entries.map(([nodeId, answer]) => (
              <div key={nodeId} className="rounded-lg px-3 py-2.5"
                style={{ background: BG_CARD2, border: `1px solid ${BORDER2}` }}>
                <p className="text-[13px] font-semibold text-ink-faint mb-0.5">
                  {resolveTitle(nodeId, interaction.product_nodes)}
                </p>
                <p className="text-[13px] text-ink break-words">{answer}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Info row ──────────────────────────────────────────────────

function InfoRow({ icon: Icon, label, value }: {
  icon: React.ElementType; label: string; value: string | null | undefined
}) {
  if (!value) return null
  return (
    <div className="flex items-start gap-3">
      <Icon className="w-3.5 h-3.5 text-ink-faint mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-[13px] text-ink-faint">{label}</p>
        <p className="text-[13px] text-ink mt-0.5 break-words">{value}</p>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────

export default function LeadProfilePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: profile, isLoading, error, refetch } = useLeadProfile(id)

  // Hooks must be called unconditionally — before any early returns
  const primary = profile?.primary
  const ckey    = primary ? contactKey(primary) : undefined
  const { data: currentStage } = useContactStage(ckey)
  const { data: stageHistory = [] } = useContactStageHistory(ckey)

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: BG_PAGE }}>
        <RefreshCw className="w-5 h-5 text-ink-faint animate-spin" />
      </div>
    )
  }

  if (error || !profile || !primary) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: BG_PAGE }}>
        <p className="text-[14px] text-ink-mute">Lead não encontrado.</p>
        <button onClick={() => navigate('/admin/leads')}
          className="text-[13px] text-ink-mute hover:text-ink transition-colors flex items-center gap-1.5">
          <ArrowLeft className="w-3.5 h-3.5" /> Voltar para Leads
        </button>
      </div>
    )
  }

  const { interactions, purchases } = profile
  const name     = displayName(primary)
  const initials_ = initials(name, primary.email ?? primary.phone ?? '?')

  const hasUtm = primary.utm_source || primary.utm_campaign || primary.utm_medium
    || primary.utm_term || primary.utm_content || primary.referrer

  // Build a set of product_ids that have confirmed purchases
  const purchasedProductIds = new Set(purchases.map(p => p.product_id))

  return (
    <div className="min-h-screen" style={{ background: BG_PAGE }}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">

        {/* ── Top bar ── */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/admin/leads')}
            className="flex items-center gap-2 text-[13px] text-ink-mute hover:text-ink transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Leads
          </button>
          <button
            onClick={() => refetch()}
            className="flex items-center gap-1.5 text-[13px] text-ink-faint hover:text-ink-sub transition-colors"
          >
            <RefreshCw className="w-3 h-3" /> Atualizar
          </button>
        </div>

        {/* ── Hero card ── */}
        <div className="rounded-2xl px-6 py-5 flex items-center gap-5"
          style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-[20px] font-bold shrink-0"
            style={{ background: 'color-mix(in srgb, var(--laranja-acao) 12%, transparent)', color: 'var(--laranja-texto)' }}>
            {initials_}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[20px] font-bold text-ink tracking-tight truncate">
              {name || <span className="text-ink-faint font-normal">Sem nome</span>}
            </h1>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {primary.email && (
                <span className="flex items-center gap-1 text-[13px] text-ink-sub">
                  <Mail className="w-3 h-3" /> {primary.email}
                </span>
              )}
              {primary.phone && (
                <span className="flex items-center gap-1 text-[13px] text-ink-sub">
                  <Phone className="w-3 h-3" /> {primary.phone}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <StageSelector contactKey={ckey} currentStage={currentStage} />
            {primary.qualified
              ? <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-semibold"
                  style={{ background: 'color-mix(in srgb, var(--ok) 8%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 15%, transparent)' }}>
                  <CheckCircle2 className="w-3 h-3" /> Qualificado
                </span>
              : <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-semibold"
                  style={{ background: 'color-mix(in srgb, var(--erro) 6%, transparent)', color: 'var(--erro)', border: '1px solid color-mix(in srgb, var(--erro) 12%, transparent)' }}>
                  <XCircle className="w-3 h-3" /> Desqualificado
                </span>
            }
            {purchases.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-semibold"
                style={{ background: 'color-mix(in srgb, var(--ok) 8%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 20%, transparent)' }}>
                <ShoppingBag className="w-3 h-3" />
                {purchases.length} compra{purchases.length !== 1 ? 's' : ''}
              </span>
            )}
            <span className="text-[13px] text-ink-faint">
              {fmtDateShort(primary.created_at)}
            </span>
          </div>
        </div>

        {/* ── Avaliação e follow-ups ── */}
        {ckey && (
          <div className="mb-6">
            <ContactPipelinePanel
              contactKey={ckey}
              leadId={primary.id}
              currentStage={currentStage?.stage ?? null}
            />
          </div>
        )}

        {/* ── Main grid ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">

          {/* Left column */}
          <div className="flex flex-col gap-4">

            {/* Contact card */}
            <div className="rounded-xl p-4 flex flex-col gap-3"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <p className="text-[13px] font-semibold text-ink-faint">Contato</p>
              <InfoRow icon={User}     label="Nome"     value={primary.name} />
              <InfoRow icon={Mail}     label="E-mail"   value={primary.email} />
              <InfoRow icon={Phone}    label="Telefone" value={primary.phone} />
              <InfoRow icon={FileText} label="CPF"      value={primary.answers?.cpf ?? null} />
              <InfoRow icon={MapPin}   label="Cidade"   value={
                primary.answers?.city
                  ? `${primary.answers.city}${primary.answers.state ? ` — ${primary.answers.state}` : ''}`
                  : null
              } />
              <InfoRow icon={Calendar} label="1ª interação" value={fmtDate(
                [...interactions].sort((a, b) =>
                  new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
                )[0]?.created_at ?? primary.created_at
              )} />
            </div>

            {/* UTM card */}
            {hasUtm && (
              <div className="rounded-xl p-4 flex flex-col gap-3"
                style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
                <p className="text-[13px] font-semibold text-ink-faint">Origem</p>
                <InfoRow icon={ExternalLink} label="Fonte (utm_source)"     value={primary.utm_source} />
                <InfoRow icon={ExternalLink} label="Meio (utm_medium)"      value={primary.utm_medium} />
                <InfoRow icon={ExternalLink} label="Campanha (utm_campaign)"value={primary.utm_campaign} />
                <InfoRow icon={ExternalLink} label="Termo (utm_term)"       value={primary.utm_term} />
                <InfoRow icon={ExternalLink} label="Conteúdo (utm_content)" value={primary.utm_content} />
                <InfoRow icon={Link2}        label="Referrer"               value={primary.referrer} />
              </div>
            )}

            {/* Purchases card */}
            {purchases.length > 0 && (
              <div className="rounded-xl p-4 flex flex-col gap-3"
                style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
                <p className="text-[13px] font-semibold text-ink-faint">
                  Compras confirmadas ({purchases.length})
                </p>
                {purchases.map(p => {
                  const c = productColor(p.product_name)
                  return (
                    <div key={p.product_id} className="flex items-start gap-3 rounded-lg p-3"
                      style={{ background: 'color-mix(in srgb, var(--ok) 4%, transparent)', border: '1px solid color-mix(in srgb, var(--ok) 12%, transparent)' }}>
                      <CreditCard className="w-3.5 h-3.5 text-[var(--ok)] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-semibold"
                          style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}>
                          {p.product_name}
                        </span>
                        <p className="text-[13px] text-ink-mute mt-1">{fmtDateShort(p.purchased_at)}</p>
                        {p.stripe_session_id && (
                          <p className="text-[13px] font-mono text-ink-mute mt-0.5 truncate">{p.stripe_session_id}</p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Stats */}
            <div className="rounded-xl p-4 grid grid-cols-3 gap-3"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <div className="text-center">
                <p className="text-[22px] font-bold text-[var(--laranja-texto)]">{interactions.length}</p>
                <p className="text-[13px] text-ink-faint mt-0.5">Interações</p>
              </div>
              <div className="text-center">
                <p className="text-[22px] font-bold text-[var(--ok)]">{purchases.length}</p>
                <p className="text-[13px] text-ink-faint mt-0.5">Compras</p>
              </div>
              <div className="text-center">
                <p className="text-[22px] font-bold text-[color-mix(in_srgb,var(--cat-roxo)_70%,var(--texto))]">
                  {new Set(interactions.map(i => i.product_id).filter(Boolean)).size}
                </p>
                <p className="text-[13px] text-ink-faint mt-0.5">Produtos</p>
              </div>
            </div>

            {/* Pipeline steps */}
            <div className="rounded-xl p-4 flex flex-col gap-3"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <p className="text-[13px] font-semibold text-ink-faint">Pipeline</p>
              <div className="flex flex-col gap-1">
                {STAGES.map((s, idx) => {
                  const currentIdx = STAGES.findIndex(x => x.value === (currentStage?.stage ?? 'novo'))
                  const done    = idx <  currentIdx
                  const active  = idx === currentIdx
                  return (
                    <div key={s.value} className="flex items-center gap-2.5">
                      <div className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          background: active ? s.bg : done ? 'rgba(var(--tint), 0.06)' : 'transparent',
                          border: `1px solid ${active ? s.border : done ? 'rgba(var(--tint), 0.1)' : 'rgba(var(--tint), 0.06)'}`,
                        }}>
                        {done && <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'rgba(var(--tint), 0.25)', display: 'block' }} />}
                        {active && <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.color, display: 'block' }} />}
                      </div>
                      <span className="text-[13px]" style={{ color: active ? s.color : done ? 'var(--texto-sub)' : 'var(--texto-mute)' }}>
                        {s.label}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* History */}
              {stageHistory.length > 0 && (
                <div className="flex flex-col gap-1.5 mt-1 pt-3" style={{ borderTop: '1px solid rgba(var(--tint), 0.05)' }}>
                  <p className="text-[13px] font-semibold text-ink-faint">Histórico</p>
                  {stageHistory.map(h => {
                    const def = stageOf(h.stage)
                    return (
                      <div key={h.id} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ background: def.color }} />
                        <div className="min-w-0">
                          <p className="text-[13px]" style={{ color: def.color }}>{def.label}</p>
                          {h.note && <p className="text-[13px] text-ink-mute truncate">{h.note}</p>}
                          <p className="text-[13px] text-ink-faint">{fmtDate(h.changed_at)}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right column — Timeline */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[13px] font-semibold text-ink-faint">
                Histórico de interações ({interactions.length})
              </p>
              <p className="text-[13px] text-ink-faint">
                Cruzado por {[primary.email && 'e-mail', primary.phone && 'telefone'].filter(Boolean).join(' e ')}
              </p>
            </div>

            {interactions.length === 0 ? (
              <div className="rounded-xl p-8 text-center" style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
                <p className="text-[13px] text-ink-faint">Nenhuma interação encontrada.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {interactions.map(interaction => (
                  <InteractionCard
                    key={interaction.id}
                    interaction={interaction}
                    isPrimary={interaction.id === primary.id}
                    purchase={purchasedProductIds.has(interaction.product_id ?? '')
                      ? purchases.find(p => p.product_id === interaction.product_id)
                      : undefined
                    }
                  />
                ))}
              </div>
            )}

            {/* Purchases without matching interaction */}
            {purchases.filter(p => !interactions.some(i => i.product_id === p.product_id)).map(p => {
              const c = productColor(p.product_name)
              return (
                <div key={p.product_id} className="rounded-xl px-5 py-4 flex items-center gap-4"
                  style={{ background: 'color-mix(in srgb, var(--ok) 4%, transparent)', border: '1px solid color-mix(in srgb, var(--ok) 12%, transparent)' }}>
                  <ShoppingBag className="w-4 h-4 text-[var(--ok)] shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-semibold"
                        style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}>
                        {p.product_name}
                      </span>
                      <span className="text-[13px] font-semibold text-[var(--ok)]">Compra confirmada</span>
                    </div>
                    <p className="text-[13px] text-ink-mute mt-1">
                      {fmtDateShort(p.purchased_at)} · sem formulário de captação associado
                    </p>
                  </div>
                  <p className="text-[13px] text-ink-faint shrink-0">{fmtDateShort(p.purchased_at)}</p>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
