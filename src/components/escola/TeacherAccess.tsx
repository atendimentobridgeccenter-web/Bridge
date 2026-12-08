// src/components/escola/TeacherAccess.tsx
//
// Acesso do professor ao portal (OS-031): criar, trocar a senha e remover.

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, KeyRound } from 'lucide-react'
import { useProvisionTeacherAccess, useTeacherAccessInfo, TeacherAccessError } from '@/hooks/useTeachers'
import type { Teacher } from '@/hooks/useTeachers'
import { Field } from '@/components/escola/shared'
import { inputCls, inputStyle, focusBorder, blurBorder } from '@/components/escola/formStyles'
import Botao from '@/components/ui/Botao'
import Etiqueta from '@/components/ui/Etiqueta'
import { ERRO, OK } from '@/lib/theme'

type Feedback = { ok: boolean; text: string } | null

/** Senha inicial sugerida, para o admin não inventar algo fraco na pressa. */
function suggestPassword() {
  const bytes = new Uint8Array(9)
  crypto.getRandomValues(bytes)
  return `Bridge-${btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, '')}`
}

function Message({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null
  const Icon = feedback.ok ? CheckCircle2 : AlertTriangle
  return (
    <p role={feedback.ok ? 'status' : 'alert'} className="text-[13px] leading-relaxed flex items-start gap-1.5 break-words"
      style={{ color: feedback.ok ? OK : ERRO }}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span className="min-w-0">{feedback.text}</span>
    </p>
  )
}

function PasswordInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div className="flex gap-2">
        {/* new-password: o navegador não preenche com o login de quem está usando */}
        <input className={inputCls} style={inputStyle}
          name="teacher-new-secret" autoComplete="new-password" aria-label={label}
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={focusBorder} onBlur={blurBorder}
          placeholder="Ao menos 8 caracteres" />
        <Botao className="shrink-0" onClick={() => onChange(suggestPassword())}>Gerar</Botao>
      </div>
    </Field>
  )
}

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

export function TeacherAccessForm({ teacher }: { teacher: Teacher }) {
  const provision = useProvisionTeacherAccess()
  const [email, setEmail] = useState(teacher.email ?? '')
  const [password, setPassword] = useState('')
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [confirmReuse, setConfirmReuse] = useState(false)

  async function submit(reuseExisting = false) {
    setFeedback(null)
    setConfirmReuse(false)
    try {
      const res = await provision.mutateAsync({
        teacherId: teacher.id, email: email.trim(), password: password || undefined, reuseExisting,
      })
      setFeedback({ ok: !res.warning, text: res.warning ?? res.message ?? 'Acesso criado.' })
    } catch (e) {
      if (e instanceof TeacherAccessError && e.code === 'account_exists') { setConfirmReuse(true); return }
      setFeedback({ ok: false, text: errorText(e, 'Não foi possível criar o acesso.') })
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Field label="E-mail de acesso">
        <input type="email" className={inputCls} style={inputStyle}
          name="teacher-access-address" autoComplete="off" aria-label="E-mail de acesso"
          value={email}
          onChange={e => { setEmail(e.target.value); setConfirmReuse(false) }}
          onFocus={focusBorder} onBlur={blurBorder}
          placeholder="professor@exemplo.com" />
      </Field>

      <PasswordInput label="Senha inicial" value={password} onChange={setPassword} />
      <p className="text-[13px] text-ink-faint leading-relaxed">
        Anote e passe ao professor. Ele pode trocar depois pelo "Esqueci minha senha".
      </p>

      {confirmReuse ? (
        <div role="alert" className="flex flex-col gap-3">
          <p className="text-[13px] text-ink-sub leading-relaxed">
            Já existe uma conta com <strong className="text-ink break-all">{email.trim()}</strong>. Usar essa conta
            como acesso deste professor? {password
              ? 'A senha dela será trocada pela que você digitou.'
              : 'A senha dela continua a mesma.'}
          </p>
          <div className="flex gap-2 flex-wrap">
            <Botao onClick={() => setConfirmReuse(false)}>Cancelar</Botao>
            <Botao variante="primario" carregando={provision.isPending} onClick={() => submit(true)}>
              Usar esta conta
            </Botao>
          </div>
        </div>
      ) : (
        <Botao variante="primario" carregando={provision.isPending} disabled={!email.trim()} onClick={() => submit()}>
          <KeyRound className="w-4 h-4" aria-hidden="true" />
          Criar acesso ao portal
        </Botao>
      )}

      <Message feedback={feedback} />
    </div>
  )
}

export function ActiveAccess({ teacher }: { teacher: Teacher }) {
  const info = useTeacherAccessInfo(teacher.id, teacher.auth_user_id)
  const action = useProvisionTeacherAccess()
  const [mode, setMode] = useState<'idle' | 'password' | 'remove'>('idle')
  const [password, setPassword] = useState('')
  const [feedback, setFeedback] = useState<Feedback>(null)

  async function run(input: Parameters<typeof action.mutateAsync>[0]) {
    setFeedback(null)
    try {
      const res = await action.mutateAsync(input)
      setFeedback({ ok: true, text: res.message ?? 'Feito.' })
      setMode('idle')
    } catch (e) {
      setFeedback({ ok: false, text: errorText(e, 'Não foi possível concluir.') })
    }
  }

  const isAdmin = info.data?.isAdmin === true

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div><Etiqueta variante="ok" icone={KeyRound}>Acesso ativo</Etiqueta></div>
        <p className="text-[13px] text-ink-mute leading-relaxed">
          {info.isLoading ? 'Consultando a conta…'
            : info.error ? errorText(info.error, 'Não consegui consultar a conta.')
            : <>Entra em <span className="text-ink-sub">/professor</span> com <strong className="text-ink break-all">{info.data?.email}</strong>.</>}
        </p>
        {isAdmin && (
          <Message feedback={{ ok: false, text: 'Esta é a conta de um administrador. Remova o acesso e crie um com o e-mail do professor.' }} />
        )}
      </div>

      {mode === 'password' && (
        <div className="flex flex-col gap-3">
          <PasswordInput label="Nova senha" value={password} onChange={setPassword} />
          <div className="flex gap-2 flex-wrap">
            <Botao onClick={() => setMode('idle')}>Cancelar</Botao>
            <Botao variante="primario" carregando={action.isPending} disabled={password.length < 8}
              onClick={() => run({ action: 'set_password', teacherId: teacher.id, password })}>
              Salvar senha
            </Botao>
          </div>
        </div>
      )}

      {mode === 'remove' && (
        <div role="alert" className="flex flex-col gap-3">
          <p className="text-[13px] text-ink-sub">O professor deixa de ver o portal. A conta não é apagada.</p>
          <div className="flex gap-2 flex-wrap">
            <Botao onClick={() => setMode('idle')}>Cancelar</Botao>
            <Botao variante="perigo" carregando={action.isPending}
              onClick={() => run({ action: 'remove', teacherId: teacher.id })}>
              Remover acesso
            </Botao>
          </div>
        </div>
      )}

      {mode === 'idle' && (
        <div className="flex gap-2 flex-wrap">
          {!isAdmin && (
            <Botao onClick={() => { setFeedback(null); setPassword(''); setMode('password') }}>Definir nova senha</Botao>
          )}
          <Botao variante="fantasma" onClick={() => { setFeedback(null); setMode('remove') }}>Remover acesso</Botao>
        </div>
      )}

      <Message feedback={feedback} />
    </div>
  )
}
