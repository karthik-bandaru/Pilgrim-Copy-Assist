// Copy-assist: the on-page bar that makes filling the TTD form fast,
// while YOU do every entry (the TTD site only accepts real typing,
// pasting and clicking).
//
//   Option+V  -> (Alt+V on Windows/Ubuntu) jump to the next empty box, highlight it and copy its
//                value to the clipboard
//   Cmd+V     -> you paste. The bar notices and jumps to the next box
//                by itself, with the next value already copied.
//   Age       -> TTD blocks pasting here, so the bar says "type 45";
//                you type it and it moves on by itself.
//   Dropdowns -> the bar highlights the box and says what to choose;
//                you click it, the right option lights up green, you
//                pick it. It then moves on by itself.
//   At the end it checks every box against your saved details and clears
//   the clipboard (so no Aadhaar number is left in it).
//
// It never types into the form, never clicks Continue, never touches the
// CAPTCHA. The bar shows names only; ID numbers are masked.
//
// Needs (loaded before this file): lib/keys.js, lib/storage.js, mappings/ttd-form.js,
// content/form-finder.js.

(() => {
  'use strict';
  if (window.__ttdCopyAssistLoaded) return;
  window.__ttdCopyAssistLoaded = true;

  const form = window.__ttdForm;
  const COLLAPSED_KEY = 'ttdBarCollapsed';
  const CLIPBOARD_CLEAR_MS = 60000;

  let data = null;            // saved profiles + general details
  let selected = new Set();   // ticked profile ids (from the popup)
  let learned = {};           // fields taught by the user
  let collapsed = false;
  let teach = null;           // null | 'choose' | { key, label }
  let current = null;         // the step being worked on
  let status = null;          // { tone: 'go'|'ok'|'bad', text }
  let watchTimer = null;      // watches a dropdown until something is picked
  let clearTimer = null;      // wipes the clipboard after a while

  let side = 'right';         // which bottom corner the bar sits in
  let host = null;            // our bar on the page
  let root = null;            // its sealed (shadow) inside
  let ring = null;            // highlight around the current box
  let optRing = null;         // green highlight around the option to pick

  // ---------- data ----------

  async function loadData() {
    data = await TTDStorage.load();
    const ids = new Set(data.profiles.map((p) => p.id));
    selected = new Set((await TTDStorage.loadSelection()).filter((id) => ids.has(id)));
    const saved = await chrome.storage.local.get(COLLAPSED_KEY);
    collapsed = Boolean(saved[COLLAPSED_KEY]);
    learned = await TTDStorage.loadLearned();
    form.setLearned(learned);
  }

  // Who goes in which row: the ticked pilgrims (in Profiles order), or if
  // none are ticked, Person 1, 2, ... for as many rows as the page has.
  function people() {
    const ticked = data.profiles.filter((p) => selected.has(p.id));
    if (ticked.length) return { list: ticked, ticked: true };
    return { list: data.profiles.slice(0, form.findRows().length), ticked: false };
  }

  const maskIfId = (step) => (step.key === 'idNumber' ? '••••' + step.value.slice(-4) : step.value);

  // ---------- clipboard ----------

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      // Fallback: copy from a hidden box inside our own bar.
      const t = document.createElement('textarea');
      t.value = text;
      t.style.cssText = 'position:fixed;opacity:0;';
      root.append(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    }
  }

  function scheduleClipboardClear() {
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => copy(''), CLIPBOARD_CLEAR_MS);
  }

  // ---------- highlight ring ----------

  function showRing(box) {
    if (!ring) {
      ring = document.createElement('div');
      ring.id = 'pilgrim-copy-assist-ring';
      document.documentElement.append(ring);
    }
    ring.style.cssText = 'all:initial;position:fixed;pointer-events:none;z-index:2147483646;'
      + 'border:3px solid rgb(102,51,153);border-radius:8px;box-shadow:0 0 0 4px rgba(102,51,153,0.25);';
    ring.dataset.on = '1';
    ring._box = box;
    placeRing();
  }

  function placeRing() {
    if (!ring || ring.dataset.on !== '1' || !ring._box || !ring._box.isConnected) {
      if (ring) ring.style.display = 'none';
      return;
    }
    const r = ring._box.getBoundingClientRect();
    ring.style.display = 'block';
    ring.style.left = `${r.left - 5}px`;
    ring.style.top = `${r.top - 5}px`;
    ring.style.width = `${r.width + 4}px`;
    ring.style.height = `${r.height + 4}px`;
  }

  function hideRing() {
    if (ring) { ring.dataset.on = ''; ring.style.display = 'none'; }
    hideOptionRing();
  }

  // ---------- green highlight on the right dropdown option ----------
  // When you open a dropdown, find the option you should pick (e.g. "Male")
  // close to the box and outline it, so your eye goes straight to it.
  // It only draws an outline: you still click the option yourself.

  function findOption(step) {
    const wanted = step.accepted.map(form.util.norm);
    const from = step.box.getBoundingClientRect();
    let best = null;
    let bestDist = 600; // pixels: ignore matching text far from the box
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!wanted.includes(form.util.norm(t.nodeValue))) continue;
      const el = t.parentElement;
      if (!el || host?.contains(el) || !form.util.isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      const dist = Math.hypot(r.left - from.left, r.top - from.bottom);
      if (dist < bestDist) { best = el; bestDist = dist; }
    }
    return best;
  }

  function showOptionRing(el) {
    if (!optRing) {
      optRing = document.createElement('div');
      optRing.id = 'pilgrim-copy-assist-option-ring';
      document.documentElement.append(optRing);
    }
    const r = el.getBoundingClientRect();
    optRing.style.cssText = 'all:initial;position:fixed;pointer-events:none;z-index:2147483646;'
      + 'border:3px solid #2e7d32;border-radius:6px;background:rgba(46,125,50,0.12);'
      + `left:${r.left - 4}px;top:${r.top - 3}px;width:${r.width + 2}px;height:${r.height}px;`;
  }

  function hideOptionRing() {
    if (optRing) optRing.style.display = 'none';
  }

  // ---------- keep the bar out of the way ----------
  // If the bar covers the box you're filling, or a Continue button, it
  // moves to the other bottom corner.

  function applySide() {
    if (!host) return;
    host.style.left = side === 'left' ? '16px' : '';
    host.style.right = side === 'right' ? '16px' : '';
  }

  function covers(target) {
    if (!host || !target || !target.isConnected || host.style.display === 'none') return false;
    const a = host.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
  }

  function continueButtons() {
    return [...document.querySelectorAll('button, [role="button"], input[type="submit"]')]
      .filter((b) => /continue|proceed|submit|pay/i.test(b.textContent || b.value || '') && form.util.isVisible(b));
  }

  function keepOutOfTheWay() {
    const targets = [...continueButtons(), current && current.box].filter(Boolean);
    if (!targets.some(covers)) return;
    side = side === 'left' ? 'right' : 'left';
    applySide();
    if (targets.some(covers)) { // covers something on both sides: prefer the right
      side = 'right';
      applySide();
    }
  }

  let scrollFrame = 0;
  window.addEventListener('scroll', () => {
    placeRing();
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(keepOutOfTheWay);
  }, true);
  window.addEventListener('resize', () => { placeRing(); keepOutOfTheWay(); });

  // ---------- the main job: go to the next box ----------

  const isEmpty = (step) => step.box && !step.box.value.trim();

  async function next() {
    clearInterval(watchTimer);
    if (!data || !data.profiles.length) {
      status = { tone: 'bad', text: 'No pilgrims saved. Click the ⚡ toolbar icon → Manage profiles.' };
      return render();
    }
    const who = people();
    const { list } = form.steps(who.list, data.general);
    if (!list.length) {
      status = { tone: 'bad', text: 'No pilgrim rows found on this page.' };
      return render();
    }

    const step = list.find((s) => s.box && isEmpty(s) && s.value !== '');
    if (!step) return finish(list);

    current = step;
    step.box.scrollIntoView({ block: 'center' });

    if (step.dropdown) {
      // We can't open TTD's dropdowns for you; you click them.
      step.box.focus({ preventScroll: true });
      showRing(step.box);
      status = { tone: 'go', text: `${step.where} · ${step.label}: click the box, pick the green “${step.value}”` };
      watchDropdown(step);
    } else if (step.typeIt) {
      // The site blocks pasting here (TTD's Age box), so you type it.
      step.box.focus({ preventScroll: true });
      showRing(step.box);
      status = { tone: 'go', text: `${step.where} · ${step.label}: type ${step.value}` };
    } else if (step.box.disabled) {
      // ID number stays locked until the ID type is chosen.
      const before = list[list.indexOf(step) - 1];
      if (before && before.box) { before.box.focus({ preventScroll: true }); showRing(before.box); }
      status = { tone: 'bad', text: `${step.where}: choose the Photo ID Proof first — the number box is locked until then.` };
      if (before) watchDropdown(before);
    } else {
      await copy(step.value);
      scheduleClipboardClear();
      step.box.focus({ preventScroll: true });
      showRing(step.box);
      status = { tone: 'go', text: `${step.where} · ${step.label}: “${maskIfId(step)}” copied → press ${TTDKeys.paste}` };
    }
    render();
    keepOutOfTheWay();
  }

  // While a dropdown is the current step, check every 100 ms whether
  // something was picked; then move on by itself.
  function watchDropdown(step) {
    clearInterval(watchTimer);
    watchTimer = setInterval(() => {
      if (!step.box || !step.box.isConnected) { clearInterval(watchTimer); hideOptionRing(); return; }
      if (step.box.value.trim()) {
        clearInterval(watchTimer);
        hideOptionRing();
        setTimeout(next, 60);
        return;
      }
      const option = step.dropdown && findOption(step);
      if (option) showOptionRing(option); else hideOptionRing();
    }, 100);
  }

  // After you paste (or finish typing) the right value into the highlighted
  // box, move on by itself.
  document.addEventListener('input', (e) => {
    if (!current || current.dropdown || e.target !== current.box || !e.isTrusted) return;
    if (form.matches(current)) setTimeout(next, 40);
  }, true);

  // Everything filled: check it all and clear the clipboard.
  function finish(list) {
    current = null;
    clearInterval(watchTimer);
    hideRing();
    clearTimeout(clearTimer);
    copy('');
    const wrong = list.filter((s) => s.box && s.value && !form.matches(s));
    const missing = list.filter((s) => !s.box);
    const unsaved = list.filter((s) => s.box && !s.value && !s.box.value.trim());
    if (!wrong.length && !missing.length && !unsaved.length) {
      status = { tone: 'ok', text: '✓ All boxes match your saved details. Clipboard cleared. Check the page, then press Continue yourself.' };
    } else {
      const parts = [
        ...wrong.map((s) => `${s.where} ${s.label} is “${s.key === 'idNumber' ? '••••' + s.box.value.slice(-4) : s.box.value}”, expected “${maskIfId(s)}”`),
        ...missing.map((s) => `${s.where} ${s.label}: box not found (use Teach)`),
        ...unsaved.map((s) => `${s.where} ${s.label}: not saved in your profiles — type it yourself`),
      ];
      status = { tone: 'bad', text: '⚠ Please check: ' + parts.join('; ') };
    }
    render();
    keepOutOfTheWay();
  }

  function progress() {
    if (!data) return '';
    const { list } = form.steps(people().list, data.general);
    if (!list.length) return '';
    const filled = list.filter((s) => s.box && s.box.value.trim()).length;
    return `${filled} of ${list.length} boxes filled`;
  }

  // ---------- teach mode ----------
  // 1. Click "Teach", pick a detail (e.g. Age).
  // 2. Click that box on the page (row 1 for pilgrim details).
  // 3. We remember a stable way to find it: its name="", label="",
  //    placeholder or aria-label. Nothing typed in it is stored.

  const TEACHABLE = [
    ...['name', 'age', 'gender', 'idType', 'idNumber'].map((k) => `pilgrim.${k}`),
    ...['email', 'city', 'state', 'country', 'pincode'].map((k) => `general.${k}`),
  ];
  const teachLabel = (key) => form.LABELS[key.split('.')[1]];

  function selectorFor(box) {
    const tag = box.tagName.toLowerCase();
    const q = (v) => '"' + String(v).replace(/["\\]/g, '\\$&') + '"';
    for (const attr of ['name', 'label', 'placeholder', 'aria-label']) {
      const v = box.getAttribute(attr);
      if (v) return `${tag}[${attr}=${q(v)}]`;
    }
    return null;
  }

  function onTeachClick(e) {
    if (!teach || teach === 'choose') return;
    if (e.composedPath().includes(host)) return; // clicks on our own bar
    e.preventDefault();
    e.stopPropagation();
    const target = e.target;
    const box = target.closest('input, textarea, select')
      || (target.parentElement && target.parentElement.querySelector('input, textarea, select'));
    const { key, label } = teach;
    teach = null;
    window.removeEventListener('click', onTeachClick, true);
    if (!box) {
      status = { tone: 'bad', text: 'That wasn’t a text box. Click Teach and try again.' };
    } else {
      const selector = selectorFor(box);
      if (!selector) {
        status = { tone: 'bad', text: 'Couldn’t find a reliable way to recognise that box. Please use 📋 Capture form layout and send it instead.' };
      } else {
        learned = { ...learned, [key]: { selectors: [selector], taughtAt: new Date().toISOString(), page: location.pathname } };
        form.setLearned(learned);
        TTDStorage.saveLearned(learned);
        status = { tone: 'ok', text: `✓ Learned: ${label} = ${selector}` };
      }
    }
    render();
  }

  function startTeach(key) {
    teach = { key, label: teachLabel(key) };
    status = { tone: 'go', text: `Now click the ${teach.label} box on the page${key.startsWith('pilgrim') ? ' (in row 1)' : ''}. Press Esc to cancel.` };
    setTimeout(() => window.addEventListener('click', onTeachClick, true), 0);
    render();
  }

  function cancelTeach() {
    teach = null;
    window.removeEventListener('click', onTeachClick, true);
    status = null;
    render();
  }

  // ---------- drawing the bar ----------

  const STYLE = `
    :host { all: initial; }
    .bar {
      font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: rgb(35, 52, 67);
      background: #fff;
      border: 2px solid rgb(102, 51, 153);
      border-radius: 16px;
      box-shadow: rgba(0, 0, 0, 0.25) 0 6px 22px;
      padding: 10px 12px;
      width: 380px;
    }
    .head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
    .title { font-weight: 700; color: rgb(102, 51, 153); flex: 1; }
    .who { font-size: 12px; color: rgba(35, 52, 67, 0.75); margin-bottom: 8px; }
    .who b { color: rgb(35, 52, 67); }
    .now {
      border-radius: 10px; padding: 9px 11px; font-size: 14px; font-weight: 600;
      background: #f3ecf8; color: rgb(72, 30, 115);
    }
    .now.ok { background: #eef8ef; color: #2e7d32; }
    .now.bad { background: #fdf0ef; color: rgb(179, 38, 30); }
    .foot { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
    .prog { flex: 1; font-size: 11px; color: rgba(35, 52, 67, 0.6); }
    .row { display: flex; flex-wrap: wrap; gap: 6px; }
    button {
      font: inherit; font-weight: 600; border-radius: 999px;
      border: 1px solid #d8cde3; background: #fff; color: rgb(102, 51, 153);
      padding: 6px 12px; cursor: pointer;
    }
    button:hover { background: #f6f0fb; }
    button.go { background: rgb(102, 51, 153); border-color: rgb(102, 51, 153); color: #fff; }
    button.go:hover { background: rgb(86, 40, 132); }
    button.mini { border: none; padding: 2px 8px; font-size: 16px; line-height: 1; }
    button.mini.teach { font-size: 12px; text-decoration: underline; }
    kbd {
      font: 600 11px -apple-system, sans-serif; border: 1px solid #d8cde3; border-bottom-width: 2px;
      border-radius: 5px; padding: 0 4px; background: #fff; color: rgb(72, 30, 115);
    }
    .pill {
      font: 700 16px -apple-system, BlinkMacSystemFont, sans-serif;
      background: rgb(102, 51, 153); color: #fff; border: none;
      border-radius: 999px; padding: 10px 14px;
      box-shadow: rgba(0, 0, 0, 0.25) 0 6px 22px;
    }
  `;

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else node.setAttribute(k, v);
    });
    children.forEach((c) => node.append(typeof c === 'string' ? document.createTextNode(c) : c));
    return node;
  }

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = 'pilgrim-copy-assist-bar';
    host.style.cssText = 'position:fixed;bottom:16px;z-index:2147483647;';
    root = host.attachShadow({ mode: 'closed' });
    document.documentElement.append(host);
    applySide();
  }

  async function setCollapsed(value) {
    collapsed = value;
    await chrome.storage.local.set({ [COLLAPSED_KEY]: value });
    render();
  }

  function render() {
    if (!host || !data) return;
    const style = el('style', { text: STYLE });

    if (collapsed) {
      root.replaceChildren(style, el('button', {
        class: 'pill', text: '⚡', title: 'Pilgrim Copy-Assist — click to open (' + TTDKeys.nextFull + ' still works)',
        onclick: () => setCollapsed(false),
      }));
      return;
    }

    const who = people();
    const rows = form.findRows().length;
    const names = who.list.slice(0, rows).map((p, i) => `Row ${i + 1}: ${p.name}`).join(' · ');
    const whoLine = el('div', { class: 'who' }, [
      el('b', { text: names || 'No pilgrims saved yet' }),
      who.ticked ? '' : (who.list.length ? '  (none ticked — using Person 1, 2…)' : ''),
      who.ticked && who.list.length > rows ? `  ⚠ ${who.list.length} ticked but the page has ${rows} row(s)` : '',
    ]);

    const nowText = status ? status.text : '';
    const now = status
      ? el('div', { class: 'now' + (status.tone === 'ok' ? ' ok' : status.tone === 'bad' ? ' bad' : '') }, [nowText])
      : el('div', { class: 'now' }, ['Press ', el('kbd', { text: TTDKeys.next }), ' + ', el('kbd', { text: 'V' }), ' to start. Then ', el('kbd', { text: TTDKeys.paste }), ' each box, type the Age, click the green option.']);

    const body = teach === 'choose'
      ? el('div', { class: 'row' }, TEACHABLE.map((key) => el('button', { text: teachLabel(key), onclick: () => startTeach(key) })))
      : el('div', {}, [
        whoLine,
        now,
        el('div', { class: 'foot' }, [
          el('span', { class: 'prog', text: progress() }),
          el('button', { text: 'Check all', title: 'Compare every box with your saved details', onclick: checkAll }),
          el('button', { class: 'go', text: 'Next ' + TTDKeys.nextShort, onclick: next }),
        ]),
      ]);

    root.replaceChildren(style, el('div', { class: 'bar' }, [
      el('div', { class: 'head' }, [
        el('span', { class: 'title', text: '⚡ Pilgrim Copy-Assist' }),
        el('button', {
          class: 'mini teach', text: teach ? 'Cancel' : 'Teach',
          title: 'Teach a box the extension does not recognise',
          onclick: () => {
            if (teach) return cancelTeach();
            teach = 'choose';
            status = { tone: 'go', text: 'Which detail is not being found?' };
            render();
          },
        }),
        el('button', {
          class: 'mini', text: '⇆', title: 'Move the bar to the other corner',
          onclick: () => { side = side === 'left' ? 'right' : 'left'; applySide(); },
        }),
        el('button', { class: 'mini', text: '–', title: 'Minimise', onclick: () => setCollapsed(true) }),
      ]),
      body,
    ]));
  }

  function checkAll() {
    if (!data) return;
    const { list } = form.steps(people().list, data.general);
    const empty = list.filter((s) => s.box && !s.box.value.trim() && s.value);
    if (empty.length) {
      status = { tone: 'bad', text: `${empty.length} box(es) still empty — first: ${empty[0].where} ${empty[0].label}. Press ${TTDKeys.nextShort} to go there.` };
      return render();
    }
    finish(list);
  }

  // ---------- show only while a pilgrim form is on screen ----------

  function headingOnScreen() {
    const hit = document.evaluate(
      "//*[normalize-space(text())='Pilgrim Details']", document.body, null,
      XPathResult.FIRST_ORDERED_NODE_TYPE, null,
    ).singleNodeValue;
    return Boolean(hit && form.util.isVisible(hit));
  }

  let checkTimer = null;
  function scheduleCheck() {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(updateVisibility, 250);
  }

  let lastProgress = '';
  function updateVisibility() {
    const show = form.hasForm() || headingOnScreen();
    if (show) {
      ensureHost();
      host.style.display = '';
      // Re-draw only when something we show has changed.
      const p = progress();
      if (p !== lastProgress || !root.childElementCount) { lastProgress = p; render(); }
      placeRing();
      keepOutOfTheWay();
    } else if (host) {
      host.style.display = 'none';
      hideRing();
      current = null;
      status = null;
    }
  }

  // ---------- keyboard ----------
  // Option + V (Mac) or Alt + V (Windows/Ubuntu) = next box. We look at e.code (the physical key)
  // because on a Mac Option+V types "√".
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && teach) { cancelTeach(); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey || !data) return;
    if (!host || host.style.display === 'none') return;
    if (e.code === 'KeyV') {
      e.preventDefault();
      e.stopPropagation();
      next();
    }
  }, true);

  // ---------- start ----------

  async function start() {
    await loadData();
    TTDStorage.onChange(async () => { await loadData(); render(); });
    // The TTD site changes pages without reloading, so keep watching.
    new MutationObserver(scheduleCheck).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['value'] });
    document.addEventListener('input', scheduleCheck, true);
    updateVisibility();
  }

  start();
})();
