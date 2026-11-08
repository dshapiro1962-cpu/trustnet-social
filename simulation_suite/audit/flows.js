// flows.js - whole tasks, start to finish, as a person does them. Each must
// SEND the right thing, SHOW the result, and leave a way out.
const fs = require('fs'), path = require('path');
const H = require('./harness.js');
const results = [];
const note = (flow, step, ok, detail) => { results.push({ flow, step, ok, detail }); console.log((ok ? '  ok    ' : '  FAIL  ') + flow + ': ' + step + (detail ? '   ' + String(detail).slice(0, 220) : '')); };
const ways = (page) => page.evaluate(() => {
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.1 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0; };
  const o = []; const bar = document.getElementById('mobile-tabbar'); if (vis(bar)) o.push('tab bar');
  [].forEach.call(document.querySelectorAll('.tn-back, [data-action="back"], [data-action="close-sheet"]'), (b) => { if (vis(b)) o.push('back'); });
  return o;
});
const sheetOpen = (page) => page.evaluate(() => !!document.querySelector('#modal-root .modal-overlay'));
const shot = (page, n) => page.screenshot({ path: path.join(__dirname, 'shots', 'flow_' + n + '.png') });
const writes = (rec, from) => rec.requests.slice(from).filter((q) => q.m !== 'GET');

(async () => {
  const browser = await H.launch();
  try {
    // 1 · File an unfiled item from Needs filing, then get back out of the tray
    {
      const F = 'Needs filing';
      const { ctx, page, rec } = await H.openApp(browser, "showView('library')");
      await page.locator('[data-action="toggle-lib-tray"]').click();
      await page.waitForTimeout(400);
      const opts = await page.evaluate(() => [].map.call(document.querySelectorAll('.triage-tray button, [class*="triage"] button'), (b) => ({ t: b.innerText.trim().replace(/\s+/g, ' '), a: b.getAttribute('data-action') })));
      note(F, 'the tray offers circles to file into', opts.length > 0, JSON.stringify(opts.slice(0, 6)));
      const n0 = rec.requests.length;
      const btn = page.locator('.triage-tray button, [class*="triage"] button').filter({ hasText: /^Family$/ }).first();
      if (await btn.count()) { await btn.click(); await page.waitForTimeout(800); }
      const w = writes(rec, n0);
      note(F, 'pressing Family files it (a write is sent)', w.length > 0, JSON.stringify(w.map((q) => q.m + ' ' + q.p.replace(/\?.*$/, '') + ' ' + JSON.stringify(q.body).slice(0, 80))));
      const left = await page.evaluate(() => { const t = document.getElementById('triage-tray'); return t ? t.innerText.replace(/\s+/g, ' ').slice(0, 120) : 'tray gone'; });
      note(F, 'the filed item leaves the tray', !/Mitzpe Ramon Inn[^·]*·[^]*Family/.test(left) || /1 saved/.test(left), left);
      const close = await page.evaluate(() => { const vis = (el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.right <= innerWidth + 1 && r.left >= -1 && r.top < innerHeight && r.bottom > 0; };
        // The tray is #triage-tray. This read [class*="triage"] until 8 Nov
        // and so never saw the tray's Done; it passed on the switch alone.
        const t = document.getElementById('triage-tray'); const inTray = t ? [].filter.call(t.querySelectorAll('button, [data-action]'), (b) => /close|done|×|✕|hide/i.test(b.innerText + (b.getAttribute('data-action') || '') + (b.getAttribute('aria-label') || ''))) : [];
        // .filter-chip: the tray's Done shares the action and comes first.
        const chip = document.querySelector('.filter-chip[data-action="toggle-lib-tray"]'); return { trayHasClose: inTray.length > 0, closeWhole: inTray.some(vis), chipFullyOnScreen: !!chip && vis(chip), chip: chip ? Math.round(chip.getBoundingClientRect().right) + ' of ' + innerWidth : 'none' }; });
      // The tray's OWN close is required: a long tray pushes the switch out of
      // sight (every-control-sim found that), so the switch is not enough.
      note(F, 'the tray has its own close, whole on screen', close.trayHasClose && close.closeWhole, JSON.stringify(close));
      note(F, 'the switch that opened it is whole on screen', close.chipFullyOnScreen, JSON.stringify(close));
      await shot(page, 'needs_filing_after');
      await ctx.close();
    }

    // 2 · Edit an item and save; 3 · delete an item
    {
      const F = 'Edit an item';
      const { ctx, page, rec } = await H.openApp(browser, "showView('rec-detail',{recId:'r1'})");
      const edit = page.locator('[data-modal="edit-rec"], [data-action*="edit"]').first();
      note(F, 'the item page has Edit', await edit.count() > 0);
      if (await edit.count()) {
        await edit.click(); await page.waitForTimeout(400);
        const note0 = page.locator('#er-note');
        if (await note0.count()) { await note0.fill('Ask for the terrace room, and the breakfast.'); }
        const n0 = rec.requests.length;
        const save = page.locator('#modal-root button').filter({ hasText: /^Save/ }).first();
        if (await save.count()) { await save.click(); await page.waitForTimeout(900); }
        const w = writes(rec, n0);
        note(F, 'Save sends the change', w.some((q) => /recommendations/.test(q.p) && JSON.stringify(q.body).indexOf('breakfast') > -1), JSON.stringify(w.map((q) => q.m + ' ' + q.p.replace(/\?.*$/, ''))));
        note(F, 'the sheet closes and the page shows the new note', !(await sheetOpen(page)) && /breakfast/.test(await page.evaluate(() => document.getElementById('app').innerText)));
        note(F, 'a way out after saving', (await ways(page)).length > 0, JSON.stringify(await ways(page)));
      }
      await ctx.close();
    }
    {
      const F = 'Delete an item';
      const { ctx, page, rec } = await H.openApp(browser, "showView('rec-detail',{recId:'r2'})");
      await page.evaluate(() => { window.__confirmYes = true; });
      const del = page.locator('#app [data-action*="delete"]').first();
      const viaMore = !(await del.count());
      note(F, 'Delete can be found on the item page' + (viaMore ? ' (not directly)' : ''), true, viaMore ? 'not on the page itself - looked inside Edit' : '');
      let target = del;
      if (viaMore) { const e = page.locator('[data-modal="edit-rec"], [data-action*="edit"]').first(); if (await e.count()) { await e.click(); await page.waitForTimeout(400); } target = page.locator('#modal-root [data-action*="delete"], #modal-root button').filter({ hasText: /Delete|Remove/ }).first(); }
      const n0 = rec.requests.length;
      if (await target.count()) { await target.click(); await page.waitForTimeout(900); }
      const w = writes(rec, n0);
      note(F, 'it asks first, then removes it from the server', await page.evaluate(() => window.__confirmed || 0) > 0 && w.some((q) => q.m === 'DELETE' || /delete/i.test(q.p)), JSON.stringify(w.map((q) => q.m + ' ' + q.p.replace(/\?.*$/, ''))));
      const where = await page.evaluate(() => ({ view: typeof AppState !== 'undefined' ? AppState.currentView : '', arte: /\bArte\b/.test(document.getElementById('app').innerText) }));
      note(F, 'you land somewhere sensible, and Arte is gone', where.view !== 'rec-detail' && !where.arte, JSON.stringify(where));
      note(F, 'a way out after deleting', (await ways(page)).length > 0, JSON.stringify(await ways(page)));
      await ctx.close();
    }

    // 4 · New circle, then a friend into it
    {
      const F = 'New circle + a friend';
      const { ctx, page, rec } = await H.openApp(browser, "showView('circles'); openModal('add-circle')");
      await page.locator('#nc-name').fill('Ski');
      const n0 = rec.requests.length;
      await page.locator('#modal-root button').filter({ hasText: /Create circle/ }).first().click();
      await page.waitForTimeout(900);
      const w = writes(rec, n0);
      note(F, 'Create circle sends it', w.some((q) => /circles/.test(q.p)), JSON.stringify(w.map((q) => q.m + ' ' + q.p.replace(/\?.*$/, ''))));
      const next = await page.evaluate(() => ({ sheet: ((document.querySelector('#modal-root .modal-overlay') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 80) }));
      note(F, 'the same sheet goes straight on to Add friends', /friend/i.test(next.sheet), next.sheet);
      if (await page.locator('#nm-name').count()) {
        await page.locator('#nm-name').fill('Noa Levi');
        await page.locator('#nm-phone').fill('0521234567');
        const n1 = rec.requests.length;
        await page.locator('#modal-root button').filter({ hasText: /^Add/ }).first().click();
        await page.waitForTimeout(900);
        const w2 = writes(rec, n1);
        note(F, 'Add sends the friend', w2.some((q) => /members/.test(q.p)), JSON.stringify(w2.map((q) => q.m + ' ' + q.p.replace(/\?.*$/, ''))));
        const done = page.locator('#modal-root button').filter({ hasText: /Done|Finish|Close|Cancel/ }).first();
        note(F, 'the sheet stays open for the next friend, with a way to finish', await sheetOpen(page) && await done.count() > 0);
        if (await done.count()) { await done.click(); await page.waitForTimeout(500); }
        note(F, 'after finishing: the circle is on screen and there is a way out', /Ski/.test(await page.evaluate(() => document.getElementById('app').innerText)) && (await ways(page)).length > 0, JSON.stringify(await ways(page)));
      }
      await shot(page, 'new_circle_after');
      await ctx.close();
    }

    // 5 · A new list (collection)
    {
      const F = 'New list';
      const { ctx, page, rec } = await H.openApp(browser, "AppState.libMoreOpen=true; showView('library'); openModal('collection-create')");
      await page.locator('#coll-title').fill('Negev weekend');
      const picks = page.locator('#modal-root input[type="checkbox"], #modal-root [data-action*="coll-pick"], #modal-root .coll-pick');
      const nPick = await picks.count();
      note(F, 'the sheet lets you choose items', nPick > 0, nPick + ' to choose from');
      if (nPick) await picks.first().click({ force: true });
      const n0 = rec.requests.length;
      await page.locator('#modal-root button').filter({ hasText: /Create|Save/ }).first().click();
      await page.waitForTimeout(900);
      const w = writes(rec, n0);
      note(F, 'Create sends the list and its items', w.some((q) => /collections/.test(q.p)), JSON.stringify(w.map((q) => q.m + ' ' + q.p.replace(/\?.*$/, ''))));
      note(F, 'the new list shows, with a way out', /Negev weekend/.test(await page.evaluate(() => document.body.innerText)) && (await ways(page)).length > 0, JSON.stringify(await ways(page)));
      await ctx.close();
    }

    // 6 · Profile: change your name
    {
      const F = 'Profile';
      const { ctx, page, rec } = await H.openApp(browser, "showView('profile')");
      const name = page.locator('#p-name');
      if (await name.count()) { await name.fill('Dan S.'); }
      const n0 = rec.requests.length;
      const save = page.locator('#app button').filter({ hasText: /^Save/ }).first();
      note(F, 'there is a Save', await save.count() > 0);
      if (await save.count()) { await save.click(); await page.waitForTimeout(900); }
      const w = writes(rec, n0);
      note(F, 'Save sends the new name', w.some((q) => /users|profile/.test(q.p) && JSON.stringify(q.body).indexOf('Dan S.') > -1), JSON.stringify(w.map((q) => q.m + ' ' + q.p.replace(/\?.*$/, ''))));
      note(F, 'a way out of Profile', (await ways(page)).length > 0, JSON.stringify(await ways(page)));
      await ctx.close();
    }
  } catch (e) { note('run', 'finished', false, e && e.stack ? e.stack.split('\n').slice(0, 2).join(' ') : e); }
  fs.writeFileSync(path.join(__dirname, 'results-flows.json'), JSON.stringify(results, null, 1));
  await browser.close();
})();
