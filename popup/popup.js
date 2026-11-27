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
    } catch (e) { /* ignore */ }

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

    // Filling itself arrives in Phase 4.
    $('#fill-btn').disabled = true;
    $('#fill-note').textContent = 'Filling is switched on in the next step (Phase 4).';
  }

  // ---------- buttons ----------

  function openProfiles() {
    chrome.runtime.openOptionsPage();
    window.close();
  }

  $('#profiles-btn').addEventListener('click', openProfiles);
  $('#add-first-btn').addEventListener('click', openProfiles);
  $('#clear-btn').addEventListener('click', async () => {
    selected.clear();
    await TTDStorage.saveSelection([]);
    render();
  });

  // ---------- start ----------

  async function start() {
    showPageStatus();
    data = await TTDStorage.load();
    // Forget ticks for pilgrims that have since been deleted.
    const ids = new Set(data.profiles.map((p) => p.id));
    selected = new Set((await TTDStorage.loadSelection()).filter((id) => ids.has(id)));
    render();
  }

  start();
})();
