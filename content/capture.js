// "Capture form layout": records the STRUCTURE of the form on screen so the
// field mapping can be updated if TTD changes its page.
//
// What it records : page address (without ?query), section headings, and for
//                   every visible box its type, name, label and limits.
// What it never records: anything typed into the boxes (values), hidden or
//                   password fields, cookies, or login details.
// It does not click or change anything on the page.
//
// Injected together with mappings/ttd-form.js and content/form-finder.js.

(() => {
  'use strict';
  if (window.__ttdCapture) return;

  const { labelOf, isVisible, norm } = window.__ttdForm.util;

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
      // For real <select> dropdowns the choices are plain text in the page.
      options: box.tagName === 'SELECT' ? [...box.options].map((o) => o.textContent.trim()) : undefined,
    };
  }

  function capture() {
    const boxes = [...document.querySelectorAll('input, select, textarea')]
      .filter((b) => isVisible(b) && !['hidden', 'password', 'submit', 'button', 'file'].includes((b.type || '').toLowerCase()));

    const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
      .filter(isVisible)
      .map((h) => norm(h.textContent))
      .filter(Boolean)
      .slice(0, 20);

    return {
      capturedAt: new Date().toISOString(),
      page: location.origin + location.pathname, // no ?query or #hash
      title: document.title,
      headings,
      pilgrimRowsFound: window.__ttdForm.findRows().length,
      fieldCount: boxes.length,
      fields: boxes.map(boxInfo),
    };
  }

  window.__ttdCapture = { capture };
})();
