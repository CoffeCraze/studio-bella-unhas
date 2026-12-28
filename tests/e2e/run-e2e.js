/* ============================================================
   Studio Bella Unhas — tests/e2e/run-e2e.js
   Teste ponta a ponta com Chrome/Chromium (puppeteer-core) contra
   o servidor local (scripts/dev-server.js, armazenamento em memória).
   Uso: npm run test:e2e   (ou defina CHROME_PATH se necessário)
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const puppeteer = require('puppeteer-core');

const { createAppServer } = require('../../scripts/dev-server.js');

const ROOT = path.resolve(__dirname, '..', '..');

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Navegador não encontrado. Defina CHROME_PATH com o caminho do Chrome/Chromium/Edge.');
}

const results = [];
let failures = 0;

async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log('  ok   ' + name + ' (' + (Date.now() - started) + ' ms)');
  } catch (e) {
    failures += 1;
    results.push({ name, ok: false, error: e });
    console.error('  FAIL ' + name);
    console.error('       ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n       ') : e));
  }
}

async function api(baseUrl, method, body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(baseUrl + '/api/agenda', {
    method: method,
    headers: headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data: data };
}

async function waitAgenda(page) {
  await page.waitForFunction(() => window.Store && window.Store.isLoaded() && window.App && window.App._ready, { timeout: 15000 });
  await page.evaluate(() => window.App._ready);
}

async function selectService(page, serviceId) {
  await page.evaluate((id) => {
    const btn = document.querySelector('[data-agendar="' + id + '"]');
    btn.click();
  }, serviceId);
  await page.waitForFunction(() => !document.querySelector('[data-panel="2"]').hidden, { timeout: 5000 });
}

/* Navega até o mês do dia e clica nele (se estiver habilitado) */
async function clickDay(page, iso) {
  const ym = iso.slice(0, 7);
  for (let i = 0; i < 10; i++) {
    const res = await page.evaluate((targetYm, targetIso) => {
      const label = document.getElementById('cal-mes').textContent.trim();
      const dateBtn = document.querySelector('#cal-dias button[data-date="' + targetIso + '"]');
      if (dateBtn) return { found: true, disabled: dateBtn.disabled };
      const next = document.getElementById('cal-next');
      if (next.disabled) return { found: false, disabled: true };
      next.click();
      return { found: false, disabled: false, label: label };
    }, ym, iso);
    if (res.found) {
      if (res.disabled) return false;
      await page.click('#cal-dias button[data-date="' + iso + '"]');
      return true;
    }
    if (res.disabled) return false;
  }
  return false;
}

(async function main() {
  const server = createAppServer();
  let browser = null;
  let exitCode = 0;
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    console.log('E2E Studio Bella Unhas — ' + baseUrl);

    browser = await puppeteer.launch({
      executablePath: findBrowser(),
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars']
    });

    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    const dialogs = [];
    page.on('dialog', async (d) => {
      dialogs.push(d.message());
      await d.accept();
    });

    let booked = null; // { date, start, end, protocol, phone, name }
    let blockDate = null;

    await step('site carrega com os 7 serviços, agenda pública, SEO e contato sem placeholders', async () => {
      const resp = await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
      assert.equal(resp.status(), 200);
      await waitAgenda(page);
      const count = await page.$$eval('#lista-servicos .service-card', (els) => els.length);
      assert.equal(count, 7);
      const opts = await page.$$eval('#opcoes-servico .service-option', (els) => els.length);
      assert.equal(opts, 7);
      const title = await page.title();
      assert.match(title, /Studio Bella Unhas/);
      const hero = await page.$eval('#hero-proxima', (el) => el.textContent.trim());
      assert.ok(hero.length > 0 && !/Consulte/.test(hero), 'hero deveria mostrar o próximo horário: ' + hero);

      // SEO: meta tags de compartilhamento, dados estruturados e FAQ visível
      const seo = await page.evaluate(() => {
        const meta = (sel) => { const el = document.querySelector(sel); return el ? el.getAttribute('content') || '' : ''; };
        const canonical = document.querySelector('link[rel="canonical"]');
        let ld = null;
        try { ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); } catch (e) {}
        const graph = ld && Array.isArray(ld['@graph']) ? ld['@graph'] : [];
        const faqLd = graph.find((x) => x['@type'] === 'FAQPage') || { mainEntity: [] };
        return {
          ogTitle: meta('meta[property="og:title"]'),
          ogDescription: meta('meta[property="og:description"]'),
          ogImage: meta('meta[property="og:image"]'),
          ogUrl: meta('meta[property="og:url"]'),
          twitter: meta('meta[name="twitter:card"]'),
          robots: meta('meta[name="robots"]'),
          canonical: canonical ? canonical.getAttribute('href') : '',
          ldTypes: graph.map((x) => x['@type']),
          faqCount: document.querySelectorAll('#faq details.faq-item').length,
          faqQuestions: Array.from(document.querySelectorAll('#faq details summary')).map((s) => s.textContent.trim()),
          faqLdCount: (faqLd.mainEntity || []).length
        };
      });
      assert.ok(seo.ogTitle.includes('Studio Bella Unhas'));
      assert.ok(seo.ogDescription.length > 30);
      assert.equal(seo.ogImage, 'https://studio-bella-unhas-rose.vercel.app/img/og-cover.jpg');
      assert.equal(seo.ogUrl, 'https://studio-bella-unhas-rose.vercel.app/');
      assert.equal(seo.twitter, 'summary_large_image');
      assert.match(seo.robots, /index/);
      assert.equal(seo.canonical, 'https://studio-bella-unhas-rose.vercel.app/');
      assert.ok(seo.ldTypes.includes('NailSalon') && seo.ldTypes.includes('FAQPage'), 'JSON-LD deveria ter NailSalon e FAQPage');
      assert.equal(seo.faqCount, 6);
      assert.equal(seo.faqLdCount, seo.faqCount, 'FAQ estruturado deve espelhar as perguntas visíveis');
      assert.ok(seo.faqQuestions.some((q) => /agendamento online/i.test(q)));

      const robots = await fetch(baseUrl + '/robots.txt');
      assert.equal(robots.status, 200);
      assert.match(await robots.text(), /Sitemap: https:\/\/studio-bella-unhas-rose\.vercel\.app\/sitemap\.xml/);
      const sitemap = await fetch(baseUrl + '/sitemap.xml');
      assert.equal(sitemap.status, 200);
      assert.match(sitemap.headers.get('content-type') || '', /xml/);
      assert.match(await sitemap.text(), /<loc>https:\/\/studio-bella-unhas-rose\.vercel\.app\/<\/loc>/);
      const og = await fetch(baseUrl + '/img/og-cover.jpg');
      assert.equal(og.status, 200);
      assert.match(og.headers.get('content-type') || '', /image\/jpeg/);
      const ogBytes = Buffer.from(await og.arrayBuffer());
      assert.ok(ogBytes.length > 20000, 'og-cover.jpg deveria ser uma imagem real');

      // Enquanto WhatsApp/Instagram/endereço forem os de exemplo, o site não expõe links falsos
      const contact = await page.evaluate(() => ({
        waFloatHidden: document.querySelector('.whats-float').hidden,
        waCtaHidden: document.querySelector('#contato .btn-whats').hidden,
        waText: document.querySelector('[data-whatsapp-texto]').textContent.trim(),
        instaCtaHidden: document.querySelector('[data-instagram-cta]').hidden,
        instaText: document.querySelector('[data-instagram-link]:not([data-instagram-cta])').textContent.trim(),
        address: document.querySelector('[data-endereco]').textContent.trim(),
        placeholderLinks: document.querySelectorAll('a[href*="5511999999999"], a[href*="studiobellaunhas"]').length
      }));
      assert.equal(contact.waFloatHidden, true);
      assert.equal(contact.waCtaHidden, true);
      assert.equal(contact.waText, 'Em breve');
      assert.equal(contact.instaCtaHidden, true);
      assert.equal(contact.instaText, 'Em breve');
      assert.equal(contact.address, 'Em breve');
      assert.equal(contact.placeholderLinks, 0);
    });

    await step('agendamento completo pelo site (passos 1 a 4)', async () => {
      await selectService(page, 'manicure-classica');
      const monthLabel = await page.$eval('#cal-mes', (el) => el.textContent.trim());
      assert.match(monthLabel, /^[A-Za-zÀ-ÿ]+ de 20\d\d$/, 'mês do calendário não deveria sair em maiúsculas: ' + monthLabel);
      // primeiro dia habilitado do calendário
      const firstDate = await page.evaluate(() => {
        const btn = document.querySelector('#cal-dias button[data-date]:not([disabled])');
        return btn ? btn.getAttribute('data-date') : null;
      });
      assert.ok(firstDate, 'deveria existir ao menos um dia disponível no mês');
      await page.click('#cal-dias button[data-date="' + firstDate + '"]');
      await page.waitForSelector('#lista-horarios .slot[data-time]', { timeout: 5000 });
      const time = await page.$eval('#lista-horarios .slot[data-time]', (el) => el.getAttribute('data-time'));
      await page.click('#lista-horarios .slot[data-time="' + time + '"]');
      assert.equal(await page.$eval('#btn-continuar', (el) => el.disabled), false);
      await page.click('#btn-continuar');
      await page.waitForFunction(() => !document.querySelector('[data-panel="3"]').hidden);

      const phone = '(11) 98765-4321';
      const name = 'Cliente Teste E2E';
      await page.type('#cli-nome', name);
      await page.type('#cli-whats', phone);
      await page.type('#cli-email', 'e2e@example.com');
      await page.type('#cli-obs', 'Teste automatizado');
      await page.click('#cli-consent');
      assert.equal(await page.$eval('#btn-continuar', (el) => el.disabled), false);
      await page.click('#btn-continuar');

      await page.waitForFunction(() => !document.querySelector('[data-panel="4"]').hidden, { timeout: 10000 });
      const protocol = await page.$eval('#sucesso-detalhes .protocol', (el) => el.textContent.trim());
      assert.match(protocol, /^BL-[A-Z2-9]{6}$/);
      const details = await page.$eval('#sucesso-detalhes', (el) => el.textContent);
      const headline = await page.$eval('#sucesso-texto', (el) => el.textContent);
      assert.ok(headline.includes('Cliente'));
      assert.ok(details.includes('Manicure Clássica'));
      assert.ok(details.includes(protocol));
      const waBtn = await page.$eval('#btn-whats-confirmar', (el) => ({ hidden: el.hidden, href: el.getAttribute('href') }));
      assert.equal(waBtn.hidden, true, 'sem WhatsApp real configurado, o botão de confirmação não deve aparecer');
      assert.equal(waBtn.href, null);
      assert.ok(dialogs.length === 0);
      booked = { date: firstDate, start: time, end: null, protocol: protocol, phone: '11987654321', name: name };
    });

    await step('API pública mostra o horário ocupado sem expor dados da cliente', async () => {
      const pub = await api(baseUrl, 'GET');
      assert.equal(pub.status, 200);
      assert.equal(pub.data.ok, true);
      const slot = pub.data.busy.find((b) => b.date === booked.date && b.start === booked.start);
      assert.ok(slot, 'horário recém-agendado deveria estar ocupado');
      booked.end = slot.end;
      assert.equal(slot.end, '09:45');
      const raw = JSON.stringify(pub.data);
      assert.ok(!raw.includes('Cliente Teste E2E'));
      assert.ok(!raw.includes('98765'));
      assert.ok(!raw.includes('pinHash'));
      assert.ok(!raw.includes('secret'));
      assert.equal(raw.includes('"pin"'), false);
      // endpoints admin sem token são rejeitados
      const noAuth = await api(baseUrl, 'POST', { action: 'adminData' });
      assert.equal(noAuth.status, 401);
      assert.equal(noAuth.data.code, 'UNAUTHORIZED');
    });

    await step('concorrência: segunda tentativa no mesmo horário recebe 409 SLOT_TAKEN', async () => {
      const res = await api(baseUrl, 'POST', {
        action: 'book',
        payload: {
          serviceId: 'manicure-classica', date: booked.date, start: booked.start,
          clientName: 'Outra Cliente', clientPhone: '11912345678'
        }
      });
      assert.equal(res.status, 409);
      assert.equal(res.data.code, 'SLOT_TAKEN');
    });

    await step('outro aparelho já não vê o horário reservado (agenda compartilhada)', async () => {
      const ctx2 = await browser.createBrowserContext();
      const page2 = await ctx2.newPage();
      await page2.setViewport({ width: 1280, height: 900 });
      await page2.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
      await waitAgenda(page2);
      await selectService(page2, 'manicure-classica');
      const clicked = await clickDay(page2, booked.date);
      assert.ok(clicked, 'o dia ainda deveria ter outros horários livres');
      const hasSlot = await page2.$('#lista-horarios .slot[data-time="' + booked.start + '"]');
      assert.equal(hasSlot, null, 'horário reservado não deve aparecer para outra cliente');
      await page2.close();
      await ctx2.close();
    });

    await step('painel da profissional: PIN errado, login correto e agendamento visível', async () => {
      await page.evaluate(() => { document.getElementById('btn-admin').click(); });
      await page.waitForSelector('#admin-login', { visible: true });
      const loginText = await page.$eval('#admin-login', (el) => el.textContent);
      assert.equal(/PIN padrão/.test(loginText), false, 'a senha padrão não deve ser exibida na tela de login');
      await page.type('#admin-pin', '0000');
      await page.click('#admin-login button[type="submit"]');
      await page.waitForFunction(() => document.getElementById('erro-pin').textContent.includes('incorreto'), { timeout: 5000 });
      assert.equal(await page.$eval('#admin-app', (el) => el.hidden), true);

      await page.$eval('#admin-pin', (el) => { el.value = ''; });
      await page.type('#admin-pin', '1234');
      await page.click('#admin-login button[type="submit"]');
      await page.waitForFunction(() => !document.getElementById('admin-app').hidden && document.querySelectorAll('#admin-kpis .kpi').length >= 3, { timeout: 8000 });

      await page.$eval('#adm-data', (el, date) => {
        el.value = date;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, booked.date);
      await page.waitForFunction((name, protocol) => {
        const txt = document.getElementById('adm-agenda').textContent;
        return txt.includes(name) && txt.includes(protocol);
      }, { timeout: 5000 }, booked.name, booked.protocol);
      const txt = await page.$eval('#adm-agenda', (el) => el.textContent);
      assert.ok(txt.includes('Manicure Clássica'));
      const html = await page.$eval('#adm-agenda', (el) => el.innerHTML);
      assert.ok(!html.includes('e2e@example.com'), 'e-mail não precisa aparecer no card');

      // Aviso de configuração inicial: PIN padrão e dados de exemplo
      const setup = await page.$eval('#admin-setup', (el) => ({ hidden: el.hidden, text: el.textContent }));
      assert.equal(setup.hidden, false);
      assert.ok(setup.text.includes('PIN padrão 1234'), setup.text);
      assert.ok(setup.text.includes('WhatsApp de exemplo') && setup.text.includes('Instagram de exemplo') && setup.text.includes('endereço de exemplo'), setup.text);
      await page.click('#admin-setup [data-setup-config]');
      await page.waitForFunction(() => !document.querySelector('[data-tabpanel="config"]').hidden, { timeout: 3000 });
    });

    await step('painel: bloqueio e desbloqueio de horário refletem na agenda pública', async () => {
      blockDate = await page.evaluate(() => window.Store.addDays(window.Store.todayISO(), 15));
      await page.click('.admin-tab[data-tab="bloqueios"]');
      await page.waitForFunction(() => !document.querySelector('[data-tabpanel="bloqueios"]').hidden);
      await page.$eval('#bloq-data', (el, date) => { el.value = date; }, blockDate);
      await page.select('#bloq-inicio', '09:00');
      await page.select('#bloq-fim', '10:00');
      await page.type('#bloq-motivo', 'Compromisso E2E');
      await page.click('#form-bloqueio button[type="submit"]');
      await page.waitForFunction(() => {
        const chips = Array.from(document.querySelectorAll('#adm-bloqueios .block-chip'));
        return chips.some((c) => c.textContent.includes('Compromisso E2E'));
      }, { timeout: 8000 });

      let pub = (await api(baseUrl, 'GET')).data;
      assert.ok(pub.busy.some((b) => b.date === blockDate && b.start === '09:00' && b.end === '10:00'), 'bloqueio deveria estar no snapshot público');
      assert.ok(!JSON.stringify(pub).includes('Compromisso E2E'), 'motivo do bloqueio é privado');

      await page.evaluate(() => { document.querySelector('#adm-bloqueios [data-remover-bloqueio]').click(); });
      await page.waitForFunction(() => !document.querySelector('#adm-bloqueios [data-remover-bloqueio]'), { timeout: 8000 });
      pub = (await api(baseUrl, 'GET')).data;
      assert.ok(!pub.busy.some((b) => b.date === blockDate && b.start === '09:00'), 'bloqueio removido deveria sair do snapshot');
    });

    await step('painel: configuração salva reflete no site e "Restaurar padrão" desfaz', async () => {
      await page.click('.admin-tab[data-tab="config"]');
      await page.waitForFunction(() => !document.querySelector('[data-tabpanel="config"]').hidden);
      const pinField = await page.$eval('#cfg-pin', (el) => ({ type: el.type, value: el.value, placeholder: el.placeholder }));
      assert.equal(pinField.type, 'password');
      assert.equal(pinField.value, '');
      assert.match(pinField.placeholder, /em branco/i);

      await page.$eval('#cfg-insta', (el) => { el.value = ''; });
      await page.type('#cfg-insta', '@e2e_teste');
      await page.$eval('#cfg-whats', (el) => { el.value = ''; });
      await page.type('#cfg-whats', '5511987654321');
      await page.$eval('#cfg-endereco', (el) => { el.value = ''; });
      await page.type('#cfg-endereco', 'Rua E2E, 100 - Centro, São Paulo/SP');
      await page.click('#form-config button[type="submit"]');
      await page.waitForFunction(() => {
        const insta = document.querySelector('[data-instagram-link]:not([data-instagram-cta])');
        const float = document.querySelector('.whats-float');
        const addr = document.querySelector('[data-endereco]');
        return insta && insta.textContent.includes('@e2e_teste') &&
          float && !float.hidden && (float.getAttribute('href') || '').startsWith('https://wa.me/5511987654321') &&
          addr && addr.textContent === 'Rua E2E, 100 - Centro, São Paulo/SP';
      }, { timeout: 8000 });
      const afterSave = await page.evaluate(() => ({
        waCtaHidden: document.querySelector('#contato .btn-whats').hidden,
        instaCtaHidden: document.querySelector('[data-instagram-cta]').hidden,
        instaCtaHref: document.querySelector('[data-instagram-cta]').getAttribute('href'),
        setup: document.getElementById('admin-setup').textContent
      }));
      assert.equal(afterSave.waCtaHidden, false);
      assert.equal(afterSave.instaCtaHidden, false);
      assert.equal(afterSave.instaCtaHref, 'https://instagram.com/e2e_teste');
      assert.ok(afterSave.setup.includes('PIN padrão'), 'PIN padrão ainda deve ser lembrado');
      assert.equal(/exemplo/.test(afterSave.setup), false, 'campos já configurados não devem aparecer no aviso');
      let pub = (await api(baseUrl, 'GET')).data;
      assert.equal(pub.config.instagram, '@e2e_teste');
      assert.equal(pub.config.whatsapp, '5511987654321');
      assert.equal(pub.config.pin, undefined);

      await page.click('#cfg-restaurar');
      await page.waitForFunction(() => {
        const float = document.querySelector('.whats-float');
        const addr = document.querySelector('[data-endereco]');
        const setup = document.getElementById('admin-setup');
        return float && float.hidden && addr && addr.textContent === 'Em breve' &&
          setup && setup.textContent.includes('WhatsApp de exemplo');
      }, { timeout: 8000 });
      pub = (await api(baseUrl, 'GET')).data;
      assert.equal(pub.config.instagram, '@studiobellaunhas');
      assert.equal(pub.config.whatsapp, '5511999999999');
      assert.ok(dialogs.some((m) => /Restaurar as configura/.test(m)));
    });

    await step('cliente consulta e cancela em "Meus agendamentos"; horário é liberado', async () => {
      await page.evaluate(() => { window.App.closeAllModals(); });
      await page.evaluate(() => { document.getElementById('btn-abrir-meus').click(); });
      await page.waitForSelector('#modal-meus', { visible: true });
      await page.$eval('#busca-meus', (el) => { el.value = ''; });
      await page.type('#busca-meus', booked.phone);
      await page.click('#form-buscar-meus button[type="submit"]');
      await page.waitForSelector('#resultado-meus .my-card', { timeout: 8000 });
      const card = await page.$eval('#resultado-meus .my-card', (el) => el.textContent);
      assert.ok(card.includes(booked.protocol));
      assert.ok(card.includes('Agendado'));

      await page.click('#resultado-meus [data-cancelar]');
      await page.waitForFunction(() => {
        const card = document.querySelector('#resultado-meus .my-card');
        return card && card.classList.contains('is-canceled') && card.textContent.includes('Cancelado');
      }, { timeout: 8000 });
      assert.ok(dialogs.some((m) => /Cancelar o agendamento/.test(m)));

      const pub = (await api(baseUrl, 'GET')).data;
      assert.equal(pub.busy.some((b) => b.date === booked.date && b.start === booked.start), false, 'horário cancelado deveria estar livre');
      const again = (await api(baseUrl, 'POST', { action: 'find', query: booked.protocol })).data;
      assert.equal(again.appointments[0].status, 'cancelado');
    });

    await step('layout móvel (390px) sem rolagem horizontal e site funcional', async () => {
      const ctxM = await browser.createBrowserContext();
      const pm = await ctxM.newPage();
      await pm.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      const errs = [];
      pm.on('pageerror', (e) => errs.push(String(e)));
      await pm.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
      await waitAgenda(pm);
      const info = await pm.evaluate(() => ({
        inner: window.innerWidth,
        scroll: document.documentElement.scrollWidth,
        cards: document.querySelectorAll('#lista-servicos .service-card').length
      }));
      assert.equal(info.cards, 7);
      assert.ok(info.scroll <= info.inner + 1, 'scrollWidth ' + info.scroll + ' > innerWidth ' + info.inner);
      const mobileUi = await pm.evaluate(() => ({
        ctaDisplay: getComputedStyle(document.getElementById('mobile-cta')).display,
        faq: !!document.getElementById('faq'),
        whatsFloatHidden: document.querySelector('.whats-float').hidden
      }));
      assert.equal(mobileUi.ctaDisplay, 'flex', 'barra fixa de agendamento deveria aparecer no celular');
      assert.equal(mobileUi.faq, true);
      assert.equal(mobileUi.whatsFloatHidden, true);
      // ao chegar na seção de agendamento a barra some
      await pm.evaluate(() => document.getElementById('agendamento').scrollIntoView());
      await pm.waitForFunction(() => document.getElementById('mobile-cta').classList.contains('is-hidden'), { timeout: 3000 });
      // botão "Meus horários" da barra abre o modal
      await pm.evaluate(() => document.getElementById('mobile-cta').classList.remove('is-hidden'));
      await pm.click('#btn-mobile-meus');
      await pm.waitForSelector('#modal-meus', { visible: true });
      await pm.evaluate(() => window.App.closeAllModals());
      assert.deepEqual(errs, []);
      await pm.close();
      await ctxM.close();
    });

    await step('nenhum erro de JavaScript não tratado nas páginas testadas', async () => {
      assert.deepEqual(pageErrors, []);
    });

    console.log('');
    console.log('Resultado: ' + (results.length - failures) + '/' + results.length + ' verificações passaram.');
    if (failures) exitCode = 1;
  } catch (e) {
    console.error('Erro inesperado no E2E:', e);
    exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }
  process.exit(exitCode);
})();
