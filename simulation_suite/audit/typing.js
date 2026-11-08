// typing.js - type into every text box on every screen and sheet, the way a
// person would, and record whether the screen answered. Search is run against
// the two ways the real server can answer, since its AI step cannot run here.
const fs = require('fs'), path = require('path');
const H = require('./harness.js');
const START = [
  ['Saved', "showView('library')"], ['Ask', "AppState.queryMode='ask'; showView('query',{circleId:'c1'})"],
  ['Recommend', "AppState.queryMode='recommend'; showView('query',{circleId:'c1'})"], ['Circles', "showView('circles')"],
  ['A circle', "showView('circle-detail',{circleId:'c1'})"], ['Inbox', "showView('inbox')"], ['Profile', "showView('profile')"], ['Settings', "showView('settings')"],
  ['Save sheet', "showView('library'); openModal('add-rec')"], ['New circle sheet', "showView('circles'); openModal('add-circle')"],
  ['Add friend sheet', "showView('circle-detail',{circleId:'c1'}); openModal('add-member',{circleId:'c1'})"], ['Edit item sheet', "showView('library'); openModal('edit-rec',{recId:'r1'})"],
  ['New collection sheet', "showView('library'); openModal('collection-create')"], ['Reply sheet', "showView('history-detail',{queryId:'q1'}); openModal('reply',{respId:'x2',memberName:'May Shapiro'})"],
];
const probe = (el) => {
  const id = (el.id || '') + ' ' + (el.placeholder || '') + ' ' + (el.getAttribute('aria-label') || '');
  if (/search|find|filter/i.test(id)) return 'mas';
  if (/link|url|http/i.test(id)) return 'https://www.instagram.com/p/abc/';
  if (/phone|number|whatsapp/i.test(id)) return '0501234567';
  if (/mail/i.test(id)) return 'tal@example.com';
  if (/name|friend|who/i.test(id)) return 'Tom';
  return 'Where do we eat in Lecce';
};
(async () => {
  const browser = await H.launch();
  const out = [];
  for (const [name, go] of START) {
    const base = await H.openApp(browser, go);
    const boxes = await base.page.evaluate(() => [].map.call(document.querySelectorAll('#app input, #app textarea, #modal-root input, #modal-root textarea'), (el, i) => ({ el, i }))
      .filter(({ el }) => { const t = (el.type || 'text').toLowerCase(); const r = el.getBoundingClientRect(); return ['text', 'search', 'url', 'tel', 'email', 'textarea', ''].indexOf(t) > -1 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.disabled && !el.readOnly; })
      .map(({ el, i }) => ({ i, id: el.id || '', ph: (el.placeholder || el.getAttribute('aria-label') || '').slice(0, 40), tag: el.tagName.toLowerCase() })));
    await base.ctx.close();
    for (const b of boxes) {
      const run = await H.openApp(browser, go, { stub: (m, p) => p === '/functions/v1/search-library' ? { ids: [], items: [], reranked: true } : undefined });
      const { ctx, page, rec } = run;
      const text = await page.evaluate((i) => { const el = document.querySelectorAll('#app input, #app textarea, #modal-root input, #modal-root textarea')[i]; return el ? (function (el) { const id = (el.id || '') + ' ' + (el.placeholder || '') + ' ' + (el.getAttribute('aria-label') || ''); if (/search|find|filter/i.test(id)) return 'mas'; if (/link|url|http/i.test(id)) return 'https://www.instagram.com/p/abc/'; if (/phone|number|whatsapp/i.test(id)) return '0501234567'; if (/mail/i.test(id)) return 'tal@example.com'; if (/name|friend|who/i.test(id)) return 'Tom'; return 'Where do we eat in Lecce'; })(el) : null; }, b.i);
      const handle = await page.evaluateHandle((i) => document.querySelectorAll('#app input, #app textarea, #modal-root input, #modal-root textarea')[i], b.i);
      const hash = () => page.evaluate(() => { const s = document.body.innerHTML.replace(/\s+/g, ' '); let h = 0; for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) | 0; return h; });
      const h0 = await hash(); const nReq = rec.requests.length;
      let covered = '';
      try { await handle.asElement().click({ timeout: 2500 }); } catch (e) { covered = String(e.message).split('\n')[0].slice(0, 90); await handle.asElement().focus(); }
      await page.keyboard.type(text, { delay: 35 });
      await page.waitForTimeout(250);
      const h1 = await hash();
      await page.waitForTimeout(1300);
      const h2 = await hash();
      const value = await handle.asElement().evaluate((el) => el.value);
      const kept = value === text;
      const r = { screen: name, box: b.id || b.ph || b.tag, typed: text, kept, value: kept ? '' : value, respondedAtOnce: h1 !== h0, respondedLater: h2 !== h1, errors: rec.errors.slice(), covered,
        asked: rec.requests.slice(nReq).map((q) => q.m + ' ' + q.p.replace(/\?.*$/, '')).filter((x) => !/GET \/rest/.test(x)) };
      if (b.id === 'lib-search') {
        r.listAtOnce = null;
        r.list = await page.evaluate(() => ({ count: (document.getElementById('lib-count') || {}).innerText, names: [].map.call(document.querySelectorAll('#lib-results [class*="name"]'), (e) => e.innerText.trim()).slice(0, 5) }));
      }
      const flag = r.errors.length || !kept || covered;
      console.log((flag ? '!! ' : '   ') + (name + ' / ' + r.box).slice(0, 50).padEnd(50) + ' typed "' + text.slice(0, 22) + '"' + (kept ? '' : ' -> box holds "' + value + '"') + (r.errors.length ? ' ERROR ' + r.errors[0] : '') + (covered ? ' COVERED ' + covered : '') + (r.list ? ' -> ' + JSON.stringify(r.list) : '') + (r.asked.length ? ' asked ' + r.asked.join(',') : ''));
      out.push(r);
      await ctx.close();
    }
  }
  fs.writeFileSync(path.join(__dirname, 'results-typing.json'), JSON.stringify(out, null, 1));
  await browser.close();
  console.log('DONE');
})();
