// Editor do bloco "Avaliação de nivelamento" (nó assessment, OS-011).
// Fica em arquivo próprio, exportando só o componente, pela mesma regra de
// fast refresh registrada em formConstants.ts:1-5 — um arquivo que mistura
// export de componente com export de valor quebra o Fast Refresh.
import { useState } from 'react'
import { Plus, Trash2, ChevronUp, ChevronDown, AlertTriangle } from 'lucide-react'
import type {
  FormNode, AssessmentConfig, AssessmentQuestion, AssessmentBand, JlptLevel,
} from './FormBuilder'
import { uid, isNodeAfterPayment } from './formConstants'
import { bandUpperLimits, setBandUpper, buildLevelText, levelTextShowsLevel, DEFAULT_LEVEL_TEXT } from '@/lib/assessment'
import { LARANJA_ACAO, BORDA_CONTROLE } from '@/lib/theme'

const JLPT_LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1']

const labelCls = 'text-[13px] font-semibold text-ink-mute'
const inputCls = 'w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none transition-colors'
const inputSty = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }
const focusColor = 'color-mix(in srgb, var(--laranja-acao) 45%, transparent)'
const blurColor  = 'rgba(var(--tint), 0.08)'

/**
 * Interruptor de linha inteira (OS-025). Local e não exportado: o arquivo
 * continua exportando só o componente, pela regra de fast refresh do cabeçalho.
 *
 * Existe porque o interruptor de "Mostrar o nível ao aluno" tem hexadecimal
 * fixo; este usa só tokens do design system. A linha toda é o alvo do clique
 * (mínimo 42px), e `role="switch"` + `aria-checked` dizem o estado a quem usa
 * leitor de tela — a cor sozinha não conta.
 */
function Interruptor({ ligado, onChange, rotulo, ajuda }: {
  ligado:   boolean
  onChange: (ligado: boolean) => void
  rotulo:   string
  ajuda:    string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      onClick={() => onChange(!ligado)}
      className="flex items-center justify-between gap-3 w-full min-h-[42px] text-left rounded-lg"
    >
      <span className="flex flex-col">
        <span className="text-[13px] font-semibold text-ink">{rotulo}</span>
        <span className="text-[13px] text-ink-mute">{ajuda}</span>
      </span>
      <span
        aria-hidden="true"
        className="relative rounded-full transition-all duration-200 shrink-0"
        style={{ width: 36, height: 20, background: ligado ? LARANJA_ACAO : BORDA_CONTROLE }}
      >
        <span
          className="absolute top-0.5 left-0.5 rounded-full bg-superficie transition-transform duration-200"
          style={{ width: 16, height: 16, transform: ligado ? 'translateX(16px)' : 'none' }}
        />
      </span>
    </button>
  )
}

export default function AssessmentEditor({
  node, nodes, onUpdate,
}: {
  node:     FormNode
  nodes:    FormNode[]
  onUpdate: (n: FormNode) => void
}) {
  const cfg: AssessmentConfig = node.assessment ?? { questions: [], bands: [], showResult: true }

  function setCfg(patch: Partial<AssessmentConfig>) {
    onUpdate({ ...node, assessment: { ...cfg, ...patch } })
  }

  // ── Questões ──────────────────────────────────────────────────
  function addQuestion() {
    const q: AssessmentQuestion = {
      id: uid(), title: '',
      options: [
        { id: uid(), label: '', points: 0 },
        { id: uid(), label: '', points: 1 },
      ],
    }
    setCfg({ questions: [...cfg.questions, q] })
  }
  function updateQuestion(id: string, patch: Partial<AssessmentQuestion>) {
    setCfg({ questions: cfg.questions.map(q => q.id === id ? { ...q, ...patch } : q) })
  }
  function removeQuestion(id: string) {
    setCfg({ questions: cfg.questions.filter(q => q.id !== id) })
  }
  function moveQuestion(id: string, dir: -1 | 1) {
    const idx = cfg.questions.findIndex(q => q.id === id)
    const to  = idx + dir
    if (idx === -1 || to < 0 || to >= cfg.questions.length) return
    const next = [...cfg.questions]
    const [item] = next.splice(idx, 1)
    next.splice(to, 0, item)
    setCfg({ questions: next })
  }
  function addOption(qId: string) {
    const q = cfg.questions.find(x => x.id === qId)
    if (!q) return
    updateQuestion(qId, { options: [...q.options, { id: uid(), label: '', points: 0 }] })
  }
  function updateOption(qId: string, optId: string, patch: Partial<{ label: string; points: number }>) {
    const q = cfg.questions.find(x => x.id === qId)
    if (!q) return
    updateQuestion(qId, { options: q.options.map(o => o.id === optId ? { ...o, ...patch } : o) })
  }
  function removeOption(qId: string, optId: string) {
    const q = cfg.questions.find(x => x.id === qId)
    if (!q) return
    updateQuestion(qId, { options: q.options.filter(o => o.id !== optId) })
  }

  // ── Faixas de pontuação ───────────────────────────────────────
  function addBand() {
    const last = cfg.bands[cfg.bands.length - 1]
    const minScore = last ? last.minScore + 1 : 0
    setCfg({ bands: [...cfg.bands, { minScore, level: 'N5' }] })
  }
  function updateBand(idx: number, patch: Partial<AssessmentBand>) {
    setCfg({ bands: cfg.bands.map((b, i) => i === idx ? { ...b, ...patch } : b) })
  }
  function removeBand(idx: number) {
    setCfg({ bands: cfg.bands.filter((_, i) => i !== idx) })
  }

  // ── Validação (visível, não bloqueia o salvamento) ────────────
  const noQuestions     = cfg.questions.length === 0
  const bandsOutOfOrder = cfg.bands.some((b, i) => i > 0 && b.minScore <= cfg.bands[i - 1].minScore)
  const firstBandNotZero = cfg.bands.length > 0 && cfg.bands[0].minScore !== 0

  const maxScore = cfg.questions.reduce((sum, q) => {
    const max = q.options.reduce((m, o) => Math.max(m, o.points), 0)
    return sum + max
  }, 0)

  const afterPayment = isNodeAfterPayment(node, nodes)

  // OS-024: modo de edição das faixas — escolha só de tela (não salva no nó).
  // Nunca derivar/normalizar `cfg.bands` aqui: a leitura abaixo é só exibição.
  const [bandMode, setBandMode] = useState<'faixa' | 'apartir'>('faixa')
  const upperLimits = bandUpperLimits(cfg.bands, maxScore)
  const unreachableBands = cfg.bands.filter(b => !noQuestions && b.minScore > maxScore)
  const hasFractionalPoints = cfg.questions.some(q => q.options.some(o => !Number.isInteger(o.points)))

  return (
    <div className="flex flex-col gap-6 p-6 overflow-y-auto h-full">

      {/* Aviso: bloco depois de um nó de pagamento */}
      {afterPayment && (
        <div className="flex items-start gap-2 px-3.5 py-3 rounded-xl"
          style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning)' }}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--warning)' }} />
          <p className="text-[13px] leading-relaxed" style={{ color: 'var(--warning)' }}>
            Este bloco está depois de uma tela de pagamento. A ficha do aluno é criada com as respostas
            enviadas <strong>antes</strong> do pagamento — o nível respondido aqui não vai chegar até ela.
          </p>
        </div>
      )}

      {/* Título */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>Título do Bloco</label>
        <input
          value={node.title}
          onChange={e => onUpdate({ ...node, title: e.target.value })}
          placeholder="Ex: Vamos descobrir seu nível"
          className={inputCls}
          style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusColor }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurColor }}
        />
      </div>

      {/* Destino na ficha do aluno */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>Preenche na ficha do aluno</label>
        <select
          value={node.mapsTo ?? ''}
          onChange={e => onUpdate({ ...node, mapsTo: e.target.value || undefined })}
          className={inputCls + ' appearance-none cursor-pointer'}
          style={inputSty}
        >
          <option value="">Não transferir</option>
          <option value="jlpt_level">Nível JLPT (N5–N1)</option>
        </select>
      </div>

      {/* Mostrar nível ao aluno */}
      <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl"
        style={{ background: 'rgba(var(--tint), 0.03)', border: '1px solid rgba(var(--tint), 0.07)' }}>
        <div>
          <p className="text-[13px] font-semibold text-ink">Mostrar o nível ao aluno</p>
          <p className="text-[13px] text-ink-mute mt-0.5">
            {cfg.showResult ? 'O aluno vê o nível calculado ao final' : 'O resultado fica só para a equipe'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={!!cfg.showResult}
          aria-label="Mostrar o nível ao aluno"
          onClick={() => setCfg({ showResult: !cfg.showResult })}
          className="relative rounded-full transition-all duration-200 shrink-0"
          style={{ width: 36, height: 20, background: cfg.showResult ? 'var(--laranja-acao)' : 'rgba(var(--tint), 0.1)' }}>
          <span className="absolute top-0.5 left-0.5 rounded-full bg-superficie transition-transform duration-200"
            style={{ width: 16, height: 16, transform: cfg.showResult ? 'translateX(16px)' : 'none' }} />
        </button>
      </div>

      {cfg.showResult && (
        <div className="flex flex-col gap-2">
          <label className={labelCls}>Título do resultado</label>
          <input
            value={cfg.resultTitle ?? ''}
            onChange={e => setCfg({ resultTitle: e.target.value || undefined })}
            aria-label="Título do resultado"
            placeholder="Ex: Parabéns, você concluiu!"
            className={inputCls}
            style={inputSty}
            onFocus={e => { e.currentTarget.style.borderColor = focusColor }}
            onBlur={e  => { e.currentTarget.style.borderColor = blurColor }}
          />

          <label className={labelCls + ' mt-2'} htmlFor="assessment-level-text">Frase do nível</label>
          <textarea
            id="assessment-level-text"
            rows={3}
            value={cfg.levelText ?? ''}
            onChange={e => setCfg({ levelText: e.target.value || undefined })}
            placeholder={DEFAULT_LEVEL_TEXT}
            className={inputCls + ' resize-y'}
            style={inputSty}
            onFocus={e => { e.currentTarget.style.borderColor = focusColor }}
            onBlur={e  => { e.currentTarget.style.borderColor = blurColor }}
          />
          <p className="text-[13px] text-ink-mute">Escreva {'{nivel}'} onde o nível deve aparecer.</p>
          <p className="text-[13px] text-ink-sub whitespace-pre-wrap break-words">
            Prévia: {buildLevelText(cfg.levelText, cfg.bands[0]?.level ?? 'N5')}
          </p>
          {!levelTextShowsLevel(cfg.levelText) && (
            <p role="alert" className="text-[13px] flex items-start gap-1.5" style={{ color: 'var(--warning)' }}>
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              O aluno não vai ver o nível nesta frase.
            </p>
          )}
        </div>
      )}

      {/* Questões */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className={labelCls}>Questões</label>
          <span className="text-[13px] text-ink-faint">{cfg.questions.length} {cfg.questions.length === 1 ? 'questão' : 'questões'}</span>
        </div>

        {noQuestions && (
          <p className="text-[13px]" style={{ color: 'var(--warning)' }}>Adicione ao menos uma questão.</p>
        )}

        {cfg.questions.map((q, qi) => (
          <div key={q.id} className="flex flex-col gap-2.5 p-3 rounded-lg"
            style={{ background: 'rgba(var(--tint), 0.02)', border: '1px solid rgba(var(--tint), 0.06)' }}>
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-mono text-ink-faint shrink-0">{String(qi + 1).padStart(2, '0')}</span>
              <input
                value={q.title}
                onChange={e => updateQuestion(q.id, { title: e.target.value })}
                placeholder="Enunciado da questão"
                className="flex-1 px-2.5 py-1.5 rounded-md text-[13px] text-ink placeholder:text-ink-faint outline-none"
                style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.07)' }}
              />
              <button aria-label="Subir questão" onClick={() => moveQuestion(q.id, -1)} disabled={qi === 0}
                className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded text-ink-faint hover:text-ink transition-colors disabled:opacity-20 disabled:cursor-not-allowed shrink-0">
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button aria-label="Descer questão" onClick={() => moveQuestion(q.id, 1)} disabled={qi === cfg.questions.length - 1}
                className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded text-ink-faint hover:text-ink transition-colors disabled:opacity-20 disabled:cursor-not-allowed shrink-0">
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button aria-label="Excluir questão" onClick={() => removeQuestion(q.id)}
                className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded text-ink-faint hover:text-[var(--erro)] transition-colors shrink-0">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Instrução da questão (OS-025): vem antes do enunciado para o aluno */}
            <div className="flex flex-col gap-2 pl-7">
              <Interruptor
                ligado={!!q.showInstruction}
                onChange={ligado => updateQuestion(q.id, { showInstruction: ligado })}
                rotulo="Instrução"
                ajuda={q.showInstruction
                  ? 'O aluno lê antes da pergunta'
                  : 'Desligada: o aluno não vê, e o texto fica guardado'}
              />
              {q.showInstruction && (
                <textarea
                  value={q.instruction ?? ''}
                  onChange={e => updateQuestion(q.id, { instruction: e.target.value })}
                  aria-label={`Instrução da questão ${qi + 1}`}
                  placeholder="Ex.: Escolha a frase que completa o diálogo"
                  rows={3}
                  className={inputCls + ' resize-y'}
                  style={inputSty}
                  onFocus={e => { e.currentTarget.style.borderColor = focusColor }}
                  onBlur={e  => { e.currentTarget.style.borderColor = blurColor }}
                />
              )}
            </div>

            {q.options.length === 0 && (
              <p className="text-[13px] pl-7" style={{ color: 'var(--warning)' }}>Adicione ao menos uma alternativa.</p>
            )}

            <div className="flex flex-col gap-1.5 pl-7">
              {q.options.map(o => (
                <div key={o.id} className="flex items-center gap-2">
                  <input
                    value={o.label}
                    onChange={e => updateOption(q.id, o.id, { label: e.target.value })}
                    placeholder="Alternativa"
                    className="flex-1 px-2.5 py-1.5 rounded-md text-[13px] text-ink placeholder:text-ink-faint outline-none"
                    style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.07)' }}
                  />
                  <input
                    type="number"
                    min={0}
                    value={o.points}
                    onChange={e => updateOption(q.id, o.id, { points: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-16 px-2 py-1.5 rounded-md text-[13px] text-ink outline-none text-center"
                    style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.07)' }}
                  />
                  <span className="text-[13px] text-ink-faint shrink-0">pts</span>
                  <button aria-label="Excluir opção" onClick={() => removeOption(q.id, o.id)}
                    className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded text-ink-faint hover:text-[var(--erro)] transition-colors shrink-0">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <button onClick={() => addOption(q.id)}
                className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--laranja-texto)] transition-colors self-start">
                <Plus className="w-3 h-3" /> Alternativa
              </button>
            </div>
          </div>
        ))}

        <button onClick={addQuestion}
          className="flex items-center justify-center gap-2 py-2 rounded-lg text-[13px] font-semibold text-[var(--laranja-texto)] transition-all"
          style={{ background: 'color-mix(in srgb, var(--laranja-acao) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 18%, transparent)' }}>
          <Plus className="w-3.5 h-3.5" /> Questão
        </button>
      </div>

      {/* Faixas de pontuação */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className={labelCls}>Faixas de Pontuação</label>
          <span className="text-[13px] text-ink-faint">máx. {maxScore} pts</span>
        </div>

        {/* Alternância de modo — só de tela, não é salva no nó (OS-024) */}
        <div className="flex gap-1.5">
          <button
            type="button"
            aria-pressed={bandMode === 'faixa'}
            onClick={() => setBandMode('faixa')}
            className="flex-1 py-1.5 rounded-lg text-[13px] font-semibold transition-all"
            style={{
              background: bandMode === 'faixa' ? 'var(--laranja-suave)' : 'rgba(var(--tint), 0.03)',
              border: `1px solid ${bandMode === 'faixa' ? 'var(--laranja-acao)' : 'rgba(var(--tint), 0.07)'}`,
              color: bandMode === 'faixa' ? 'var(--laranja-texto)' : undefined,
            }}>
            Por faixa
          </button>
          <button
            type="button"
            aria-pressed={bandMode === 'apartir'}
            onClick={() => setBandMode('apartir')}
            className="flex-1 py-1.5 rounded-lg text-[13px] font-semibold transition-all"
            style={{
              background: bandMode === 'apartir' ? 'var(--laranja-suave)' : 'rgba(var(--tint), 0.03)',
              border: `1px solid ${bandMode === 'apartir' ? 'var(--laranja-acao)' : 'rgba(var(--tint), 0.07)'}`,
              color: bandMode === 'apartir' ? 'var(--laranja-texto)' : undefined,
            }}>
            A partir de
          </button>
        </div>

        {bandsOutOfOrder && (
          <p className="text-[13px]" style={{ color: 'var(--warning)' }}>
            {bandMode === 'faixa'
              ? 'Cada faixa precisa terminar depois de onde começa.'
              : 'As faixas precisam estar em ordem crescente de pontuação mínima.'}
          </p>
        )}
        {firstBandNotZero && (
          <p className="text-[13px]" style={{ color: 'var(--warning)' }}>
            A primeira faixa precisa começar em 0 ponto.
          </p>
        )}
        {unreachableBands.length > 0 && (
          <p className="text-[13px]" style={{ color: 'var(--warning)' }}>
            {unreachableBands.length === 1
              ? 'Uma faixa começa acima da pontuação máxima e nunca é atingida.'
              : `${unreachableBands.length} faixas começam acima da pontuação máxima e nunca são atingidas.`}
          </p>
        )}
        {bandMode === 'faixa' && hasFractionalPoints && (
          <p className="text-[13px]" style={{ color: 'var(--warning)' }}>
            Há alternativas com pontos fracionados — os rótulos de intervalo só são exatos com pontos inteiros.
            Use o modo "A partir de" para conferir os valores exatos.
          </p>
        )}

        {bandMode === 'apartir' && (
        <div className="flex flex-col gap-1.5">
          {cfg.bands.map((b, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="text-[13px] text-ink-faint shrink-0">a partir de</span>
              <input
                type="number"
                min={0}
                value={b.minScore}
                onChange={e => updateBand(i, { minScore: Math.max(0, Number(e.target.value) || 0) })}
                className="w-16 px-2 py-1.5 rounded-md text-[13px] text-ink outline-none text-center"
                style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.07)' }}
              />
              <span className="text-[13px] text-ink-faint shrink-0">pts →</span>
              <select
                value={b.level}
                onChange={e => updateBand(i, { level: e.target.value as JlptLevel })}
                className="flex-1 px-2.5 py-1.5 rounded-md text-[13px] text-ink outline-none appearance-none cursor-pointer"
                style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.07)' }}
              >
                {JLPT_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
              <button aria-label="Excluir faixa" onClick={() => removeBand(i)}
                className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded text-ink-faint hover:text-[var(--erro)] transition-colors shrink-0">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        )}

        {bandMode === 'faixa' && (
        <div className="flex flex-col gap-1.5">
          {cfg.bands.map((b, i) => {
            const n = cfg.bands.length
            const isSingle = n === 1
            const isFirst  = i === 0
            const isLast   = i === n - 1

            let label: string
            let showInput = false
            let suffix: string

            if (isSingle) {
              label  = 'De 0 a'
              suffix = `${maxScore} pts →`
            } else if (isFirst) {
              label     = 'Até'
              showInput = true
              suffix    = 'pts →'
            } else if (isLast) {
              if (noQuestions || b.minScore > maxScore) {
                label  = `De ${b.minScore}`
                suffix = 'pts em diante →'
              } else {
                label  = `De ${b.minScore} a`
                suffix = `${maxScore} pts →`
              }
            } else {
              label     = `De ${b.minScore} a`
              showInput = true
              suffix    = 'pts →'
            }

            return (
              <div key={i} className="flex items-center gap-2">
                <span className="text-[13px] text-ink-faint shrink-0">{label}</span>
                {showInput && (
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={upperLimits[i]}
                    onChange={e => {
                      const upper = Math.max(0, Math.floor(Number(e.target.value) || 0))
                      setCfg({ bands: setBandUpper(cfg.bands, i, upper) })
                    }}
                    className="w-16 px-2 py-1.5 rounded-md text-[13px] text-ink outline-none text-center"
                    style={inputSty}
                  />
                )}
                <span className="text-[13px] text-ink-faint shrink-0">{suffix}</span>
                <select
                  value={b.level}
                  onChange={e => updateBand(i, { level: e.target.value as JlptLevel })}
                  className="flex-1 px-2.5 py-1.5 rounded-md text-[13px] text-ink outline-none appearance-none cursor-pointer"
                  style={inputSty}
                >
                  {JLPT_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
                <button aria-label="Excluir faixa" onClick={() => removeBand(i)}
                  className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded text-ink-faint hover:text-[var(--erro)] transition-colors shrink-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )
          })}
        </div>
        )}

        <button onClick={addBand}
          className="flex items-center justify-center gap-2 py-2 rounded-lg text-[13px] font-semibold text-[var(--laranja-texto)] transition-all"
          style={{ background: 'color-mix(in srgb, var(--laranja-acao) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 18%, transparent)' }}>
          <Plus className="w-3.5 h-3.5" /> Faixa
        </button>
      </div>
    </div>
  )
}
