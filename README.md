# 💅 Studio Bella Unhas — Site com Agendamento Online

Site completo para estúdio de manicure com **agenda interativa integrada ao site**, feito em HTML, CSS e JavaScript puros. Não precisa instalar nada: basta abrir o `index.html` no navegador.

- 🌐 **Site online:** https://studio-bella-unhas-rose.vercel.app
- 💻 **Código no GitHub:** https://github.com/CoffeCraze/studio-bella-unhas

> O prompt reutilizável que deu origem a este projeto está em [`PROMPT.md`](PROMPT.md).

## ☁️ Publicação (Vercel)

O projeto é estático e está conectado ao repositório do GitHub na Vercel: **todo push na branch `main` gera um novo deploy automático** em produção.

- Deploy manual (opcional), na pasta do projeto: `vercel --prod`
- Para atualizar o site: edite os arquivos, faça `git add -A`, `git commit -m "..."` e `git push`.
- Os arquivos `tests/`, `README.md` e `PROMPT.md` ficam fora do site publicado (veja `.vercelignore`).

---

## 🚀 Como abrir

**Jeito mais rápido:** dê dois cliques em `index.html` (ou arraste para o navegador).

**Pelo VS Code (recomendado para editar):**
1. Abra a pasta `manicure-studio` no VS Code.
2. Instale a extensão **Live Server** (a pasta `.vscode/extensions.json` já sugere).
3. Clique com o botão direito em `index.html` → **Open with Live Server**.

Ou pelo terminal: `start index.html`

---

## ✨ O que o site faz

### Para a cliente
- **Vitrine de serviços** com preço, duração real e botão "Agendar este serviço".
- **Agendamento em 4 passos**: serviço → dia e horário → dados → confirmação.
- **Calendário interativo** que mostra dias livres, lotados e fechados, e bloqueia datas passadas.
- **Horários calculados na hora**: considera a duração de cada serviço, o almoço, o fim do expediente, os agendamentos já feitos e os bloqueios da profissional. Horário ocupado simplesmente não aparece.
- **Confirmação** com código de atendimento (ex.: `BL-4K9X2A`) e botão para enviar a confirmação pelo WhatsApp.
- **Meus agendamentos**: consulta por WhatsApp ou código, com opção de cancelar (e liberar o horário na hora).
- Layout responsivo (celular, tablet, desktop), botão flutuante do WhatsApp, galeria, depoimentos e contato.

### Para a profissional (Área da profissional)
Acesse pelo link no rodapé **"Área da profissional"** — PIN padrão: **`1234`** (altere em Configurações).
- **Indicadores**: atendimentos de hoje, dos próximos 7 dias e faturamento previsto.
- **Agenda do dia**: escolha a data e veja todos os agendamentos; botões **Concluir**, **Cancelar**, **Reabrir** e **WhatsApp** (abre conversa com a cliente já com mensagem de confirmação).
- **Próximos 7 dias**: visão geral com atalho "Ver dia".
- **Bloqueios**: bloqueie intervalos (compromisso pessoal, folga, almoço estendido) — somem automaticamente da agenda do site; pode remover quando quiser.
- **Configurações**: WhatsApp e Instagram do studio, endereço, horário de abertura/fechamento, almoço, dias de atendimento, PIN de acesso e aviso mínimo para agendamentos no mesmo dia. Tudo reflete no site imediatamente.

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

Um horário só é oferecido se o serviço **terminar antes do fechamento**, **não invadir o almoço** e **não sobrepor** nenhum agendamento ativo ou bloqueio.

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

## ⚠️ Onde os agendamentos ficam salvos (leia antes de divulgar)

Esta versão é **100% front-end**: os dados ficam no `localStorage` do navegador que fez o agendamento.

- **No mesmo computador/tablet**: tudo funciona integrado — o que a cliente agenda some da agenda, aparece no painel da profissional, os bloqueios valem para todos etc.
- **Entre dispositivos diferentes**: cada celular/navegador tem seu próprio armazenamento. Ou seja, um agendamento feito no celular da cliente **não aparece sozinho** no computador do studio.

**Como usar na prática hoje (sem servidor):**
1. **Modo quiosque**: deixe o site aberto no tablet/computador do studio; a cliente (ou você) agenda ali mesmo. A agenda fica 100% integrada nesse aparelho.
2. **Divulgação com WhatsApp**: a cliente agenda no próprio celular, e o botão *"Enviar confirmação no WhatsApp"* manda os dados para o seu WhatsApp; você lança/confere no painel do studio.

**Para produção com agenda compartilhada de verdade** (cada cliente agenda no celular e você vê tudo no seu): hospede o site (Netlify, Vercel, GitHub Pages) e troque a camada `js/store.js` por um backend (Firebase Firestore ou Supabase são os caminhos mais simples). O restante do código não precisa mudar, pois toda a regra de negócio está isolada no `Store`.

> Limpar os dados do navegador apaga os agendamentos locais. Não há envio de e-mails/SMS nem cobrança — o pagamento é combinado no atendimento.

---

## 🛠️ Personalização rápida

| O que mudar | Onde |
|---|---|
| Cores, fontes, espaçamentos | `css/style.css` → bloco `:root` (topo do arquivo) |
| Serviços, preços e durações | `js/store.js` → `SERVICES` (preço em número, duração em minutos) |
| WhatsApp, Instagram, endereço, horários, PIN | Painel da profissional → **Configurações** (ou `js/store.js` → `DEFAULT_CONFIG`) |
| Textos, depoimentos, galeria | `index.html` |
| Nome do studio | `index.html` (logo, título, rodapé) e `DEFAULT_CONFIG` em `js/store.js` |

**Observações:**
- O WhatsApp deve ser cadastrado só com números, com DDI e DDD (ex.: `5511999999999`).
- O link do Instagram e o endereço também são editáveis pelo painel.
- As fontes (Playfair Display e Poppins) vêm do Google Fonts; sem internet o site usa fontes de reserva do sistema e continua funcionando normalmente.
- A duração dos serviços deve ser múltipla de 15 minutos para combinar bem com o intervalo de 30 minutos.

---

## ✅ Testes automatizados (opcional)

Os testes rodam no Chrome sem precisar de Node.js:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "tests\run-tests.ps1"
```

Ou abra `tests/testes.html` e `tests/e2e.html` no navegador (o e2e precisa ser aberto com acesso a arquivos locais; o script já cuida disso).

- `tests/testes.html` — **92 verificações** da camada de dados: horários, almoço, sobreposição, cancelamento, bloqueios, busca, validações e configuração.
- `tests/e2e.html` — **106 verificações** navegando no site real: contratar serviço, escolher data/horário, validar formulário, confirmar, consultar/cancelar em "Meus agendamentos", login do painel, concluir/reabrir, bloquear/desbloquear e configurações.

Para rodar o e2e manualmente no Chrome: `chrome --allow-file-access-from-files tests/e2e.html`.

---

## 📁 Estrutura do projeto

```
manicure-studio/
├─ index.html              # Página única do site (vitrine + agendamento + modais)
├─ css/style.css           # Estilos (tema rosé/vinho, responsivo)
├─ js/
│  ├─ store.js             # Dados: serviços, configuração, agenda, disponibilidade
│  ├─ app.js               # Site: vitrine, wizard de 4 passos, meus agendamentos
│  └─ admin.js             # Painel da profissional
├─ tests/
│  ├─ testes.html          # Testes unitários da camada de dados
│  ├─ e2e.html             # Teste ponta a ponta da interface
│  └─ run-tests.ps1        # Executa os dois no Chrome/Edge headless
├─ .vscode/extensions.json # Sugestão da extensão Live Server
├─ PROMPT.md               # Prompt completo do projeto (reutilizável)
└─ README.md               # Este arquivo
```

---

## 🔭 Próximos passos sugeridos

1. **Backend compartilhado** (Firebase/Supabase) + publicação do site para a agenda valer entre celular da cliente e computador do studio.
2. **Lembretes automáticos** no WhatsApp (24h e 2h antes) via API oficial ou automação.
3. **Serviços editáveis pelo painel** (hoje ficam no `js/store.js`).
4. **Sinal via Pix** para reduzir faltas e política de atraso/remarcação automática.
5. **PWA** (instalar como aplicativo no celular) e relatório mensal de faturamento.
