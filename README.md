# 💅 Studio Bella Unhas — Site com Agenda Online Compartilhada

Site completo para estúdio de manicure com **agenda compartilhada de verdade**: a cliente agenda pelo celular e o horário aparece na hora no painel da profissional, em qualquer aparelho. Feito em HTML, CSS e JavaScript puros no site, com funções serverless e armazenamento privado na Vercel.

- 🌐 **Site online:** https://studio-bella-unhas-rose.vercel.app
- 💻 **Código no GitHub:** https://github.com/CoffeCraze/studio-bella-unhas
- 🔐 **Área da profissional:** link "Área da profissional" no rodapé do site — PIN padrão **`1234`** (altere em Configurações após o primeiro acesso).

> **Antes de divulgar:** o site está pronto, mas não passe dados de exemplo adiante. Troque no painel da profissional (Configurações) o **WhatsApp**, **Instagram** e **endereço** (hoje são placeholders) e defina um **PIN** que não seja `1234`. Enquanto não fazerem, o site não aponta para links de WhatsApp/Instagram (eles aparecem apenas quando os dados reais são configurados) e o painel exibe um aviso "Antes de divulgar o site".

> O prompt que deu origem ao projeto está em [`PROMPT.md`](PROMPT.md).

---

## ✨ O que o site faz

### Para a cliente
- **Vitrine de serviços** com preço, duração real e botão "Agendar este serviço".
- **Agendamento em 4 passos**: serviço → dia e horário → dados → confirmação.
- **Calendário interativo** que mostra dias livres, lotados e fechados, e bloqueia datas passadas.
- **Horários calculados na hora**: considera a duração de cada serviço, o almoço, o fim do expediente, os agendamentos já feitos e os bloqueios da profissional. Horário ocupado simplesmente não aparece.
- **Confirmação** com código de atendimento (ex.: `BL-4K9X2A`) e botão para enviar a confirmação pelo WhatsApp (aparece somente depois que o WhatsApp real for configurado).
- **Meus agendamentos**: consulta por WhatsApp ou código, com opção de cancelar (e liberar o horário na hora).
- **FAQ** com as dúvidas mais comuns (usando `<details>`), sem dados pessoais.
- **SEO e compartilhamento**: meta tags Open Graph/Twitter, `canonical`, JSON-LD (`NailSalon` + `FAQPage`), `robots.txt`, `sitemap.xml` e imagem de capa (`img/og-cover.jpg`, 1200×630).
- Layout responsivo (celular, tablet, desktop), botão flutuante do WhatsApp (só com número real), **barra fixa de agendamento no celular** (some quando a seção de agendamento está visível), galeria, depoimentos e contato.
- Se outra pessoa reservar o horário enquanto a cliente decide, o site avisa e volta para a escolha de horário com a agenda atualizada.

### Para a profissional (Área da profissional)
- **Login por PIN** (padrão `1234`, 4 a 8 dígitos). O PIN nunca é enviado de volta ao navegador; fica guardado com hash no servidor.
- **Indicadores**: atendimentos de hoje, dos próximos 7 dias e faturamento previsto.
- **Agenda do dia**: escolha a data e veja todos os agendamentos; botões **Concluir**, **Cancelar**, **Reabrir** e **WhatsApp** (abre conversa com a cliente já com mensagem de confirmação).
- **Próximos 7 dias**: visão geral com atalho "Ver dia".
- **Bloqueios**: bloqueie intervalos (compromisso pessoal, folga, almoço estendido) — somem automaticamente da agenda do site; pode remover quando quiser.
- **Configurações**: WhatsApp e Instagram do studio, endereço, horário de abertura/fechamento, almoço, dias de atendimento, **novo PIN** (deixe em branco para manter o atual) e aviso mínimo para agendamentos no mesmo dia. Tudo reflete no site imediatamente.
- **Sessão em memória**: o acesso expira em 12 horas ou ao recarregar a página; basta entrar novamente com o PIN.
- **Aviso de configuração inicial**: enquanto o PIN for o padrão ou WhatsApp/Instagram/endereço forem os placeholders, o painel mostra um banner "Antes de divulgar o site" com atalho "revisar em Configurações". O PIN padrão não aparece mais no modal de login.

---

## 📅 Regras da agenda (padrão)

| Regra | Valor padrão |
|---|---|
| Dias de atendimento | Terça a sábado |
| Expediente | 09:00 às 19:00 |
| Almoço | 12:00 às 13:00 |
| Intervalo entre horários | 30 minutos |
| Antecedência mínima para hoje | 30 minutos |
| Cancelamento | Permitido para agendamentos futuros em aberto |
| Fuso horário | America/Sao_Paulo |

Um horário só é oferecido se o serviço **terminar até o fechamento**, **não invadir o almoço** e **não sobrepor** nenhum agendamento ativo ou bloqueio. As mesmas regras são validadas no servidor na hora de confirmar — não é só o navegador que decide.

### Serviços cadastrados

| Serviço | Preço | Duração |
|---|---|---|
| Manicure Clássica | R$ 45,00 | 45 min |
| Pedicure Clássica | R$ 55,00 | 60 min |
| Combo Mãos e Pés | R$ 90,00 | 1h45 |
| Esmaltação em Gel | R$ 95,00 | 1h30 |
| Manutenção de Gel | R$ 75,00 | 1h15 |
| Alongamento em Fibra | R$ 170,00 | 2h |
| Nail Design | R$ 40,00 | 45 min |

---

## ☁️ Como funciona a agenda compartilhada

```text
Celular da cliente ─┐
                    ├─► /api/agenda (Vercel Function) ─► Vercel Blob privado
Computador/tablet ──┘      regras + concorrência           agenda/state.json
       da profissional
```

- **Front-end estático** (`index.html`, `css/`, `js/`, `shared/agenda-core.js`): a cliente e a profissional usam o mesmo site.
- **API** (`api/agenda.js`): única porta de entrada. `GET /api/agenda` devolve o snapshot público (configuração sem PIN, serviços e **apenas intervalos ocupados**, sem nomes/telefones/e-mails). `POST /api/agenda` executa ações: `book`, `find`, `cancel`, `adminLogin`, `adminData`, `adminSetStatus`, `adminAddBlock`, `adminRemoveBlock`, `adminSaveConfig`, `adminResetConfig`.
- **Regras compartilhadas** (`shared/agenda-core.js`): mesmas funções de disponibilidade e validação usadas no site e no servidor.
- **Serviço** (`api/_lib/agenda-service.js`): orquestra o estado, valida regras, autentica o painel e faz controle de concorrência.
- **Armazenamento** (`api/_lib/storage-blob.js`): um único JSON `agenda/state.json` em um **Vercel Blob privado** (`bella-agenda-dados`). Toda escrita usa o ETag forte (obtido via `head`) + `ifMatch` (compare-and-swap): se duas pessoas tentarem reservar o mesmo horário ao mesmo tempo, só uma grava; a outra relê a agenda e recebe "horário indisponível". O código repete a operação automaticamente em conflitos.
- **PIN e sessão**: PIN guardado como hash scrypt com sal (`pinHash`/`pinSalt`); login gera token HMAC-SHA256 com validade de 12 horas; tentativas erradas têm limite temporário (8 tentativas por IP a cada 10 minutos, por instância da função).
- **Leitura sempre atual**: respostas com `Cache-Control: no-store`, leitura do Blob sem cache e atualização periódica no site (a cada 30 s e ao voltar para a aba).

### Onde ficam os dados

- Os agendamentos, bloqueios, configuração e PIN com hash ficam no **Vercel Blob privado** do projeto, no arquivo `agenda/state.json`. Nada fica salvo no navegador da cliente.
- O token de acesso ao Blob (`BLOB_READ_WRITE_TOKEN`) fica **somente no servidor** (variável de ambiente da Vercel e `.env.local`, que está no `.gitignore`). Ele nunca vai para o navegador.
- O JSON de estado (com dados pessoais) não é público: só a API acessa o Blob pelo servidor. A cliente vê apenas os horários ocupados.
- **Backup:** faça uma cópia do `agenda/state.json` periodicamente pelo painel do Vercel Blob (Store → `bella-agenda-dados`) antes de grandes mudanças.
- **Privacidade/LGPD:** o site coleta nome, WhatsApp, e-mail opcional e observações para gerenciar o agendamento. Use os dados apenas para atendimento e combine sua política de privacidade com as clientes.

---

## ☁️ Publicação (Vercel)

O projeto está conectado ao repositório do GitHub na Vercel: **todo push na branch `main` gera um novo deploy automático** em produção.

- **Deploy manual (opcional)**, na pasta do projeto: `vercel --prod`
- **Variável de ambiente necessária na Vercel:** `BLOB_READ_WRITE_TOKEN` (já configurada em Production, Preview e Development, vinculada ao store `bella-agenda-dados`). Se for recriar o projeto do zero, crie um Blob privado no painel da Vercel e conecte-o ao projeto.
- **Variáveis opcionais:** `STUDIO_TZ` (fuso, padrão `America/Sao_Paulo`) e `AGENDA_BLOB_PATH` (caminho do JSON, padrão `agenda/state.json`).
- **Headers de segurança** em todos os paths (`vercel.json`): `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN` e `Permissions-Policy` (camera, microfone, geolocalização).
- Para atualizar o site: edite os arquivos, rode os testes, faça `git add -A`, `git commit -m "..."` e `git push`.
- Rotas públicas de SEO: `/robots.txt` (permite todas as rotas e aponta para o sitemap), `/sitemap.xml` e `/img/og-cover.jpg` (imagem Open Graph 1200×630). O `vercel.json` bloqueia `package.json`, `package-lock.json`, `vercel.json`, `/scripts/` e `/api/_lib/`; `shared/agenda-core.js` é público de propósito (o navegador precisa dele).
- Ficam fora do deploy: `tests/`, `scripts/`, `README.md`, `PROMPT.md` e arquivos `.env*` (veja `.vercelignore`).
- Na primeira requisição à API, o estado inicial é criado automaticamente no Blob com o PIN padrão `1234`.

---

## 💻 Desenvolvimento local

Pré-requisitos: **Node.js 22+** e Google Chrome (ou Edge/Chromium) para os testes de interface.

```powershell
cd manicure-studio
npm install
npm run dev
# abra http://localhost:4173
```

`npm run dev` usa um servidor local que entrega o site e a mesma API `/api/agenda`, mas com **armazenamento em memória** — ideal para testar sem tocar nos dados de produção. O estado é reiniciado a cada vez que o servidor sobe.

> Abrir o `index.html` direto como arquivo (`file://`) não funciona para agendar/consultar, porque a agenda depende da API. Use `npm run dev` ou o site publicado.

### Testes automatizados

```powershell
npm test                 # unitários + ponta a ponta
npm run test:unit        # só lógica de negócio, serviço e API
npm run test:e2e         # só navegador (Chrome headless)
```

Ou pelo script PowerShell (usa Node + Chrome/Edge e mostra um resumo):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "tests\run-tests.ps1"
```

- **Unitários** (`tests/unit/`): 30 testes com `node:test` cobrindo datas/fuso, configuração, disponibilidade, almoço, antecedência, sobreposição, cancelamento, bloqueios, busca, hash de PIN, tokens, limite de login, concorrência (duas reservas simultâneas → uma vence), retry após conflito de escrita e a API HTTP.
- **Ponta a ponta** (`tests/e2e/run-e2e.js`): 11 verificações no Chrome headless contra o servidor local com armazenamento em memória — carregamento do site, agendamento completo, snapshot público sem dados pessoais, bloqueio de reserva duplicada (409), segundo "aparelho" sem ver o horário reservado, login do painel, bloqueio/desbloqueio refletindo na agenda pública, salvar/restaurar configuração, cancelamento em "Meus agendamentos" e layout móvel em 390 px.
- Se o Chrome/Edge não for encontrado, defina `CHROME_PATH` com o caminho do executável. Os testes nunca usam o Blob de produção.

---

## 🛠️ Personalização rápida

| O que mudar | Onde |
|---|---|
| Cores, fontes, espaçamentos | `css/style.css` → bloco `:root` (topo do arquivo) |
| Serviços, preços e durações | `shared/agenda-core.js` → `SERVICES` (preço em número, duração em minutos) |
| WhatsApp, Instagram, endereço, horários, dias, aviso, PIN | Painel da profissional → **Configurações** (padrões em `DEFAULT_CONFIG`, em `shared/agenda-core.js`) |
| Textos, depoimentos, galeria | `index.html` |
| Nome do studio | `index.html` (logo, título, rodapé) e `DEFAULT_CONFIG` em `shared/agenda-core.js` |

**Observações:**
- O WhatsApp deve ser cadastrado só com números, com DDI e DDD (ex.: `5511999999999`).
- O link do Instagram e o endereço também são editáveis pelo painel.
- As fontes (Playfair Display e Poppins) vêm do Google Fonts; sem internet o site usa fontes de reserva do sistema e continua funcionando normalmente.
- A duração dos serviços deve ser múltipla de 15 minutos para combinar bem com o intervalo de 30 minutos.
- Alterou `shared/agenda-core.js` ou os arquivos JS? Atualize a versão do `?v=` no fim do `index.html` (`agenda-core.js?v=2`, `store.js`/`app.js`/`admin.js?v=3`, `css/style.css?v=3`) para forçar os navegadores a baixar a versão nova.

---

## 📁 Estrutura do projeto

```text
manicure-studio/
├─ index.html                 # Página única (vitrine + agendamento + modais)
├─ css/style.css              # Estilos (tema rosé/vinho, responsivo)
├─ js/
│  ├─ store.js                # Cliente da API + snapshot público e consultas
│  ├─ app.js                  # Site: vitrine, wizard de 4 passos, meus agendamentos
│  └─ admin.js                # Painel da profissional
├─ shared/
│  └─ agenda-core.js          # Regras de negócio puras (navegador + servidor)
├─ api/
│  ├─ agenda.js               # Função serverless /api/agenda
│  └─ _lib/                   # Código interno da função (não vira rota pública)
│     ├─ agenda-service.js    # Serviço: estado, concorrência, autenticação
│     ├─ storage-blob.js      # Persistência no Vercel Blob (etag/ifMatch)
│     └─ storage-memory.js    # Armazenamento em memória (dev/testes)
├─ scripts/
│  └─ dev-server.js           # Servidor local de desenvolvimento
├─ tests/
│  ├─ unit/                   # Testes node:test (core, service, api)
│  ├─ e2e/run-e2e.js          # Teste ponta a ponta com Chrome headless
│  └─ run-tests.ps1           # Atalho PowerShell para rodar tudo
├─ img/
│  └─ og-cover.jpg            # Imagem de Open Graph (1200×630)
├─ robots.txt                 # Permite acesso a tudo + aponta para o sitemap
├─ sitemap.xml                # Sitemap (uma URL: a home)
├─ package.json               # Dependências e scripts (npm run dev/test)
├─ package-lock.json
├─ vercel.json                # Bloqueia acesso público a arquivos internos + headers de segurança
├─ .vercelignore
├─ .vscode/extensions.json    # Sugestão de extensões
├─ PROMPT.md                  # Prompt do projeto (reutilizável)
└─ README.md                  # Este arquivo
```

---

## 🔭 Próximos passos sugeridos

1. **Lembretes automáticos** no WhatsApp (24h e 2h antes) via API oficial ou automação.
2. **Serviços editáveis pelo painel** (hoje ficam em `shared/agenda-core.js`).
3. **Sinal via Pix** para reduzir faltas e política de atraso/remarcação automática.
4. **PWA** (instalar como aplicativo no celular) e relatório mensal de faturamento.
5. **Exportação/backup pelo painel** e exclusão automática de agendamentos antigos (com aviso de retenção).
