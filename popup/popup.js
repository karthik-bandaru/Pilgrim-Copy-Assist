// Toolbar popup: pick which saved pilgrims go into this booking, see whether
// the open tab is the TTD site, and (from Phase 4) fill the form.
//
// The popup closes as soon as you click outside it, so it never holds
// anything important itself: ticks are saved to storage immediately.

(() => {
  'use strict';

  const TTD_HOST = 'ttdevasthanams.ap.gov.in';

  const $ = (sel) => document.querySelector(sel);

  let data = null;
  let selected = new Set();
  let pageType = 'other';
  let activeTabId = null;

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else node.setAttribute(k, v);
    });
    children.forEach((c) => node.append(c));
    return node;
  }

  // ---------- which page is open? ----------

  // Returns 'ttd', 'practice' or 'other'.
  function pageKind(url) {
    try {
      const u = new URL(url);
      if (u.protocol === 'https:' && u.hostname === TTD_HOST) return 'ttd';
      if (u.protocol === 'file:' && u.pathname.endsWith('/test/practice-form.html')) return 'practice';
    } catch (e) { /* no url, e.g. chrome:// pages */ }
    return 'other';
  }

  async function showPageStatus() {
    let kind = 'other';
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      kind = pageKind(tab && tab.url);
      activeTabId = tab ? tab.id : null;
    } catch (e) { /* ignore */ }
    pageType = kind;
    $('#capture-btn').disabled = kind === 'other';

    const box = $('#page-status');
    box.className = 'page-status ' + kind;
    $('#page-status-text').textContent = {
      ttd: 'TTD booking site is open',
      practice: 'Practice page is open (test mode)',
      other: 'Open the TTD pilgrim details page to fill',
    }[kind];
    return kind;
  }

  // ---------- pilgrim checklist ----------

  // Ticked pilgrims, in the order of the Profiles page = the order of rows.
  function orderedSelection() {
    return data.profiles.filter((p) => selected.has(p.id));
  }

  function render() {
    const has = data.profiles.length > 0;
    $('#no-profiles').hidden = has;
    $('#pilgrims-section').hidden = !has;
    if (!has) return;

    const rowOf = new Map(orderedSelection().map((p, i) => [p.id, i + 1]));
    const list = $('#pilgrim-list');
    list.replaceChildren();

    data.profiles.forEach((p) => {
      const box = el('input', { type: 'checkbox', 'aria-label': `Include ${p.name}` });
      box.checked = selected.has(p.id);
      box.addEventListener('change', async () => {
        if (box.checked) selected.add(p.id); else selected.delete(p.id);
        await TTDStorage.saveSelection([...selected]);
        render();
      });

      list.append(el('li', {}, [
        el('label', {}, [
          box,
          el('div', { class: 'who' }, [
            el('div', { class: 'name', text: p.name }),
            el('div', { class: 'meta', text: `${p.age} · ${p.gender} · ${TTDRules.maskId(p.idType, p.idNumber)}` }),
          ]),
          el('span', { class: 'row-tag', text: rowOf.has(p.id) ? `Row ${rowOf.get(p.id)}` : '' }),
        ]),
      ]));
    });

    const n = selected.size;
    $('#selection-hint').textContent = n === 0
      ? 'Tick the pilgrims travelling on this booking.'
      : `${n} selected. Choose "No. of Pilgrims: ${n}" on the TTD page.`;

    // General details saved and valid?
    const { errors } = TTDRules.checkGeneral(data.general);
    const g = $('#general-status');
    if (Object.keys(errors).length) {
      g.className = 'general-status missing';
      g.textContent = '⚠ General details (email, city, pincode…) are not complete. Open "Manage profiles" to add them.';
    } else {
      g.className = 'general-status';
      g.textContent = `✓ General details: ${data.general.city}, ${data.general.pincode}`;
    }

    updateFillButton();
  }

  // The Fill button only works on the TTD site or the practice page, and
  // only when at least one pilgrim is ticked.
  function updateFillButton() {
    const btn = $('#fill-btn');
    const note = $('#fill-note');
    if (pageType === 'other') {
      btn.disabled = true;
      note.textContent = 'Open the TTD pilgrim details page, then click Fill.';
    } else if (selected.size === 0) {
      btn.disabled = true;
      note.textContent = 'Tick at least one pilgrim.';
    } else if (pageType === 'practice' && !chrome.extension.isAllowedFileSchemeAccess()) {
      btn.disabled = true;
      note.textContent = 'To test on the practice page, turn on "Allow access to file URLs" for this extension in chrome://extensions.';
    } else {
      btn.disabled = false;
      note.textContent = 'Fills the form only. You check it and press Continue yourself.';
    }
  }

  // ---------- filling ----------

  async function fillForm() {
    const btn = $('#fill-btn');
    btn.disabled = true;
    btn.textContent = 'Filling…';
    const payload = {
      pilgrims: orderedSelection().map(({ name, age, gender, idType, idNumber }) => ({ name, age, gender, idType, idNumber })),
      general: data.general,
      learned: await TTDStorage.loadLearned(),
    };
    let result;
    try {
      // 1. Put the mapping + engine into the page (harmless if already there).
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        files: ['mappings/ttd-form.js', 'content/autofill.js'],
      });
      // 2. Run it with the ticked pilgrims.
      const [run] = await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        func: (p) => window.__ttdAutofill.fill(p),
        args: [payload],
      });
      result = run && run.result ? run.result : { ok: false, message: 'The page did not answer. Reload it and try again.' };
    } catch (e) {
      result = { ok: false, message: 'Could not fill this page: ' + e.message };
    }
    showResult(result);
    btn.textContent = '⚡ Fill form';
    updateFillButton();
  }

  function showResult(r) {
    const box = $('#fill-result');
    box.hidden = false;
    box.className = 'fill-result' + (r.ok ? '' : ' bad');
    box.replaceChildren();

    if (r.message) {
      box.append(el('div', { text: r.message }));
      return;
    }
    const general = r.generalFilled ? ' + general details' : '';
    box.append(el('div', {
      text: r.ok
        ? `✓ Filled ${r.filledRows} pilgrim(s)${general} in ${r.ms} ms.`
        : `Filled with ${r.problems.length} problem(s):`,
    }));
    if (r.problems.length) {
      box.append(el('ul', {}, r.problems.map((p) => el('li', { text: p }))));
    }
    r.notes.forEach((n) => box.append(el('div', { class: 'note', text: '⚠ ' + n })));
    box.append(el('div', { class: 'remind', text: 'Check every field, then type the CAPTCHA (if any) and press Continue yourself.' }));
  }

  // ---------- capture form layout ----------
  // Records the form's structure (never the typed values) so the mapping
  // can be updated if TTD changes the page. Saved on the Profiles page.

  async function captureLayout() {
    const btn = $('#capture-btn');
    const note = $('#capture-note');
    btn.disabled = true;
    note.textContent = 'Capturing… (dropdowns will flicker open and closed)';
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        files: ['mappings/ttd-form.js', 'content/autofill.js', 'content/capture.js'],
      });
      const [run] = await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        func: () => window.__ttdCapture.capture(),
      });
      const cap = run && run.result;
      if (!cap) throw new Error('the page did not answer');
      await TTDStorage.addCapture(cap);
      note.textContent = `✓ Saved (${cap.fieldCount} fields). Download it from Manage profiles → Captured forms.`;
    } catch (e) {
      note.textContent = 'Could not capture: ' + e.message;
    }
    btn.disabled = false;
  }

  // ---------- buttons ----------

  function openProfiles() {
    chrome.runtime.openOptionsPage();
    window.close();
  }

  $('#profiles-btn').addEventListener('click', openProfiles);
  $('#fill-btn').addEventListener('click', fillForm);
  $('#capture-btn').addEventListener('click', captureLayout);
  $('#add-first-btn').addEventListener('click', openProfiles);
  $('#clear-btn').addEventListener('click', async () => {
    selected.clear();
    await TTDStorage.saveSelection([]);
    render();
  });

  // ---------- start ----------

  async function start() {
    const statusReady = showPageStatus();
    data = await TTDStorage.load();
    // Forget ticks for pilgrims that have since been deleted.
    const ids = new Set(data.profiles.map((p) => p.id));
    selected = new Set((await TTDStorage.loadSelection()).filter((id) => ids.has(id)));
    await statusReady;
    render();
  }

  start();
})();
