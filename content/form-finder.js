// Form finder: locates the pilgrim rows and the boxes inside them.
// Used by copy-assist (the on-page bar), the capture tool and teach mode.
//
// It only LOOKS at the page. It never types into or clicks on the form:
// the TTD site rejects values entered by programs (it checks that every
// change comes from a real person), so all entering is done by you,
// with Cmd+V and real clicks.
//
// Loaded after mappings/ttd-form.js, which defines TTD_FORM_MAP.

(() => {
  'use strict';
  if (window.__ttdForm) return;

  // ---------- taught fields (teach mode) ----------
  // Selectors the user taught are tried BEFORE the built-in ones.
  let learned = {};

  function setLearned(value) {
    learned = value && typeof value === 'object' ? value : {};
  }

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

  // ---------- helpers ----------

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

  // Each pilgrim row is the smallest block that holds one Name box and one
  // ID number (or Gender) box. Rows come back in page order: row 1 first.
  function findRows(map = currentMap()) {
    const anchors = findAll(document, map.pilgrim.name).filter(isVisible);
    return anchors.map((nameBox) => {
      let row = nameBox.parentElement;
      while (row && row !== document.body) {
        if (findAll(row, map.pilgrim.name).length > 1) return nameBox.parentElement; // went too far
        if (findAll(row, map.pilgrim.idNumber).length || findAll(row, map.pilgrim.gender).length) return row;
        row = row.parentElement;
      }
      return nameBox.parentElement;
    });
  }

  function hasForm() {
    return findRows().length > 0;
  }

  const LABELS = {
    name: 'Name', age: 'Age', gender: 'Gender', idType: 'Photo ID Proof', idNumber: 'Photo ID Number',
    email: 'Email', city: 'City', state: 'State', country: 'Country', pincode: 'Pincode',
  };

  // ---------- the list of steps ----------
  // For the given pilgrims (row 1, row 2, ...) and general details, list
  // every box to fill, in the order a person would fill them.
  // Each step: { where, key, label, value, dropdown, typeIt, accepted, box }
  function steps(pilgrims, general) {
    const map = currentMap();
    const rows = findRows(map);
    const list = [];
    const count = Math.min(rows.length, pilgrims.length);
    for (let i = 0; i < count; i++) {
      for (const key of map.pilgrimOrder) {
        const spec = map.pilgrim[key];
        const value = String(pilgrims[i][key] ?? '');
        list.push({
          where: `Row ${i + 1}`,
          person: pilgrims[i].name,
          key,
          label: LABELS[key],
          value,
          dropdown: Boolean(spec.dropdown),
          typeIt: Boolean(spec.typeIt),
          accepted: (spec.options && spec.options[value]) || [value],
          box: findAll(rows[i], spec)[0] || null,
        });
      }
    }
    if (general) {
      for (const key of map.generalOrder) {
        const spec = map.general[key];
        const box = findAll(document, spec).filter(isVisible)[0];
        if (!box) continue; // some pages may not ask for every general field
        const value = String(general[key] ?? '');
        list.push({ where: 'General', key, label: LABELS[key], value, dropdown: false, accepted: [value], box });
      }
    }
    return { list, rows: rows.length };
  }

  // Does the box already hold the right value?
  function matches(step) {
    if (!step.box) return false;
    const now = norm(step.box.value);
    return step.accepted.some((a) => norm(a) === now);
  }

  window.__ttdForm = {
    setLearned, currentMap, findAll, findRows, hasForm, steps, matches, LABELS,
    util: { labelOf, isVisible, norm },
  };
})();
