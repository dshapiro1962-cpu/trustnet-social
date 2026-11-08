// walk.js - press every control on every screen, one at a time, each on a
// freshly opened app, and record what happened.
//   node walk.js views   -> results-views.json
//   node walk.js modals  -> results-modals.json
//   ONLY=library,inbox node walk.js views   (a subset)
const fs = require('fs'), path = require('path');
const H = require('./harness.js');
const which = process.argv[2] || 'views';

const VIEWS = [
  ['Home', "showView('home')"],
  ['Home, first visit', "showView('home')", { empty: true }],
  ['Ask', "AppState.queryMode='ask'; showView('query',{circleId:'c1'})"],
  ['Recommend', "AppState.queryMode='recommend'; showView('query',{circleId:'c1'})"],
  ['Saved', "showView('library')"],
  ['Saved, Needs filing open', "AppState.libTrayOpen=true; showView('library')"],
  ['Saved, More open', "AppState.libMoreOpen=true; showView('library')"],
  ['An item', "showView('rec-detail',{recId:'r1'})"],
  ['Inbox', "showView('inbox')"],
  ['Circles', "showView('circles')"],
  ['A circle', "showView('circle-detail',{circleId:'c1'})"],
  ['My questions', "showView('history')"],
  ['A question', "showView('history-detail',{queryId:'q1'})"],
  ['Answered', "showView('answered')"],
  ['Profile', "showView('profile')"],
  ['Settings', "showView('settings')"],
  ['Taste match', "showView('taste-match')"],
  ['The menu', "showView('home'); document.getElementById('topbar-menu').click()"],
];
const M = (name, params, over) => [name + ' (sheet)', "showView('" + (over || 'home') + "'); openModal('" + name + "'," + JSON.stringify(params || {}) + ")"];
const MODALS = [
  M('fab-menu'), M('add-circle', {}, 'circles'), M('add-member', { circleId: 'c1' }, 'circle-detail'), M('add-rec', {}, 'library'),
  M('reply', { respId: 'x2', memberName: 'May Shapiro' }, 'history-detail'), M('interests', { circleId: 'c1' }, 'circle-detail'),
  M('invite', { circleId: 'c1', circleName: 'Travel' }, 'circle-detail'), M('circle-link'), M('fix-category', { canId: 'k1' }, 'library'),
  M('resolve-query', { queryId: 'q1' }, 'history-detail'), M('sheet-send', { topic: 'Puglia' }, 'library'), M('home-screen'),
  M('circle-more', { circleId: 'c1' }, 'circle-detail'), M('collection-create', {}, 'library'), M('collection-send', { token: 'tokA', title: 'Best of Puglia' }, 'library'),
  M('chat-import', {}, 'library'), M('edit-rec', { recId: 'r1' }, 'library'), M('share-rec', { recId: 'r1' }, 'library'),
  M('edit-circle', { circleId: 'c1' }, 'circle-detail'), M('edit-collection', { collId: 'col1' }, 'library'),
];
// circle-detail / history-detail over-views need their params: patch them in
const fixOver = (go) => go.replace("showView('circle-detail')", "showView('circle-detail',{circleId:'c1'})").replace("showView('history-detail')", "showView('history-detail',{queryId:'q1'})");
let START = (which === 'modals' ? MODALS : VIEWS).map((s) => [s[0], fixOver(s[1]), s[2]]);
if (process.env.ONLY) START = START.filter((s) => process.env.ONLY.split(',').some((o) => s[0].toLowerCase().indexOf(o.toLowerCase()) === 0));

const CONTROLS = 'button, a[href], [data-action], [role="button"], select, input[type="checkbox"], input[type="radio"], input[type="file"]';
// Everything a person can press, in document order, with how to find it again.
const listControls = (page) => page.evaluate((SEL) => {
  const vis = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05 && r.width > 0 && r.height > 0; };
  const roots = [document.getElementById('app'), document.getElementById('modal-root'), document.getElementById('tn-menu')].filter(Boolean);
  const all = [];
  roots.forEach((root) => [].forEach.call(root.querySelectorAll(SEL), (el) => { if (all.indexOf(el) < 0 && !el.closest('[hidden]')) all.push(el); }));
  // a control inside another control is pressed through its parent
  return all.map((el, i) => ({ el, i })).filter(({ el }) => vis(el) && !all.some((o) => o !== el && o.contains(el) && o.matches('button, a[href]')))
    .map(({ el, i }) => { const r = el.getBoundingClientRect();
      return { i, tag: el.tagName.toLowerCase(), text: (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 50),
        action: el.getAttribute('data-action') || '', modal: el.getAttribute('data-modal') || '', view: el.getAttribute('data-view') || '', href: el.getAttribute('href') || '', target: el.getAttribute('target') || '', type: el.getAttribute('type') || '',
        rect: { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) },
        clipped: r.right > innerWidth + 1 || r.left < -1, below: r.top > innerHeight, current: el.classList.contains('on') || el.classList.contains('active') || el.getAttribute('aria-pressed') === 'true' || el.hasAttribute('aria-current') }; });
}, CONTROLS);
// Find control number i again on a fresh page (the same list, the same order).
const pick = (page, i) => page.evaluateHandle(({ SEL, i }) => {
  const roots = [document.getElementById('app'), document.getElementById('modal-root'), document.getElementById('tn-menu')].filter(Boolean);
  const all = [];
  roots.forEach((root) => [].forEach.call(root.querySelectorAll(SEL), (el) => { if (all.indexOf(el) < 0 && !el.closest('[hidden]')) all.push(el); }));
  return all[i] || null;
}, { SEL: CONTROLS, i });
const snap = (page) => page.evaluate(() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  const modalEl = document.querySelector('#modal-root .modal-overlay');
  const menu = document.getElementById('tn-menu');
  const body = document.body.innerHTML.replace(/\s+/g, ' ');
  let h = 0; for (let k = 0; k < body.length; k++) h = (h * 31 + body.charCodeAt(k)) | 0;
  const toast = [].map.call(document.querySelectorAll('.toast, #toast, .tn-toast'), (t) => t.innerText.trim()).filter(Boolean).join(' / ');
  return { url: location.pathname + location.search, view: (typeof AppState !== 'undefined' && AppState.currentView) || '', title: ((document.querySelector('#main .topbar-title') || {}).innerText || '').trim(),
    modal: vis(modalEl) ? ((modalEl.querySelector('.modal-title, h2, h3, .tn-sheet-h') || {}).innerText || 'a sheet').trim().slice(0, 40) : '',
    menu: !!menu && !menu.hidden, hash: h, toast, opened: window.__opened || [], confirmed: window.__confirmed || 0 };
});
// Ways out of what is on screen now.
const waysOut = (page) => page.evaluate(() => {
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const out = [];
  const modal = document.querySelector('#modal-root .modal-overlay');
  if (modal && vis(modal)) {
    [].forEach.call(modal.querySelectorAll('button, a, [data-action]'), (b) => { const t = (b.innerText || b.getAttribute('aria-label') || '').trim();
      if (vis(b) && (/close-modal|close/.test(b.getAttribute('data-action') || '') || /^(×|✕|x|cancel|close|done|not now|back|skip|no thanks|later|‹|←)/i.test(t) || /close/i.test(b.className))) out.push('sheet: ' + (t || b.getAttribute('data-action')).slice(0, 20)); });
    return { modal: true, out };
  }
  const menu = document.getElementById('tn-menu');
  if (menu && !menu.hidden) { [].forEach.call(menu.querySelectorAll('button, a, [data-action]'), (b) => { if (vis(b) && /close/.test((b.getAttribute('data-action') || '') + b.className + (b.getAttribute('aria-label') || ''))) out.push('menu close'); }); return { menu: true, out }; }
  const bar = document.getElementById('mobile-tabbar');
  if (vis(bar) && parseFloat(getComputedStyle(bar).opacity) > 0.1) out.push('tab bar');
  [].forEach.call(document.querySelectorAll('.tn-back, [data-action="back"], [data-action="close-sheet"], .tn-sheet-x'), (b) => { if (vis(b)) out.push((b.getAttribute('data-action') || 'back')); });
  return { out };
});

(async () => {
  const browser = await H.launch();
  const results = [];
  const shotDir = path.join(__dirname, 'shots'); if (!fs.existsSync(shotDir)) fs.mkdirSync(shotDir);
  for (const [name, go, seedOpts] of START) {
    const base = await H.openApp(browser, go, { seed: seedOpts });
    const controls = await listControls(base.page);
    const baseErrors = base.rec.errors.slice();
    await base.page.screenshot({ path: path.join(shotDir, name.replace(/[^a-z0-9]+/gi, '_') + '.png') });
    await base.ctx.close();
    console.log('\n== ' + name + ': ' + controls.length + ' controls' + (baseErrors.length ? '  ERRORS ON OPEN: ' + baseErrors.join(' | ') : ''));
    const screen = { screen: name, go, openErrors: baseErrors, controls: [] };
    for (const c of controls) {
      if (c.tag === 'select' || c.type === 'file') { screen.controls.push(Object.assign({}, c, { result: 'skipped (' + (c.tag === 'select' ? 'a menu' : 'file picker') + ')' })); continue; }
      const run = await H.openApp(browser, go, { seed: seedOpts });
      const { ctx, page, rec } = run;
      const el = await pick(page, c.i);
      const r = Object.assign({}, c);
      if (!el || !(await el.asElement())) { r.result = 'NOT FOUND AGAIN'; screen.controls.push(r); await ctx.close(); continue; }
      const before = await snap(page);
      const nReq = rec.requests.length, nErr = rec.errors.length;
      const popups = []; ctx.on('page', (p) => popups.push(p));
      try { await el.asElement().scrollIntoViewIfNeeded({ timeout: 2000 }); } catch (e) {}
      try { await el.asElement().click({ timeout: 2500 }); }
      catch (e) {
        const m = String(e.message || e);
        r.covered = /intercepts pointer events/.test(m) ? (m.match(/<([a-z]+)[^>]*?(class="[^"]*"|id="[^"]*")?/i) || [''])[0].slice(0, 80) : m.split('\n')[0].slice(0, 80);
        try { await el.asElement().evaluate((x) => x.click()); } catch (e2) {}
      }
      await page.waitForTimeout(900);
      let after = null; try { after = await snap(page); } catch (e) { after = { url: 'navigated (page gone)', hash: 0 }; }
      r.errors = rec.errors.slice(nErr);
      r.writes = rec.requests.slice(nReq).filter((q) => q.m !== 'GET').map((q) => q.m + ' ' + q.p.replace(/\?.*$/, ''));
      r.reads = rec.requests.slice(nReq).filter((q) => q.m === 'GET').length;
      r.before = { view: before.view, title: before.title, modal: before.modal, url: before.url, menu: before.menu };
      r.after = { view: after.view, title: after.title, modal: after.modal, url: after.url, menu: after.menu, toast: after.toast };
      r.newWindow = popups.map((p) => p.url()).concat((after.opened || []).slice((before.opened || []).length));
      r.asked = (after.confirmed || 0) > (before.confirmed || 0);
      r.changed = after.hash !== before.hash;
      if (after.url === before.url && !/navigated/.test(after.url)) { try { r.ways = await waysOut(page); } catch (e) {} }
      // what kind of thing happened
      const k = [];
      if (r.errors.length) k.push('ERROR');
      if (r.covered) k.push('COVERED');
      if (r.newWindow.length) k.push('NEW WINDOW');
      if (after.url !== before.url) k.push('WENT TO ' + after.url);
      if (after.modal && after.modal !== before.modal) k.push('opened sheet "' + after.modal + '"');
      if (before.modal && !after.modal) k.push('closed the sheet');
      if (after.menu && !before.menu) k.push('opened the menu');
      if (before.menu && !after.menu) k.push('closed the menu');
      if (after.view !== before.view || after.title !== before.title) k.push('screen: ' + (after.title || after.view));
      if (r.asked) k.push('asked to confirm');
      if (r.writes.length) k.push('sent ' + r.writes.length);
      if (after.toast) k.push('said "' + after.toast.slice(0, 50) + '"');
      if (!k.length) k.push(r.changed ? 'changed in place' : (c.current ? 'already selected' : 'NOTHING HAPPENED'));
      if (c.clipped) r.result_clip = true;
      if (/toggle-/.test(c.action) || /changed in place/.test(k.join(' '))) { try { r.toggleAfter = await page.evaluate((a) => { if (!a) return null; const e = document.querySelector('[data-action="' + a + '"]'); if (!e) return 'gone'; const b = e.getBoundingClientRect(); return { visible: b.height > 0 && b.bottom > 0 && b.top < innerHeight, clipped: b.right > innerWidth + 1 || b.left < -1, text: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30) }; }, c.action); } catch (e) {} }
      r.result = k.join('; ') + (c.clipped ? '  ** CUT OFF AT THE SCREEN EDGE **' : '') + (r.toggleAfter && r.toggleAfter !== 'gone' && /toggle-/.test(c.action) && (r.toggleAfter.clipped || !r.toggleAfter.visible) ? '  ** ITS OFF-SWITCH IS ' + (r.toggleAfter.clipped ? 'CUT OFF' : 'OFF SCREEN') + ' **' : '');
      // stuck? a sheet with no way out, or a screen with no way back
      if (r.ways && !r.ways.out.length) r.result += '  ** NO WAY OUT ON SCREEN **';
      const flag = /ERROR|COVERED|NEW WINDOW|NOTHING|NO WAY OUT|CUT OFF|OFF SCREEN/.test(r.result);
      if (flag) { try { await page.screenshot({ path: path.join(shotDir, name.replace(/[^a-z0-9]+/gi, '_') + '__' + c.i + '.png') }); } catch (e) {} }
      console.log('  ' + (flag ? '!! ' : '   ') + ('[' + c.i + '] ' + (c.text || c.action || c.tag)).slice(0, 48).padEnd(48) + ' -> ' + r.result.slice(0, 150));
      screen.controls.push(r);
      await ctx.close();
    }
    results.push(screen);
    fs.writeFileSync(path.join(__dirname, 'results-' + which + (process.env.ONLY ? '-' + process.env.ONLY.replace(/[^a-z0-9]+/gi, '_') : '') + '.json'), JSON.stringify(results, null, 1));
  }
  await browser.close();
  console.log('\nDONE');
})();
