import { alfa } from '@/lib/alfa'
import { useState } from 'react'
import { useCreateTeacher, useUpdateTeacher } from '@/hooks/useTeachers'
import type { Teacher, TeacherPatch } from '@/hooks/useTeachers'
import { BORDER } from '@/lib/theme'
import { Field, DrawerSection, Drawer, PrimaryBtn, GhostBtn } from '@/components/escola/shared'
import { inputCls, inputStyle, focusBorder, blurBorder } from '@/components/escola/formStyles'
import { TeacherAccessForm, ActiveAccess } from '@/components/escola/TeacherAccess'

// ── Teacher drawer ────────────────────────────────────────────

export default function TeacherDrawer({ row, onClose }: { row: Teacher | null; onClose: () => void }) {
  const isEdit = !!row
  const create = useCreateTeacher()
  const update = useUpdateTeacher()

  const [form, setForm] = useState<TeacherPatch & { name: string }>(
    row
      ? {
          name:         row.name,
          email:        row.email  ?? '',
          phone:        row.phone  ?? '',
          notes:        row.notes  ?? '',
          status:       row.status,
        }
      : { name: '', email: '', phone: '', notes: '', status: 'ativo' },
  )
  const [error, setError] = useState<string | null>(null)

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm(f => ({ ...f, [k]: v }))
  }

  async function save() {
    setError(null)
    if (!form.name.trim()) { setError('Informe o nome do professor.'); return }
    const blankToNull = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null)
    // auth_user_id não vem do formulário: quem grava é a Edge Function que
    // provisiona o acesso, para o vínculo nunca apontar para um id inventado.
    const patch: TeacherPatch & { name: string } = {
      ...form,
      name:  form.name.trim(),
      email: blankToNull(form.email),
      phone: blankToNull(form.phone),
      notes: blankToNull(form.notes),
    }
    try {
      if (isEdit) await update.mutateAsync({ id: row.id, patch })
      else        await create.mutateAsync(patch)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.')
    }
  }

  const saving = create.isPending || update.isPending

  return (
    <Drawer
      title={isEdit ? 'Editar professor' : 'Novo professor'}
      subtitle={isEdit ? row.name : undefined}
      onClose={onClose}
      footer={
        <>
          {error && <p className="text-[13px] mr-auto" style={{ color: 'var(--erro)' }}>{error}</p>}
          <GhostBtn onClick={onClose}>Cancelar</GhostBtn>
          <PrimaryBtn onClick={save} loading={saving}>
            {isEdit ? 'Salvar' : 'Criar professor'}
          </PrimaryBtn>
        </>
      }
    >
      <DrawerSection title="Dados">
        <Field label="Nome">
          <input className={inputCls} style={inputStyle}
            value={form.name}
            onChange={e => set('name', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="Nome completo" />
        </Field>
        <Field label="E-mail">
          <input type="email" className={inputCls} style={inputStyle}
            value={form.email ?? ''}
            onChange={e => set('email', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="email@exemplo.com" />
        </Field>
        <Field label="Telefone">
          <input className={inputCls} style={inputStyle}
            value={form.phone ?? ''}
            onChange={e => set('phone', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="+81 090-0000-0000" />
        </Field>
      </DrawerSection>

      <DrawerSection title="Acesso ao portal">
        {row?.auth_user_id ? (
          <ActiveAccess teacher={row} />
        ) : !isEdit ? (
          <p className="text-[13px] text-ink-mute leading-relaxed">
            Salve o professor primeiro. Depois reabra esta ficha para conceder o
            acesso ao portal.
          </p>
        ) : (
          <TeacherAccessForm teacher={row} />
        )}
      </DrawerSection>

      <DrawerSection title="Situação">
        <div className="flex gap-2">
          {([['ativo', 'Ativo', 'var(--ok)'], ['inativo', 'Inativo', 'var(--texto-sub)']] as const).map(
            ([value, label, color]) => {
              const active = form.status === value
              return (
                <button key={value} onClick={() => set('status', value)}
                  className="flex-1 px-3 py-2 rounded-xl text-[13px] font-medium transition-all"
                  style={{
                    background: active ? alfa(color, 8) : 'transparent',
                    border: `1px solid ${active ? alfa(color, 20) : BORDER}`,
                    color: active ? color : 'var(--texto-sub)',
                  }}>
                  {label}
                </button>
              )
            },
          )}
        </div>
        <Field label="Notas">
          <textarea className={inputCls + ' resize-none'} style={{ ...inputStyle, minHeight: 72 }}
            value={form.notes ?? ''}
            onChange={e => set('notes', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="Observações…" />
        </Field>
      </DrawerSection>
    </Drawer>
  )
}
