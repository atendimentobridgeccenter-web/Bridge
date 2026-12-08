// Gaveta "Categorias e cores" (OS-033).

import { useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { useClassCategories, useSaveCategory, useDeleteCategory, type ClassCategory } from '@/hooks/useClassCategories'
import { CATEGORY_COLORS, type CategoryColor } from '@/lib/categoryColors'
import { Drawer, DrawerSection, GhostBtn } from '@/components/escola/shared'
import { inputCls, inputStyle, focusBorder, blurBorder } from '@/components/escola/formStyles'
import Botao from '@/components/ui/Botao'
import { ERRO } from '@/lib/theme'

function CategoryForm({ row }: { row?: ClassCategory }) {
  const save = useSaveCategory()
  const remove = useDeleteCategory()
  const [name, setName] = useState(row?.name ?? '')
  const [color, setColor] = useState<CategoryColor>(row?.color ?? 'azul')
  const [confirming, setConfirming] = useState(false)
  const dirty = !row || name.trim() !== row.name || color !== row.color
  const error = save.error ?? remove.error

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !dirty) return
    try {
      await save.mutateAsync({ id: row?.id, name, color })
      if (!row) setName('')
    } catch { /* a mensagem aparece abaixo */ }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <input className={inputCls + ' min-h-[42px]'} style={inputStyle} maxLength={40}
        aria-label={row ? `Nome da categoria ${row.name}` : 'Nome da nova categoria'}
        placeholder="Nome da categoria" value={name}
        onChange={e => setName(e.target.value)} onFocus={focusBorder} onBlur={blurBorder} />
      <div role="radiogroup" aria-label="Cor" className="flex flex-wrap gap-1">
        {CATEGORY_COLORS.map(c => (
          <button key={c.key} type="button" role="radio" aria-checked={color === c.key}
            aria-label={c.label} title={c.label} onClick={() => setColor(c.key)}
            className="w-[42px] h-[42px] rounded-lg flex items-center justify-center"
            style={{ background: `var(--cat-${c.key})` }}>
            {color === c.key && <Check className="w-5 h-5 text-white" aria-hidden="true" />}
          </button>
        ))}
      </div>
      {confirming && row ? (
        <div role="alert" className="flex flex-col gap-2">
          <p className="text-[13px] text-ink-sub">Excluir "{row.name}"? As aulas continuam, só ficam sem categoria.</p>
          <div className="flex gap-2">
            <Botao onClick={() => setConfirming(false)}>Cancelar</Botao>
            <Botao variante="perigo" carregando={remove.isPending} onClick={() => remove.mutate(row.id)}>Excluir</Botao>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Botao type="submit" variante={row ? 'secundario' : 'primario'} carregando={save.isPending} disabled={!name.trim() || !dirty}>
            {row ? 'Salvar' : 'Adicionar categoria'}
          </Botao>
          {row && (
            <Botao icone variante="fantasma" aria-label={`Excluir ${row.name}`} onClick={() => setConfirming(true)}>
              <Trash2 className="w-4 h-4" />
            </Botao>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-[13px]" style={{ color: ERRO }}>{error.message}</p>}
    </form>
  )
}

export default function CategoryDrawer({ onClose }: { onClose: () => void }) {
  const { data = [] } = useClassCategories()
  return (
    <Drawer title="Categorias e cores" subtitle="Marque a categoria na ficha de cada aula"
      onClose={onClose} footer={<GhostBtn onClick={onClose}>Fechar</GhostBtn>}>
      <DrawerSection title="Nova categoria"><CategoryForm /></DrawerSection>
      {data.map(c => <DrawerSection key={c.id} title={c.name}><CategoryForm row={c} /></DrawerSection>)}
    </Drawer>
  )
}
