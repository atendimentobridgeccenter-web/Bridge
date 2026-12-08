import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { CategoryColor } from '@/lib/categoryColors'

export interface ClassCategory { id: string; name: string; color: CategoryColor }

export function useClassCategories() {
  return useQuery<ClassCategory[]>({
    queryKey: ['class-categories'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('class_categories').select('id, name, color').order('created_at').order('name')
      if (error) throw error
      return (data ?? []) as ClassCategory[]
    },
  })
}

function friendly(error: { code?: string; message: string }) {
  return new Error(error.code === '23505' ? 'Já existe uma categoria com esse nome.' : error.message)
}

/** Cria (sem id) ou altera uma categoria. */
export function useSaveCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, name, color }: { id?: string; name: string; color: CategoryColor }) => {
      const row = { name: name.trim(), color }
      const { error } = id
        ? await supabase.from('class_categories').update(row).eq('id', id)
        : await supabase.from('class_categories').insert(row)
      if (error) throw friendly(error)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['class-categories'] }) },
  })
}

export function useDeleteCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('class_categories').delete().eq('id', id)
      if (error) throw friendly(error)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['class-categories'] })
      qc.invalidateQueries({ queryKey: ['classes'] })
    },
  })
}
