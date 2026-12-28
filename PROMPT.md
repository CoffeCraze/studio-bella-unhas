# 📝 Prompt do projeto — Site de Manicure com Agenda Integrada

Use o **Prompt principal** abaixo em qualquer ferramenta de IA que gere código (VS Code + Copilot/Claude/Cursor/ChatGPT, Gemini etc.) para criar (ou recriar) este projeto do zero. Depois há uma **versão curta** para conversas rápidas e um **prompt de evolução** para quem quiser colocar a agenda em um servidor de verdade.

---

## 🎯 Prompt principal (copie tudo dentro do bloco)

````text
Crie um site completo, responsivo e pronto para uso para um estúdio de manicure chamado "Studio Bella Unhas", com uma AGENDA INTERATIVA INTEGRADA ao site (agendamento online). Entregue o projeto funcionando, não apenas um plano.

STACK E RESTRIÇÕES
- HTML5, CSS3 e JavaScript puro (ES5/ES6 compatível com navegadores atuais), sem frameworks e sem etapa de build.
- Precisa funcionar abrindo o index.html direto no navegador (file://), sem servidor, sem instalar dependências e sem chaves de API.
- Persistência local em localStorage. Toda a regra de negócio deve ficar isolada em um módulo de dados (store.js), para facilitar trocar por backend depois.
- Código organizado em: index.html, css/style.css, js/store.js (dados e regras), js/app.js (site e agendamento), js/admin.js (painel) e README.md explicando uso e limitações.

IDENTIDADE VISUAL
- Estética elegante, delicada e acolhedora: paleta rosé, nude e vinho sobre fundo creme, com detalhes em dourado.
- Títulos em fonte serifada (Playfair Display) e textos em fonte sem serifa (Poppins), com fontes de reserva do sistema caso o Google Fonts não carregue.
- Cantos arredondados, sombras suaves, ilustrações leves em SVG/CSS (não depender de imagens externas), animações discretas e respeito a prefers-reduced-motion.
- Layout mobile-first e responsivo (menu hambúrguer no celular).

SEÇÕES DO SITE (página única com navegação por âncoras e cabeçalho fixo)
1. Hero com título "Unhas impecáveis, tempo só seu.", texto curto, botões "Agendar meu horário" e "Ver serviços e valores", indicadores de confiança e um cartão ilustrativo mostrando o PRÓXIMO HORÁRIO LIVRE calculado em tempo real.
2. Serviços: cards gerados a partir de uma lista de serviços, cada um com descrição, preço, duração e botão "Agendar este serviço" (que já leva ao agendamento com o serviço selecionado).
3. Agendamento online (coração do site): wizard em 4 passos + resumo lateral fixo.
4. Trabalhos e depoimentos: galeria de swatches de unhas em CSS e 3 depoimentos fictícios.
5. Contato: WhatsApp, Instagram, endereço e horário de atendimento vindos da configuração, além de um cartão com atalho para a agenda.
6. Rodapé com links e o botão "Área da profissional" (abre o painel administrativo).
7. Botão flutuante de WhatsApp (link wa.me com mensagem pronta).

SERVIÇOS PADRÃO (nome — preço — duração em minutos)
- Manicure Clássica — R$ 45,00 — 45
- Pedicure Clássica — R$ 55,00 — 60
- Combo Mãos e Pés — R$ 90,00 — 105 (marcar como "Mais pedido")
- Esmaltação em Gel — R$ 95,00 — 90
- Manutenção de Gel — R$ 75,00 — 75
- Alongamento em Fibra — R$ 170,00 — 120
- Nail Design — R$ 40,00 — 45

REGRAS DE NEGÓCIO DA AGENDA (calcular sempre em minutos a partir de 00:00)
- Funcionamento padrão: terça a sábado, das 09:00 às 19:00, com almoço das 12:00 às 13:00. Domingos e segundas fechados. Esses valores precisam ser configuráveis (dias ativos, abertura, fechamento, início e fim do almoço).
- Horários oferecidos a cada 30 minutos a partir da abertura. Um horário só é válido se: (a) o serviço termina até o fechamento; (b) não invade o almoço; (c) não sobrepõe nenhum agendamento com status diferente de "cancelado" nem nenhum bloqueio de horário; (d) a data não é passada; (e) sendo hoje, o início é pelo menos 30 minutos após a hora atual (antecedência mínima configurável).
- Duração do serviço define o fim (ex.: Manicure Clássica às 09:00 termina 09:45 e ocupa também o horário das 09:30; Combo de 105 min às 10:00 termina 11:45).
- No calendário mensal (navegação entre meses, até 8 meses à frente, sem voltar antes do mês atual): dias passados e fechados aparecem riscados/desabilitados; dias sem nenhum horário livre para o serviço escolhido aparecem como "lotado" e desabilitados; o dia de hoje é destacado; o dia escolhido fica selecionado. Legenda de cores.
- Ao trocar o serviço, limpar data e horário escolhidos. Ao escolher um horário já reservado por outra pessoa (corrida), validar novamente na confirmação e devolver o usuário ao passo de horários com mensagem clara.

FLUXO DE AGENDAMENTO (wizard com indicador de etapas)
- Passo 1 — Serviço: cards selecionáveis (rádio) com ícone, nome, preço e duração; ao escolher, avançar automaticamente para o passo 2.
- Passo 2 — Data e horário: calendário + grade de horários livres do dia (apenas os livres); botão "Continuar" só habilita com data e horário escolhidos.
- Passo 3 — Seus dados: nome completo (mín. 3 letras), WhatsApp com máscara (11) 99999-9999 e validação de DDD + 8/9 dígitos, e-mail opcional validado, observações opcional (até 240 caracteres) e caixa de consentimento obrigatória para contato pelo WhatsApp. Mostrar erros por campo.
- Passo 4 — Confirmação: gerar código único no formato BL-XXXXXX (6 caracteres alfanuméricos sem ambíguos), exibir resumo (código, serviço, data por extenso, horário de início e fim, duração, total, WhatsApp), botão "Enviar confirmação no WhatsApp" (link wa.me para o número do studio com a mensagem preenchida) e botão "Fazer outro agendamento" (limpa tudo e volta ao passo 1).
- Resumo lateral em tempo real com serviço, data, horário, duração e total; enquanto não confirmado, avisar que o horário só é garantido após confirmar. Após confirmar, manter os dados e mostrar "Agendamento confirmado ✓ — código ...".
- Passo 4 não mostra a barra "Voltar/Continuar".

MEUS AGENDAMENTOS (modal)
- Aberto pelo botão "Meus agendamentos" no site. Busca por código (aceitar minúsculas) ou por WhatsApp (aceitar com/sem máscara e com/sem +55).
- Listar resultados com serviço, código, status (Agendado/Concluído/Cancelado), data por extenso, horário, valor e ações: cancelar (somente status "agendado" e data/hora futura, com confirmação; ao cancelar, liberar o horário imediatamente) e falar no WhatsApp.
- Pré-preencher a busca com o telefone do último agendamento feito na sessão.

PAINEL DA PROFISSIONAL (modal acessado pelo rodapé)
- Login por PIN (padrão 1234, configurável, 4 a 8 dígitos), com mensagem de erro. Sessão mantida em memória enquanto a página estiver aberta.
- Indicadores: atendimentos de hoje, dos próximos 7 dias e faturamento previsto (soma dos preços dos agendamentos ativos do período). Quando não houver nada, exibir "Livre".
- Aba Agenda: seletor de data (padrão hoje) + botão "Hoje"; lista do dia ordenada por horário com horário de início/fim, nome, serviço, preço, telefone formatado, código, observações, badge de status e ações: Concluir (agendado → concluído), Cancelar (com confirmação; libera o horário), Reabrir (concluído/cancelado → agendado) e WhatsApp (abre conversa com a cliente já com mensagem de confirmação). Total de atendimentos e valor do dia (ignorar cancelados). Lista "Próximos 7 dias" com agendamentos em aberto e botão "Ver dia".
- Aba Bloqueios: formulário (data a partir de hoje, início e fim em intervalos de 30 min, motivo opcional) para bloquear horários; lista de bloqueios futuros com botão "Remover". Bloqueios e agendamentos ocupam a agenda do mesmo jeito.
- Aba Configurações: WhatsApp do studio (somente números, com DDI e DDD), Instagram, endereço, horário de abertura/fechamento, almoço, dias de atendimento (checkboxes), PIN e antecedência mínima para hoje (0 a 240 min). Validar tudo (abertura antes do fechamento, almoço dentro do expediente, pelo menos um dia ativo etc.), salvar, refletir imediatamente no site e oferecer "Restaurar padrão" com confirmação. Não permitir configuração inválida.

PERSISTÊNCIA E INTEGRAÇÃO
- Chaves separadas no localStorage para agendamentos, bloqueios e configuração, com leitura segura (try/catch e valores padrão). Nunca usar dados de exemplo fixos no HTML: tudo que é dinâmico deve vir do store.
- Alterações no painel (cancelar, concluir, bloquear, remover bloqueio, salvar configuração) atualizam na hora o calendário, os horários e o "próximo horário livre" do site, mesmo com o painel aberto por cima.
- Recalcular ao voltar para a aba (visibilitychange).

QUALIDADE
- Acessibilidade: HTML semântico, labels associados, aria-live nas listas dinâmicas, foco visível, fechar modais com Esc e clique no overlay, foco inicial no modal, scroll da página bloqueado com modal aberto.
- Segurança contra HTML injetado: escapar todo texto do usuário antes de inserir no DOM.
- Sem erros no console. Animações respeitando prefers-reduced-motion.
- Código comentado em português, funções pequenas e nomes claros.

CRITÉRIOS DE ACEITE (verifique antes de entregar)
1. Abrir o index.html e ver os 7 serviços com preços e durações corretos.
2. Agendar o Combo em um dia útil: o horário escolhido some da lista, horários que sobrepõem (inclusive os 30 min anteriores dentro da duração) também somem, e o almoço nunca aparece.
3. O mesmo horário não pode ser reservado duas vezes, nem por serviços diferentes que se sobreponham.
4. Cancelar em "Meus agendamentos" libera o horário no site e muda o card para "Cancelado".
5. No painel: PIN errado é bloqueado, PIN 1234 entra; Concluir/Cancelar/Reabrir funcionam; bloqueio de 14:00–15:00 remove 13:30, 14:00 e 14:30 e mantém 15:00; remover o bloqueio devolve os horários; salvar WhatsApp novo atualiza todos os links do site; restaurar padrão volta o PIN para 1234.
6. Recarregar a página mantém agendamentos, bloqueios e configurações.
7. Layout perfeito em 390px de largura e em 1440px, sem rolagem horizontal.

ENTREGÁVEIS
- Todos os arquivos do projeto criados e funcionando.
- README.md em português com: como abrir, funcionalidades, regras da agenda, tabela de serviços, PIN padrão, como personalizar, limitação do localStorage (agenda integrada apenas no mesmo navegador/dispositivo) e próximos passos para colocar em servidor.
- Se possível, testes automatizados da lógica de disponibilidade e do fluxo completo.
````

---

## ⚡ Versão curta (para chats rápidos)

```text
Crie um site completo em HTML, CSS e JavaScript puros (sem frameworks, funcionando ao abrir o index.html) para o estúdio de manicure "Studio Bella Unhas", com agendamento online integrado. Visual elegante em rosé, nude e vinho, fontes Playfair Display + Poppins, responsivo e com menu hambúrguer. Página única: hero com próximo horário livre, serviços com preço/duração e botão de agendar, wizard de agendamento em 4 passos (serviço → calendário + horários livres → dados com validação de nome/WhatsApp/consentimento → confirmação com código BL-XXXXXX e link do WhatsApp), "Meus agendamentos" com busca por telefone/código e cancelamento, galeria, depoimentos, contato e rodapé. Regras: atendimento de terça a sábado, 09h–19h, almoço 12h–13h, horários a cada 30 min, duração real de cada serviço, sem sobreposição, sem horários passados, antecedência mínima de 30 min para hoje. Painel "Área da profissional" com PIN 1234: indicadores, agenda do dia (concluir/cancelar/reabrir/WhatsApp), bloqueios de horário e configurações (WhatsApp, Instagram, endereço, horários, almoço, dias, PIN) refletindo na hora no site. Salve tudo em localStorage com validação e escape de HTML. Serviços: Manicure Clássica R$ 45 (45 min), Pedicure Clássica R$ 55 (60 min), Combo Mãos e Pés R$ 90 (105 min), Esmaltação em Gel R$ 95 (90 min), Manutenção de Gel R$ 75 (75 min), Alongamento em Fibra R$ 170 (120 min), Nail Design R$ 40 (45 min). Entregue os arquivos prontos e um README em português.
```

---

## 🚀 Prompt de evolução (para agenda compartilhada entre dispositivos)

```text
Neste projeto de site de manicure (manicure-studio), substitua a persistência em localStorage do arquivo js/store.js por um backend compartilhado usando Supabase (Postgres + API REST): tabelas appointments, blocks e settings, com as mesmas regras de disponibilidade validadas também no servidor (função RPC "create_appointment" que bloqueia sobreposição e horários fechados). Mantenha as mesmas funções públicas do Store e o restante do código sem mudanças. O painel da profissional deve entrar com e-mail/senha (Supabase Auth) em vez de PIN. Inclua o SQL de criação das tabelas, políticas de acesso (leitura pública apenas do necessário; escrita de agendamento via RPC; blocks/settings somente para usuária autenticada) e instruções de deploy no README. Não inclua chaves secretas no front-end.
```

---

## 💡 Dicas de uso

- **Cole o prompt principal inteiro** em uma ferramenta que consiga criar/editar arquivos na pasta do projeto (VS Code com agente de código, Cursor, Claude Code etc.). Peça para ela salvar em `manicure-studio/` e abrir o `index.html` no final.
- Se a resposta vier incompleta, peça **uma etapa por vez**: "agora o painel admin", "agora os testes da disponibilidade".
- Depois de gerar, **teste os critérios de aceite** na ordem — eles cobrem os erros mais comuns (sobreposição de horários, almoço, cancelamento e PIN).
- Para personalizar o resultado: cores em `css/style.css` (`:root`), serviços em `js/store.js` (`SERVICES`) e contato/horários pelo próprio painel.
