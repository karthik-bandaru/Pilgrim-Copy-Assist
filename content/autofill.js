// Autofill engine. Runs INSIDE the TTD page, only when you click "Fill".
//
// What it does:   types saved details into the form, picks dropdown options.
// What it never does: click Continue/Submit, touch the CAPTCHA, reload the
// page, or send any data anywhere. You review and submit yourself.
//
// Why the extra care when typing:
// The TTD site is a React app. React keeps its own copy of each value and
// only notices a change when the box fires an "input" event. So for every
// box we set the value AND fire the same events a real keypress would.
//
// This file is injected together with mappings/ttd-form.js, which defines
// TTD_FORM_MAP. Injecting it twice is harmless.

(() => {
  'use strict';
  if (window.__ttdAutofill) return;

  // ---------- taught fields (teach mode) ----------
  // Selectors the user taught are tried BEFORE the built-in ones.
  let learned = {};

  function setLearned(value) {
    learned = value && typeof value === 'object' ? value : {};
  }

  // The mapping with taught selectors put first.
  function currentMap() {
    const base = TTD_FORM_MAP;
    const merge = (group) => {
      const out = {};
      Object.entries(base[group]).forEach(([key, spec]) => {
        const extra = (learned[`${group}.${key}`] || {}).selectors || [];
        out[key] = { ...spec, selectors: [...extra, ...(spec.selectors || [])] };
      });
      return out;
    };
    return { ...base, pilgrim: merge('pilgrim'), general: merge('general') };
  }

  // ---------- small helpers ----------

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Re-check `test` every 10 ms until it returns something truthy or time runs out.
  async function waitFor(test, timeoutMs) {
    const end = performance.now() + timeoutMs;
    for (;;) {
      const result = test();
      if (result) return result;
      if (performance.now() > end) return null;
      await sleep(10);
    }
  }

  // "Photo ID Proof *" -> "photo id proof"
  const norm = (s) => String(s || '').toLowerCase().replace(/[*:]/g, ' ').replace(/\s+/g, ' ').trim();

  const isVisible = (el) => Boolean(el && el.getClientRects().length);

  // The text describing a box: its label="" attribute (used by TTD),
  // aria-label, placeholder, or a <label> sitting next to it.
  function labelOf(input) {
    const direct = input.getAttribute('label') || input.getAttribute('aria-label') || input.placeholder;
    if (direct) return norm(direct);
    if (input.id) {
      const forLabel = document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
      if (forLabel) return norm(forLabel.textContent);
    }
    let box = input.parentElement;
    for (let i = 0; i < 3 && box; i++, box = box.parentElement) {
      const label = box.querySelector('label');
      if (label && box.querySelectorAll('input').length === 1) return norm(label.textContent);
    }
    return '';
  }

  // All boxes inside `scope` that match this field (by selector first, then by label).
  function findAll(scope, spec) {
    for (const sel of spec.selectors || []) {
      const found = [...scope.querySelectorAll(sel)];
      if (found.length) return found;
    }
    const wanted = (spec.labels || []).map(norm);
    return [...scope.querySelectorAll('input, textarea')].filter((i) => wanted.includes(labelOf(i)));
  }

  // ---------- typing into a box (React-friendly) ----------

  const nativeSetter = {
    input: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set,
    textarea: Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set,
  };

  function setText(box, value) {
    box.focus();
    const setter = box instanceof HTMLTextAreaElement ? nativeSetter.textarea : nativeSetter.input;
    setter.call(box, value);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.dispatchEvent(new Event('change', { bubbles: true }));
    box.blur();
  }

  // A real click is mousedown -> mouseup -> click. Some dropdowns listen to
  // only one of these, so we send all three.
  function realClick(el) {
    const opts = { bubbles: true, cancelable: true, view: window };
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.click();
  }

  // ---------- custom dropdowns ----------

  // Find the visible option whose text matches one of `names`, preferring
  // ones inside the dropdown's own box, then anywhere on the page.
  function findOption(box, names) {
    const wanted = names.map(norm);
    const matches = (el) => wanted.includes(norm(el.textContent)) && isVisible(el)
      && el !== box && !el.closest('label');
    // Search near the box first (TTD puts the list right under it).
    for (let scope = box.parentElement, i = 0; scope && i < 3; scope = scope.parentElement, i++) {
      const hits = [...scope.querySelectorAll('*')].filter(matches);
      if (hits.length) return hits[hits.length - 1]; // deepest match
    }
    // Some dropdowns draw their list at the end of the page instead.
    const all = [...document.body.querySelectorAll('li, [role="option"], div, span')].filter(matches);
    if (!all.length) return null;
    const r = box.getBoundingClientRect();
    all.sort((a, b) => distance(a, r) - distance(b, r));
    return all[0];
  }

  function distance(el, r) {
    const e = el.getBoundingClientRect();
    return Math.abs(e.top - r.bottom) + Math.abs(e.left - r.left);
  }

  async function pickOption(box, value, spec) {
    const names = (spec.options && spec.options[value]) || [value];
    if (names.map(norm).includes(norm(box.value))) return true; // already chosen

    // Try a click first; if no list appears, try focusing the box.
    const openers = [() => realClick(box), () => { box.focus(); realClick(box); }];
    for (const open of openers) {
      open();
      const option = await waitFor(() => findOption(box, names), 600);
      if (option) {
        realClick(option);
        await waitFor(() => names.map(norm).includes(norm(box.value)), 300);
        return true;
      }
    }
    document.body.click(); // close anything left open
    return false;
  }

  // ---------- one field ----------

  async function fillField(box, value, spec) {
    if (!box) return 'not found';
    if (value === '' || value == null) return 'no saved value';
    if (spec.waitUntilEnabled && box.disabled) {
      const ready = await waitFor(() => !box.disabled, 1500);
      if (!ready) return 'stayed locked';
    }
    if (spec.dropdown) {
      return (await pickOption(box, value, spec)) ? 'ok' : `option "${value}" not found`;
    }
    setText(box, String(value));
    return 'ok';
  }

  // ---------- finding the pilgrim rows ----------

  // Each pilgrim row is the smallest block that holds one Name box and one
  // ID number box. Rows come back in page order: row 1 first.
  function findRows(map) {
    const anchors = findAll(document, map.pilgrim.name).filter(isVisible);
    return anchors.map((nameBox) => {
      let row = nameBox.parentElement;
      while (row && row !== document.body) {
        const names = findAll(row, map.pilgrim.name);
        if (names.length > 1) return nameBox.parentElement; // went too far
        if (findAll(row, map.pilgrim.idNumber).length || findAll(row, map.pilgrim.gender).length) return row;
        row = row.parentElement;
      }
      return nameBox.parentElement;
    });
  }

  // ---------- the main job ----------

  const LABELS = {
    name: 'Name', age: 'Age', gender: 'Gender', idType: 'Photo ID Proof', idNumber: 'Photo ID Number',
    email: 'Email', city: 'City', state: 'State', country: 'Country', pincode: 'Pincode',
  };

  // Is a pilgrim details form on the page right now?
  function hasForm() {
    return findRows(currentMap()).length > 0;
  }

  // Index of the first row whose Name box is still empty, or -1.
  function firstEmptyRow() {
    const map = currentMap();
    return findRows(map).findIndex((row) => {
      const box = findAll(row, map.pilgrim.name)[0];
      return box && !box.value.trim();
    });
  }

  // payload = {
  //   pilgrims: [profile, ...],   filled into consecutive rows
  //   general: {...},             general details (optional)
  //   startRow: 0,                first row to fill (0 = row 1)
  //   generalOnlyEmpty: false,    true = don't overwrite general boxes that already have text
  //   single: false,              true = one person from the on-page buttons (no row-count notes)
  // }
  async function fill(payload) {
    if (payload.learned) setLearned(payload.learned);
    const map = currentMap();
    const started = performance.now();
    const problems = [];
    const typed = []; // [box, value] pairs to double-check at the end

    const allRows = findRows(map);
    const startRow = Math.max(0, payload.startRow || 0);
    const rows = allRows.slice(startRow);
    const pilgrims = payload.pilgrims || [];

    if (!allRows.length) {
      return { ok: false, message: 'No pilgrim details form found on this page. Open the Pilgrim Details step first.' };
    }
    if (!rows.length && pilgrims.length) {
      return { ok: false, message: 'All pilgrim rows are already filled.' };
    }

    const count = Math.min(rows.length, pilgrims.length);
    for (let i = 0; i < count; i++) {
      const row = rows[i];
      const person = pilgrims[i];
      const rowNo = startRow + i + 1;
      for (const key of map.pilgrimOrder) {
        const spec = map.pilgrim[key];
        const box = findAll(row, spec)[0];
        const result = await fillField(box, person[key], spec);
        if (result !== 'ok') problems.push(`Row ${rowNo} ${LABELS[key]}: ${result}`);
        else if (!spec.dropdown) typed.push([box, String(person[key]), `Row ${rowNo} ${LABELS[key]}`]);
      }
    }

    let generalFilled = false;
    if (payload.general) {
      for (const key of map.generalOrder) {
        const spec = map.general[key];
        const box = findAll(document, spec).filter(isVisible)[0];
        if (!box) continue; // some pages may not ask for every general field
        if (payload.generalOnlyEmpty && box.value.trim()) continue;
        const result = await fillField(box, payload.general[key], spec);
        if (result !== 'ok') problems.push(`${LABELS[key]}: ${result}`);
        else { typed.push([box, String(payload.general[key]), LABELS[key]]); generalFilled = true; }
      }
    }

    // Wait a moment, then make sure the page didn't wipe anything.
    await sleep(120);
    typed.forEach(([box, value, where]) => {
      if (box.isConnected && box.value !== value) problems.push(`${where}: the page did not keep the value`);
    });

    const notes = [];
    if (payload.single) {
      // one person at a time: no row-count advice needed
    } else if (pilgrims.length > rows.length) {
      notes.push(`The page has ${rows.length} pilgrim row(s) but ${pilgrims.length} are ticked: only the first ${rows.length} were filled. Check "No. of Pilgrims".`);
    } else if (rows.length > pilgrims.length) {
      notes.push(`The page has ${rows.length} rows but only ${pilgrims.length} pilgrim(s) are ticked: row ${pilgrims.length + 1} onward left empty.`);
    }

    return {
      ok: problems.length === 0,
      firstRow: startRow + 1,
      filledRows: count,
      totalRows: rows.length,
      generalFilled,
      problems,
      notes,
      ms: Math.round(performance.now() - started),
    };
  }

  window.__ttdAutofill = {
    fill, hasForm, firstEmptyRow, setLearned, LABELS,
    // shared with content/capture.js and the teach mode
    util: { labelOf, isVisible, realClick, waitFor, sleep, norm },
  };
})();
