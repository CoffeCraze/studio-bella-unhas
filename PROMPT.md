# 📝 Prompt do projeto — Site de Manicure com Agenda Integrada

Use o **Prompt principal** abaixo em qualquer ferramenta de IA que gere código (VS Code + Copilot/Claude/Cursor/ChatGPT, Gemini etc.) para criar (ou recriar) a base do projeto do zero. Depois há uma **versão curta** para conversas rápidas e um **prompt de evolução** (já implementado na versão atual) para colocar a agenda em um servidor compartilhado de verdade.

> **Estado atual do projeto (v2):** o site publicado usa **Vercel Functions + Vercel Blob privado** para a agenda compartilhada entre dispositivos, com as regras em `shared/agenda-core.js`, API em `api/agenda.js`, código interno em `api/_lib/` (serviço e `storage-blob.js`, com concorrência por ETag forte/`ifMatch`), PIN com hash, testes unitários (`node:test`) e E2E (`puppeteer-core`). O prompt principal abaixo descreve a base front-end/localStorage; o prompt de evolução descreve a arquitetura que está no ar hoje. Veja o [`README.md`](README.md) para o estado real.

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

## 🚀 Prompt de evolução (agenda compartilhada entre dispositivos — implementado na v2)

```text
Neste projeto de site de manicure (manicure-studio), evoluia agenda para ser compartilhada de verdade entre celular da cliente e computador da profissional, mantendo o visual e o fluxo atuais. Use Vercel Functions (Node.js, CommonJS) e Vercel Blob privado (um único JSON com todo o estado), sem exigir login/termos de terceiros e sem expor chaves no front-end.

Requisitos:
1. Extraia as regras puras de disponibilidade, validação, criação/cancelamento de agendamento, bloqueios, busca e configuração para shared/agenda-core.js (UMD: window.AgendaCore no navegador e module.exports no Node), com "agora" injetável e suporte a fuso (padrão America/Sao_Paulo).
2. Crie api/agenda.js: GET /api/agenda devolve snapshot público { config sem PIN, services, busy: [{date,start,end}] sem dados pessoais, now, timezone }; POST com action book, find, cancel, adminLogin, adminData, adminSetStatus, adminAddBlock, adminRemoveBlock, adminSaveConfig e adminResetConfig. Respostas sempre com Cache-Control: no-store. Limite o tamanho do body e trate erros com códigos (SLOT_TAKEN 409, UNAUTHORIZED 401, BAD_PIN 401, RATE_LIMIT 429 etc.).
3. Persistência em api/_lib/storage-blob.js usando @vercel/blob privado (ETag forte obtido via head + ifMatch; retry com releitura em BlobPreconditionFailedError), garantindo que duas reservas simultâneas no mesmo horário nunca sejam gravadas: uma vence e a outra recebe SLOT_TAKEN. Criação inicial atômica do JSON. Para testes/dev, api/_lib/storage-memory.js com o mesmo contrato. Mantenha os módulos internos em api/_lib/ (prefixo _) para não virarem rotas públicas.
4. Serviço em api/_lib/agenda-service.js: PIN inicial 1234 guardado só como hash scrypt + sal; login gera token HMAC-SHA256 com expiração (~12h); limite de tentativas de login; nunca devolver pinHash, pinSalt, secret ou PIN atual em snapshots; configuração admin nunca inclui o PIN atual, e o campo de novo PIN é opcional.
5. Reescreva js/store.js como cliente leve da API: snapshot público em memória, consultas síncronas (getConfig, getAvailableSlots, dayStatus, nextAvailableSlot...) e ações assíncronas (load, book, find, cancel, adminLogin, adminData, adminSetStatus, adminAddBlock, adminRemoveBlock, adminSaveConfig, adminResetConfig), com offset de relógio pelo now do servidor e envio do token em Authorization: Bearer.
6. Refatore js/app.js e js/admin.js para assíncrono: estados de carregando/desabilitado, tratamento de SLOT_TAKEN recarregando o snapshot e voltando ao passo 2, reload após mutações, polling a cada 30 s + visibilitychange, sessão expirada voltando ao login, e confirmação de que a agenda de outro aparelho reflete o que foi feito no painel.
7. Crie scripts/dev-server.js (estático + /api/agenda com armazenamento em memória) e npm scripts. Testes: unidade com node:test (regras, concorrência/CAS, hash de PIN, tokens, API) e E2E com puppeteer-core no Chrome/Edge contra o dev-server (agendamento real, 409 em duplicidade, segundo navegador sem ver o horário, login admin, bloqueio, configuração/restauração, cancelamento e layout móvel 390px). Tudo deve passar com npm test.
8. Atualize README.md (arquitetura, onde ficam os dados, deploy, testes, backup) e PROMPT.md. Não faça commit de .env.local. Verifique em produção com GET público sem dados sensíveis, login admin e, se precisar, um agendamento de teste cancelado em seguida.
```

---

## 🚀 Prompt de evolução (SEO, FAQ, CTA mobile, atraso de dados de contato e banner de configuração — implementado)

Neste projeto de site de manicure (manicure-studio), evoluia a apresentação e a pré-zero da divulgação, mantendo a agenda compartilhada:

Requisitos:
1. Em `index.html`: adicionar meta tags Open Graph (og:title, og:description, og:type, og:url, og:image 1200×630 com width/height/alt), `twitter:card` (summary_large_image) e todos os metados de `og`/`twitter`/`description`, `robots` (index, follow), `canonical` e um bloco JSON-LD `@graph` com `NailSalon` (nome, descrição, url, image, preços por serviço, horário de abertura) e `FAQPage` (páginas sobre agendamento, pagamento, remarcar/cancelar, durações, preparo e horários).
2. Adicionar seção FAQ com perguntas e respostas em elementos `<details>` (`#faq`), e adicionar link `#faq` no rodapé.
3. Na barra de contato: enquanto o WhatsApp for o placeholder (`5511999999999`), os links de WhatsApp (botão "Chamar no WhatsApp", link do contato, botão "Enviar confirmação no WhatsApp" e o botão flutuante) e o CTA do Instagram não podem ter `href` de número/URL falsos; mostrem "Em breve" (ou ficam ocultos). Quando a configuração real for salva (painel → Configurações), os links passam a apontar para o número e perfil reais, e o botão de confirmação do WhatsApp aparece.
4. Adicionar barra fixa de agendamento no celular (`#mobile-cta`) com os botões "Agendar horário" e "Meus horários", que some quando a seção de agendamento está na tela (IntersectionObserver).
5. Corrigir a capitalização do mês no calendário (remover `text-transform: capitalize` em `.calendar-head strong`).
6. No painel admin: remover a dica "PIN padrão: 1234" do modal de login; adicionar banner `#admin-setup` ("Antes de divulgar o site: PIN padrão 1234 · WhatsApp de exemplo · Instagram de exemplo · endereço de exemplo") com botão que abre a aba Configurações. A API `adminData`/`adminSnapshot` deve incluir `setup: { pinIsDefault, placeholderFields }` (pinIsDefault compara o PIN com `DEFAULT_PIN` via hash; placeholderFields lista whatsapp/instagram/address iguais aos padrões).
7. Criar `robots.txt` (Allow: / + Sitemap) e `sitemap.xml` (URL da home), imagens em `img/` servidas como estáticas, e adicionar MIME `application/xml` ao `scripts/dev-server.js`.
8. Em `vercel.json`: adicionar `headers` de segurança para `/(.*)`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
9. Atualizar testes: unitários (setup no adminData) e E2E (meta tags/OG, JSON-LD, FAQ, rotas robots/sitemap/og-cover, links ocultos com placeholders, banner do admin, barra fixa do mobile) e rodar `npm test` até tudo passar.

---

## 💡 Dicas de uso

- **Cole o prompt principal inteiro** em uma ferramenta que consiga criar/editar arquivos na pasta do projeto (VS Code com agente de código, Cursor, Claude Code etc.). Peça para ela salvar em `manicure-studio/` e abrir o `index.html` no final.
- Se a resposta vier incompleta, peça **uma etapa por vez**: "agora o painel admin", "agora os testes da disponibilidade".
- Depois de gerar, **teste os critérios de aceite** na ordem — eles cobrem os erros mais comuns (sobreposição de horários, almoço, cancelamento e PIN).
- Para personalizar o resultado: cores em `css/style.css` (`:root`), serviços em `shared/agenda-core.js` (`SERVICES`) e contato/horários pelo próprio painel.
- Para a agenda compartilhada (versão atual), rode `npm install`, `npm run dev` e `npm test`; o deploy é automático na Vercel a cada push na `main`.
