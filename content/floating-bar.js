// On-page pilgrim bar + keyboard shortcuts.
//
// Loaded automatically on the TTD site (and the practice page). It stays
// hidden until a Pilgrim Details form is on screen, then shows a small bar
// in the bottom-right corner:
//
//   ⚡ [Fill all ticked]  [1 Ravi Kumar] [2 Lakshmi Devi] ...   –
//
//   Click a person   -> fills them into the next empty row
//                       (and the General Details, if still empty)
//   Fill all ticked  -> same as the popup's Fill button
//   Option + 1..9    -> fill Person 1..9
//   Option + A       -> fill all ticked
//   Teach            -> if a box isn't recognised: pick the detail, then
//                       click that box on the page; it's remembered
//
// It only fills. It never clicks Continue, never touches the CAPTCHA.
// It shows names only — never ID numbers.
//
// Needs (loaded before this file): lib/storage.js, mappings/ttd-form.js,
// content/autofill.js.

(() => {
  'use strict';
  if (window.__ttdBarLoaded) return;
  window.__ttdBarLoaded = true;

  const engine = window.__ttdAutofill;
  const COLLAPSED_KEY = 'ttdBarCollapsed';

  let data = null;            // saved profiles + general details
  let selected = new Set();   // ticked profile ids (from the popup)
  let collapsed = false;
  let busy = false;
  let lastStatus = null;      // { ok, text }
  let learned = {};           // fields taught by the user
  let teach = null;           // null | 'choose' | { key, label }

  let host = null;            // the element we add to the page
  let root = null;            // its sealed (shadow) inside

  // ---------- data ----------

  async function loadData() {
    data = await TTDStorage.load();
    const ids = new Set(data.profiles.map((p) => p.id));
    selected = new Set((await TTDStorage.loadSelection()).filter((id) => ids.has(id)));
    const saved = await chrome.storage.local.get(COLLAPSED_KEY);
    collapsed = Boolean(saved[COLLAPSED_KEY]);
    learned = await TTDStorage.loadLearned();
    engine.setLearned(learned);
  }

  const ticked = () => data.profiles.filter((p) => selected.has(p.id));
  const strip = ({ name, age, gender, idType, idNumber }) => ({ name, age, gender, idType, idNumber });

  // ---------- filling ----------

  async function run(job) {
    if (busy) return;
    busy = true;
    render();
    try {
      lastStatus = await job();
    } catch (e) {
      lastStatus = { ok: false, text: 'Something went wrong: ' + e.message };
    }
    busy = false;
    render();
  }

  function describe(result, who) {
    if (result.message) return { ok: false, text: result.message };
    if (result.ok) {
      const rows = result.filledRows === 1
        ? `row ${result.firstRow}`
        : `rows ${result.firstRow}–${result.firstRow + result.filledRows - 1}`;
      const extra = result.notes.length ? ' ' + result.notes[0] : '';
      return { ok: true, text: `✓ ${who} → ${rows} (${result.ms} ms). Check, then press Continue yourself.${extra}` };
    }
    const shown = result.problems.slice(0, 3).join('; ');
    const more = result.problems.length > 3 ? ` (+${result.problems.length - 3} more)` : '';
    return { ok: false, text: `⚠ ${shown}${more}` };
  }

  function fillPerson(index) {
    const person = data.profiles[index];
    if (!person) return;
    run(async () => {
      const row = engine.firstEmptyRow();
      if (row === -1) return { ok: false, text: 'All pilgrim rows are already filled.' };
      const result = await engine.fill({
        pilgrims: [strip(person)],
        general: data.general,
        startRow: row,
        generalOnlyEmpty: true,
        single: true,
      });
      return describe(result, person.name);
    });
  }

  function fillAllTicked() {
    const people = ticked();
    if (!people.length) {
      lastStatus = { ok: false, text: 'No pilgrims ticked. Tick them in the ⚡ toolbar popup, or click names here one by one.' };
      render();
      return;
    }
    run(async () => {
      const result = await engine.fill({ pilgrims: people.map(strip), general: data.general });
      return describe(result, `${people.length} pilgrim(s)`);
    });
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
  const teachLabel = (key) => engine.LABELS[key.split('.')[1]];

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
      lastStatus = { ok: false, text: `That wasn't a text box. Click Teach and try again.` };
    } else {
      const selector = selectorFor(box);
      if (!selector) {
        lastStatus = { ok: false, text: `Couldn't find a reliable way to recognise that box. Please use 📋 Capture form layout and send it instead.` };
      } else {
        learned = { ...learned, [key]: { selectors: [selector], taughtAt: new Date().toISOString(), page: location.pathname } };
        engine.setLearned(learned);
        TTDStorage.saveLearned(learned);
        lastStatus = { ok: true, text: `✓ Learned: ${label} = ${selector}` };
      }
    }
    render();
  }

  function startTeach(key) {
    teach = { key, label: teachLabel(key) };
    lastStatus = { ok: true, text: `Now click the ${teach.label} box on the page${key.startsWith('pilgrim') ? ' (in row 1)' : ''}. Press Esc to cancel.` };
    // Wait a moment so the click on this button itself doesn't count.
    setTimeout(() => window.addEventListener('click', onTeachClick, true), 0);
    render();
  }

  function cancelTeach() {
    teach = null;
    window.removeEventListener('click', onTeachClick, true);
    lastStatus = null;
    render();
  }

  // ---------- drawing the bar ----------

  const STYLE = `
    :host { all: initial; }
    .bar {
      font: 13px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: rgb(35, 52, 67);
      background: #fff;
      border: 2px solid rgb(102, 51, 153);
      border-radius: 16px;
      box-shadow: rgba(0, 0, 0, 0.25) 0 6px 22px;
      padding: 10px 12px;
      max-width: 560px;
    }
    .head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .title { font-weight: 700; color: rgb(102, 51, 153); flex: 1; }
    .keys { color: rgba(35, 52, 67, 0.6); font-size: 11px; }
    .row { display: flex; flex-wrap: wrap; gap: 6px; }
    button {
      font: inherit;
      font-weight: 600;
      border-radius: 999px;
      border: 1px solid #d8cde3;
      background: #fff;
      color: rgb(102, 51, 153);
      padding: 6px 12px;
      cursor: pointer;
    }
    button:hover:not(:disabled) { background: #f6f0fb; }
    button:disabled { opacity: 0.5; cursor: default; }
    button.all { background: rgb(102, 51, 153); border-color: rgb(102, 51, 153); color: #fff; }
    button.all:hover:not(:disabled) { background: rgb(86, 40, 132); }
    button.person .n {
      display: inline-block; min-width: 16px; margin-right: 4px;
      border-radius: 999px; background: #f3ecf8; text-align: center; font-size: 11px;
    }
    button.mini { border: none; padding: 2px 8px; font-size: 16px; line-height: 1; }
    button.mini.teach { font-size: 12px; text-decoration: underline; }
    .status { margin-top: 8px; font-size: 12px; color: #2e7d32; }
    .status.bad { color: rgb(179, 38, 30); }
    .empty { color: rgba(35, 52, 67, 0.7); font-size: 12px; }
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
    children.forEach((c) => node.append(c));
    return node;
  }

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = 'ttd-autofill-bar';
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
    root = host.attachShadow({ mode: 'closed' });
    document.documentElement.append(host);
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
        class: 'pill', text: '⚡', title: 'TTD Autofill — click to open (Option+1…9 still work)',
        onclick: () => setCollapsed(false),
      }));
      return;
    }

    const people = ticked();
    const allBtn = el('button', {
      class: 'all',
      text: busy ? 'Filling…' : `⚡ Fill all ticked (${people.length})`,
      title: people.length ? 'Option+A · ' + people.map((p) => p.name).join(', ') : 'Tick pilgrims in the ⚡ toolbar popup',
      onclick: fillAllTicked,
    });
    allBtn.disabled = busy;

    const personBtns = data.profiles.map((p, i) => {
      const b = el('button', {
        class: 'person',
        title: i < 9 ? `Option+${i + 1} · fill into the next empty row` : 'Fill into the next empty row',
        onclick: () => fillPerson(i),
      }, [el('span', { class: 'n', text: String(i + 1) }), document.createTextNode(p.name)]);
      b.disabled = busy;
      return b;
    });

    const body = data.profiles.length
      ? el('div', { class: 'row' }, [allBtn, ...personBtns])
      : el('div', { class: 'empty', text: 'No pilgrims saved yet. Click the ⚡ toolbar icon → Manage profiles.' });

    const parts = [
      el('div', { class: 'head' }, [
        el('span', { class: 'title', text: '⚡ TTD Autofill' }),
        el('span', { class: 'keys', text: 'Option+1…9 · Option+A' }),
        el('button', {
          class: 'mini teach', text: teach ? 'Cancel' : 'Teach',
          title: 'Teach a box the extension does not recognise',
          onclick: () => (teach ? cancelTeach() : (teach = 'choose', lastStatus = { ok: true, text: 'Which detail is not being filled?' }, render())),
        }),
        el('button', { class: 'mini', text: '–', title: 'Minimise', onclick: () => setCollapsed(true) }),
      ]),
      teach === 'choose'
        ? el('div', { class: 'row' }, TEACHABLE.map((key) => el('button', { text: teachLabel(key), onclick: () => startTeach(key) })))
        : body,
    ];
    if (lastStatus) parts.push(el('div', { class: 'status' + (lastStatus.ok ? '' : ' bad'), text: lastStatus.text }));

    root.replaceChildren(style, el('div', { class: 'bar' }, parts));
  }

  // ---------- show only while a pilgrim form is on screen ----------

  let checkTimer = null;
  function scheduleCheck() {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(updateVisibility, 250);
  }

  // Backup check: a "Pilgrim Details" heading is on screen, even if the
  // boxes aren't recognised (so Teach can still be used).
  function headingOnScreen() {
    const hit = document.evaluate(
      "//*[normalize-space(text())='Pilgrim Details']", document.body, null,
      XPathResult.FIRST_ORDERED_NODE_TYPE, null,
    ).singleNodeValue;
    return Boolean(hit && engine.util.isVisible(hit));
  }

  function updateVisibility() {
    const show = engine.hasForm() || headingOnScreen();
    if (show) {
      ensureHost();
      host.style.display = '';
      render();
    } else if (host) {
      host.style.display = 'none';
      lastStatus = null;
    }
  }

  // ---------- keyboard shortcuts ----------
  // Option (Alt) + 1..9 = Person 1..9, Option + A = fill all ticked.
  // We look at e.code (the physical key) because on a Mac Option+1 types "¡".
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && teach) { cancelTeach(); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey || !data) return;
    if (!host || host.style.display === 'none') return;
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) {
      e.preventDefault();
      e.stopPropagation();
      fillPerson(Number(digit[1]) - 1);
    } else if (e.code === 'KeyA') {
      e.preventDefault();
      e.stopPropagation();
      fillAllTicked();
    }
  }, true);

  // ---------- start ----------

  async function start() {
    await loadData();
    TTDStorage.onChange(async () => { await loadData(); render(); });
    // The TTD site changes pages without reloading, so keep watching.
    new MutationObserver(scheduleCheck).observe(document.documentElement, { childList: true, subtree: true });
    updateVisibility();
  }

  start();
})();
