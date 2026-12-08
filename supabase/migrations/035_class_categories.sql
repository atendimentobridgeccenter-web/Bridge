-- 035_class_categories.sql (OS-033)
-- Categorias com cor para marcar as aulas na agenda.
--
-- A cor é uma CHAVE da paleta (tokens --cat-* em src/index.css), não um
-- hexadecimal: assim o contraste é garantido nos temas claro e escuro.

create table if not exists public.class_categories (
  id          uuid        primary key default gen_random_uuid(),
  name        text        not null unique check (length(btrim(name)) between 1 and 40),
  color       text        not null check (color in ('vermelho','laranja','amarelo','verde','azul','roxo','rosa','cinza')),
  created_at  timestamptz not null default now()
);

-- SET NULL: apagar uma categoria não pode apagar aula.
alter table public.classes
  add column if not exists category_id uuid references public.class_categories(id) on delete set null;

create index if not exists classes_category_idx on public.classes (category_id);

alter table public.class_categories enable row level security;

drop policy if exists "admin_class_categories" on public.class_categories;
create policy "admin_class_categories" on public.class_categories
  for all to authenticated
  using      ((auth.jwt()->'app_metadata'->>'role') = 'admin' or auth.role() = 'service_role')
  with check ((auth.jwt()->'app_metadata'->>'role') = 'admin' or auth.role() = 'service_role');

insert into public.class_categories (name, color) values
  ('受験生', 'rosa'), ('要確認', 'amarelo'), ('MB', 'azul'),
  ('Sem alunos', 'cinza'), ('集中講座', 'roxo')
on conflict (name) do nothing;
