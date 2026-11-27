// "Capture form layout": records the STRUCTURE of the form on screen so the
// field mapping can be updated if TTD changes its page.
//
// What it records : page address (without ?query), section headings, and for
//                   every visible box its type, name, label, limits, and the
//                   CHOICES inside each dropdown.
// What it never records: anything typed into the boxes (values), hidden or
//                   password fields, cookies, or login details.
//
// To read the dropdown choices it opens each dropdown once and closes it
// again (Escape + click on empty space). It does not pick anything.
//
// Injected together with mappings/ttd-form.js and content/autofill.js.

(() => {
  'use strict';
  if (window.__ttdCapture) return;

  const { labelOf, isVisible, realClick, waitFor, sleep, norm } = window.__ttdAutofill.util;

  // A short, value-free description of an element (for dropdown options).
  function describe(el) {
    const clone = el.cloneNode(true);
    [clone, ...clone.querySelectorAll('*')].forEach((n) => {
      ['value', 'style', 'srcset', 'src', 'href'].forEach((a) => n.removeAttribute && n.removeAttribute(a));
    });
    return clone.outerHTML.slice(0, 1500);
  }

  function boxInfo(box) {
    return {
      tag: box.tagName.toLowerCase(),
      type: box.getAttribute('type') || '',
      name: box.getAttribute('name') || '',
      id: box.id || '',
      labelAttr: box.getAttribute('label') || '',
      label: labelOf(box),
      placeholder: box.getAttribute('placeholder') || '',
      readonly: box.readOnly || false,
      disabled: box.disabled || false,
      required: box.required || false,
      maxlength: box.getAttribute('maxlength') || '',
      pattern: box.getAttribute('pattern') || '',
      className: typeof box.className === 'string' ? box.className : '',
    };
  }

  // Visible text pieces inside `scope` (leaf elements only).
  function leafTexts(scope) {
    return [...scope.querySelectorAll('*')]
      .filter((e) => e.children.length === 0 && isVisible(e) && e.textContent.trim())
      .map((e) => e);
  }

  async function closeDropdown(box) {
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.body.click();
    await sleep(80);
  }

  // Open a custom dropdown, note what appeared, close it.
  async function readDropdown(box) {
    if (box.tagName === 'SELECT') {
      return { options: [...box.options].map((o) => o.textContent.trim()).filter(Boolean), html: '' };
    }
    const scope = box.parentElement && box.parentElement.parentElement ? box.parentElement.parentElement : document.body;
    const before = new Set(leafTexts(document.body));
    realClick(box);
    const appeared = await waitFor(() => {
      const fresh = leafTexts(document.body).filter((e) => !before.has(e) && !e.closest('#ttd-autofill-bar'));
      return fresh.length ? fresh : null;
    }, 700);
    let result = { options: [], html: '' };
    if (appeared) {
      // The list is the smallest element holding all the new options.
      let list = appeared[0].parentElement;
      while (list && !appeared.every((e) => list.contains(e))) list = list.parentElement;
      result = {
        options: appeared.map((e) => e.textContent.trim()),
        html: list ? describe(list) : '',
        insideField: Boolean(list && scope.contains(list)),
      };
    }
    await closeDropdown(box);
    return result;
  }

  async function capture() {
    const boxes = [...document.querySelectorAll('input, select, textarea')]
      .filter((b) => isVisible(b) && !['hidden', 'password', 'submit', 'button', 'file'].includes((b.type || '').toLowerCase()));

    const fields = boxes.map(boxInfo);

    // Dropdowns: read the choices once per field name (row 1 is enough).
    const dropdowns = {};
    for (const box of boxes) {
      const isDropdown = box.tagName === 'SELECT' || (box.readOnly && box.tagName === 'INPUT');
      const key = box.getAttribute('name') || labelOf(box) || '(unnamed)';
      if (!isDropdown || dropdowns[key]) continue;
      dropdowns[key] = await readDropdown(box);
    }

    const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
      .filter(isVisible)
      .map((h) => norm(h.textContent))
      .filter(Boolean)
      .slice(0, 20);

    const engine = window.__ttdAutofill;
    return {
      capturedAt: new Date().toISOString(),
      page: location.origin + location.pathname, // no ?query or #hash
      title: document.title,
      headings,
      pilgrimRowsFound: engine.hasForm() ? document.querySelectorAll('input[name="fname"]').length : 0,
      fieldCount: fields.length,
      fields,
      dropdowns,
    };
  }

  window.__ttdCapture = { capture };
})();
