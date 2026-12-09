# Quadro da operação

> Mantido pelo Cérebro (abre e conclui) e pelo Subgerente (status de auditoria e revisão).
> Origem do backlog atual: `docs/auditorias/2026-11-09-auditoria-estrutura.md`.

## Em andamento

| OS | Título | Prioridade | Status | Operador |
|---|---|---|---|---|
| [OS-003](os/OS-003.md) | Um webhook só, e ele confirma o lead | 🟠 Alta | NO AR — falta conferência do Stripe | OP-02 |
| [OS-008](os/OS-008.md) | Trancar a tabela legada `bridge_leads` | 🟠 Alta | NO AR — falta conferência do Stripe | OP-02 |
| [OS-014](os/OS-014.md) | Checkout reaproveita o lead do formulário (sem duplicar) | 🟡 Média | NO AR — falta conferência do Stripe | OP-02 |
| [OS-011](os/OS-011.md) | Bloco "Avaliação de nivelamento" no construtor | 🟡 Média | NO AR — falta conferência do Everton | OP-01 |
| [OS-012](os/OS-012.md) | Avaliação de nivelamento no formulário do aluno | 🟡 Média | NO AR — falta conferência do Everton | OP-01 |
| [OS-013](os/OS-013.md) | Resultado da avaliação no perfil do lead | 🔵 Baixa | NO AR — falta conferência do Everton | OP-01 |
| [OS-023](os/OS-023.md) | Atalho de teclado do formulário marca resposta sem querer | 🟠 Alta | NO AR — falta conferência do Everton | OP-01 |
| [OS-005](os/OS-005.md) | Checkout do formulário usa o lead do servidor | 🟠 Alta | NO AR — falta conferência do Everton | OP-01 |
| [OS-007](os/OS-007.md) | Cupom do depósito bancário pela RPC | 🟠 Alta | NO AR — falta conferência do Everton | OP-01 |
| [OS-009](os/OS-009.md) | Remover `FormRunner` e telas mortas de `bridge_leads` | 🟠 Alta | NO AR — falta conferência do Everton | OP-01 |
| [OS-016](os/OS-016.md) | Biblioteca de componentes do design system | 🟠 Alta | NO AR — falta conferência do Everton | OP-01 |
| [OS-018](os/OS-018.md) | Telas: Hoje, Alunos e ficha do aluno | 🟡 Média | PARCIAL — cores, texto e cabeçalhos; faltam componentes (sem gates) | — |
| [OS-019](os/OS-019.md) | Telas: Matrículas e Turmas | 🟡 Média | PARCIAL — cores, texto e cabeçalhos; faltam componentes (sem gates) | — |
| [OS-020](os/OS-020.md) | Telas: área Comercial | 🟡 Média | PARCIAL — cores, texto e cabeçalhos; faltam componentes (sem gates) | — |
| [OS-021](os/OS-021.md) | Telas: Financeiro, Cursos, Acessos, Cupons, Configurações | 🟡 Média | PARCIAL — cores, texto e cabeçalhos; faltam componentes (sem gates) | — |
| [OS-022](os/OS-022.md) | Telas: portal do professor e construtor de formulário | 🟡 Média | PARCIAL — cores, texto e cabeçalhos; faltam componentes (sem gates) | — |
| [OS-024](os/OS-024.md) | Faixas da avaliação por intervalo ("Até 5 · De 6 a 13 · De 14 a 21") | 🟡 Média | NO AR — falta conferência do Everton (`efbbf88` já está no `origin/main`) | OP-01 |
| [OS-025](os/OS-025.md) | Instrução opcional em cada questão da avaliação | 🟡 Média | EM REVISÃO — feita pelo Cérebro, sem Gates; no `origin/main` (`02fd756`) | — |
| [OS-026](os/OS-026.md) | Leads CRM só com quem não fechou; Central de Clientes só com quem fechou ou comprou | 🟠 Alta | EM REVISÃO — feita pelo Cérebro, sem Gates; no `origin/main` (`02fd756`) | — |
| [OS-027](os/OS-027.md) | Pipeline: quadro na altura da tela, rolagem por coluna e "Carregar mais" | 🟡 Média | EM REVISÃO — feita pelo Cérebro, sem Gates; no `origin/main` (`02fd756`) | — |
| [OS-028](os/OS-028.md) | Pipeline: cartões com data de cadastro, troca rápida de estágio e arrastar entre colunas | 🟠 Alta | EM REVISÃO — feita pelo Cérebro, sem Gates; no `origin/main` (`02fd756`) | — |
| [OS-029](os/OS-029.md) | Pipeline: filtro avançado | 🟡 Média | EM REVISÃO — feita pelo Cérebro, sem Gates; no `origin/main` (`02fd756`) | — |
| [OS-030](os/OS-030.md) | Avaliação: personalizar a frase do nível na tela de resultado | 🟡 Média | EM REVISÃO (sem gates) | — |
| [OS-031](os/OS-031.md) | Acesso do professor: não vincular conta de admin, não ignorar a senha, mostrar o erro | 🔴 Crítica | EM REVISÃO (sem gates) | — |
| [OS-032](os/OS-032.md) | "Turmas" vira "Aulas"; Professores com página própria no menu | 🟠 Alta | EM REVISÃO (sem gates) | — |
| [OS-033](os/OS-033.md) | Aulas: visão de semana e mês, categorias com cores | 🟠 Alta | EM REVISÃO (sem gates) | — |

## Backlog (ainda sem OS)

| Item da auditoria | Prioridade | Lado provável |
|---|---|---|
| Vitest + testes do fluxo de dinheiro (Médio 8) — sem o `pricingEngine` (sai na OS-009): cobrir checkout, webhook e RPCs | 🟡 | back + front |
| Avisos de hooks e código morto (Baixo 9) | 🔵 | front |
| Code-splitting do chunk inicial (Baixo 10) | 🔵 | front |
| Token de fonte monoespaçada no design system (IBM Plex Mono hoje fica fora dele) | 🔵 | design |
| Remover `.gradient-text` (efeito proibido pelo design system) | 🔵 | front |
| `useLeads` traz no máximo 500 leads, sem aviso (`useLeads.ts:68`): ao passar disso, os mais antigos somem do Pipeline, do Leads CRM e da Central. Hoje são 164. Achado da OS-027 | 🟡 | front |

> **Migração visual** (design system em `docs/design-system/`, aprovado em 10/11): OS-015 → OS-016 → OS-017, todas do OP-01 e em sequência. Depois, OS-018 a OS-021 em qualquer ordem; OS-022 por último. A OS-012 e a OS-013, se começarem depois da OS-016, já usam os componentes novos.
> Avaliação de nivelamento (spec em `specs/avaliacao-nivelamento.md`): OS-010 (back) e OS-011 (front) podem correr juntas; OS-012 só depois das OS-011, OS-005 **e** OS-007; OS-013 depois da OS-012. A migration da OS-010 é a 034.
> OS-024 refina o editor de faixas da OS-011 (só tela, formato salvo intacto). Mexe no `AssessmentEditor.tsx`, que a OS-022 também migra para o design system: fazer a OS-024 primeiro.
> **Área comercial e avaliação (pedido de 02/12):** ordem de execução **OS-025** (independente) · **OS-026 → OS-027 → OS-028 → OS-029** (mesmos arquivos, em sequência; a 026 cria a regra de "cliente" e o agrupamento por pessoa que as outras usam) · e só depois a **OS-020** (visual), que passou a depender das OS-026 a 029. A OS-025 mexe no `AssessmentEditor.tsx`, que a OS-022 também migra: fazer a OS-025 antes.
> **Deploy 10/11:** ① webhook (OS-003/008) ② checkout (OS-004) ③ migration 032 (OS-006) no ar; o front `83ac13d` (OS-005/007/009) **não** foi publicado em 10/11 (push foi para o remote `lovable`). Deploy real do front: `git push origin main` (11/11). Única pendência: com o cliente, painel do Stripe + compra de teste (fecha OS-003 e OS-008).
> Alto 3 virou OS-003/004/005; Médio 6 entrou na OS-003; Alto 4 virou OS-006/007. Alto 5 virou OS-008/009 (decisão: desligar e arquivar; `bridge_leads` tem 1 registro, de 16/05/2026).

## Concluídas

| OS | Título | Concluída em |
|---|---|---|
| [OS-015](os/OS-015.md) | Fundação visual: tokens, fontes e logo | 11/11/2026 |
| [OS-017](os/OS-017.md) | Casca do sistema: menu lateral, layouts e login | 11/11/2026 |
| [OS-010](os/OS-010.md) | Nível JLPT seguro na ficha e recálculo da avaliação no servidor | 11/11/2026 |
| [OS-001](os/OS-001.md) | Fechar escalada para admin (`set_admin_role`) | 09/11/2026 |
| [OS-002](os/OS-002.md) | Exigir admin no `sync-stripe-product` | 09/11/2026 |
| [OS-006](os/OS-006.md) | Cupons fora da vista pública (RPC `validate_coupon`) | 10/11/2026 |
| [OS-004](os/OS-004.md) | Lead de checkout nasce no servidor; navegador sem acesso a pagamento | 10/11/2026 |
