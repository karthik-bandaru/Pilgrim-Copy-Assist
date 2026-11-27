// Practice form logic.
//
// This imitates how the real TTD page (a React app) behaves, so we can test
// the extension honestly:
//
//  1. The page keeps its own copy of every value (the "state" object below).
//  2. That copy only changes when the input box fires an "input" event, and
//     only if the box's value really changed since the page last saw it
//     (React does the same check).
//  3. Every time anything changes, the page writes its own copy back into all
//     boxes. So a value that was put in "silently" (without an event) gets
//     wiped out — exactly the bug autofill tools hit on React sites.
//  4. Gender and Photo ID Proof are custom dropdowns (read-only boxes that
//     open a list when clicked), and Photo Id Number stays locked until an
//     ID type is picked.
//  5. Like the real TTD code, it checks event.isTrusted: a change or click
//     made by a program (not a real person) is ignored, and typed values
//     are put back. Your own typing, pasting (Cmd+V) and clicking work.

(function () {
  'use strict';

  const GENDERS = ['Female', 'Male', 'Transgender'];
  const ID_TYPES = ['Aadhaar Card', 'Passport'];

  const PILGRIM_FIELDS = [
    { name: 'fname', label: 'Name', type: 'text', maxlength: 80 },
    { name: 'age', label: 'Age', type: 'number', maxlength: 3, digitsOnly: true },
    { name: 'gender', label: 'Gender', dropdown: GENDERS },
    { name: 'photoIdType', label: 'Photo ID Proof', dropdown: ID_TYPES },
    { name: 'idProofNumber', label: 'Photo Id Number', type: 'text', maxlength: 12 },
  ];

  const GENERAL_FIELDS = [
    { name: 'emailId', label: 'Email', type: 'text' },
    { name: 'city', label: 'City', type: 'text', maxlength: 50 },
    { name: 'state', label: 'State', type: 'text', maxlength: 50 },
    { name: 'country', label: 'Country', type: 'text', maxlength: 50 },
    { name: 'pincode', label: 'Pincode', type: 'text', maxlength: 6 },
  ];

  // ---- the page's private copy of the values ----
  const state = { pilgrims: [], general: emptyValues(GENERAL_FIELDS) };
  const errors = {}; // key "row:name" -> message
  const touched = new Set();

  function emptyValues(fields) {
    const values = {};
    fields.forEach((f) => { values[f.name] = ''; });
    return values;
  }

  // ---- React-style value tracking ----
  // React remembers the last value it saw in each box. If a script sets
  // box.value directly, React's memory is updated too, so the following
  // "input" event looks like "no change" and is ignored.
  const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  function trackValue(input) {
    let lastSeen = input.value;
    Object.defineProperty(input, 'value', {
      configurable: true,
      get() { return nativeValue.get.call(this); },
      set(v) { lastSeen = String(v); nativeValue.set.call(this, v); },
    });
    input._tracker = {
      get: () => lastSeen,
      set: (v) => { lastSeen = String(v); },
    };
  }

  // Same rule as TTD's Age box (copied from how the real page behaves).
  function digitsOnlyKeys(e) {
    if (['Unidentified', 'Alt', 'Dead', '.', '-', '+', 'e'].includes(e.key) || e.keyCode === 229) {
      e.preventDefault();
      return;
    }
    const k = e.keyCode || e.which;
    const allowed = [8, 9, 13, 27, 46, 110, 190].includes(k)
      || (k === 65 && (e.ctrlKey || e.metaKey))   // Cmd+A
      || (k >= 35 && k <= 40)                       // Home/End/arrows
      || (k >= 48 && k <= 57 && !(e.shiftKey || e.altKey))
      || (k >= 96 && k <= 105);
    if (!allowed) e.preventDefault(); // this is what blocks Cmd+V
  }

  // ---- building the boxes ----
  function buildField(field, rowId, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'field';

    const input = document.createElement('input');
    input.className = 'floating-input';
    input.setAttribute('label', field.label);
    input.required = true;
    input.autocomplete = 'off';
    input.id = String(rowId); // the real site repeats id="0", id="1" per row
    input.name = field.name;
    if (field.maxlength) input.maxLength = field.maxlength;
    if (field.digitsOnly) input.addEventListener('keydown', digitsOnlyKeys);

    if (field.dropdown) {
      input.readOnly = true;
    } else {
      input.type = field.type;
    }
    trackValue(input);

    const labelWrap = document.createElement('div');
    labelWrap.className = 'label-wrap';
    labelWrap.innerHTML = `<label>${field.label}<sup> *</sup></label>` +
      (field.dropdown ? '<span aria-hidden="true">▾</span>' : '');

    wrap.append(input, labelWrap);

    if (field.dropdown) {
      const holder = document.createElement('div');
      holder.className = 'dropdown-holder';
      wrap.append(holder);
      input.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!e.isTrusted) return; // TTD: dropdowns open only for a real click
        toggleDropdown(holder, field.dropdown, (choice) => onChange(field.name, choice));
      });
    } else {
      input.addEventListener('input', (e) => {
        if (!e.isTrusted) { render(); return; } // TTD: put the old value back
        const v = nativeValue.get.call(input);
        if (v === input._tracker.get()) return; // React: "nothing changed", ignore
        input._tracker.set(v);
        onChange(field.name, v);
      });
    }

    input.addEventListener('focus', () => wrap.classList.add('focused'));
    input.addEventListener('blur', () => {
      wrap.classList.remove('focused');
      touched.add(`${rowId}:${field.name}`);
      validate(false);
      render();
    });

    return wrap;
  }

  function closeAllDropdowns() {
    document.querySelectorAll('.dropdown-holder').forEach((h) => { h.innerHTML = ''; });
  }

  function toggleDropdown(holder, options, onPick) {
    const wasOpen = holder.childElementCount > 0;
    closeAllDropdowns();
    if (wasOpen) return;
    const list = document.createElement('div');
    list.className = 'dropdown-list';
    options.forEach((text) => {
      const opt = document.createElement('div');
      opt.className = 'dropdown-option';
      opt.textContent = text;
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!e.isTrusted) return; // TTD: options react only to a real click
        closeAllDropdowns();
        onPick(text);
      });
      list.append(opt);
    });
    holder.append(list);
  }

  document.addEventListener('click', closeAllDropdowns);

  function buildPilgrimRows(count) {
    while (state.pilgrims.length < count) state.pilgrims.push(emptyValues(PILGRIM_FIELDS));
    state.pilgrims.length = count;

    const container = document.getElementById('pilgrim-rows');
    container.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const row = document.createElement('div');
      row.className = 'pilgrim-row';
      PILGRIM_FIELDS.forEach((f) => {
        row.append(buildField(f, i, (name, value) => {
          state.pilgrims[i][name] = value;
          if (name === 'photoIdType') state.pilgrims[i].idProofNumber = '';
          validate(false);
          render();
        }));
      });
      container.append(row);
    }
  }

  function buildGeneral() {
    const container = document.getElementById('general-fields');
    container.innerHTML = '';
    GENERAL_FIELDS.forEach((f) => {
      container.append(buildField(f, 0, (name, value) => {
        state.general[name] = value;
        validate(false);
        render();
      }));
    });
  }

  // ---- write the page's copy back into every box (React "re-render") ----
  function render() {
    document.querySelectorAll('#pilgrim-rows .floating-input').forEach((input) => {
      const row = Number(input.id);
      const values = state.pilgrims[row];
      syncBox(input, values[input.name], `${row}:${input.name}`);
      if (input.name === 'idProofNumber') {
        input.disabled = !values.photoIdType;
        input.maxLength = values.photoIdType === 'Passport' ? 8 : 12;
      }
    });
    document.querySelectorAll('#general-fields .floating-input').forEach((input) => {
      syncBox(input, state.general[input.name], `0:${input.name}`);
    });
  }

  function syncBox(input, value, key) {
    if (input.value !== value) input.value = value; // wipes "silent" values
    const wrap = input.closest('.field');
    wrap.classList.toggle('has-value', value !== '');
    wrap.classList.toggle('has-error', Boolean(errors[key]));
    let err = wrap.querySelector('.error-text');
    if (errors[key]) {
      if (!err) {
        err = document.createElement('div');
        err.className = 'error-text';
        wrap.append(err);
      }
      err.textContent = '⊗ ' + errors[key];
    } else if (err) {
      err.remove();
    }
  }

  // ---- validation (rules guessed from the real page's attributes) ----
  function checkPilgrimField(name, v, values) {
    if (!v) {
      const what = { fname: 'name', age: 'age', gender: 'gender', photoIdType: 'photo ID proof', idProofNumber: 'photo ID number' }[name];
      return (name === 'gender' || name === 'photoIdType') ? `Please select the ${what}` : `Please enter the ${what}`;
    }
    if (name === 'fname' && !/^[a-zA-Z ]+$/.test(v)) return 'Only letters and spaces allowed';
    if (name === 'age' && !(Number(v) >= 1 && Number(v) <= 120)) return 'Please enter a valid age';
    if (name === 'idProofNumber') {
      if (values.photoIdType === 'Aadhaar Card' && !/^\d{12}$/.test(v)) return 'Aadhaar must be 12 digits';
      if (values.photoIdType === 'Passport' && !/^[A-Za-z0-9]{8}$/.test(v)) return 'Passport must be 8 characters';
    }
    return '';
  }

  function checkGeneralField(name, v) {
    if (!v) return `Please enter the ${name === 'emailId' ? 'email' : name}`;
    if (name === 'emailId' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Please enter a valid email';
    if ((name === 'state' || name === 'country') && !/^[a-zA-Z ]+$/.test(v)) return 'Only letters and spaces allowed';
    if (name === 'pincode' && !/^\d{6}$/.test(v)) return 'Pincode must be 6 digits';
    return '';
  }

  // showAll = true on Continue; otherwise only fields the user has visited.
  function validate(showAll) {
    Object.keys(errors).forEach((k) => delete errors[k]);
    let ok = true;
    state.pilgrims.forEach((values, row) => {
      PILGRIM_FIELDS.forEach(({ name }) => {
        const msg = checkPilgrimField(name, values[name], values);
        if (msg) ok = false;
        if (msg && (showAll || touched.has(`${row}:${name}`))) errors[`${row}:${name}`] = msg;
      });
    });
    GENERAL_FIELDS.forEach(({ name }) => {
      const msg = checkGeneralField(name, state.general[name]);
      if (msg) ok = false;
      if (msg && (showAll || touched.has(`0:${name}`))) errors[`0:${name}`] = msg;
    });
    return ok;
  }

  // ---- buttons ----
  function showResult() {
    const ok = validate(true);
    render();
    const box = document.getElementById('result');
    box.hidden = false;
    box.className = 'result ' + (ok ? 'ok' : 'bad');
    const lines = [];
    lines.push(ok
      ? '✅ All fields accepted. (On the real site, Continue would go to the next step.)'
      : '❌ Some fields are missing or invalid — see the red messages above.');
    lines.push('', 'What the PAGE itself recorded (not just what the boxes show):');
    state.pilgrims.forEach((p, i) => {
      lines.push(`  Pilgrim ${i + 1}: ${p.fname || '—'} | age ${p.age || '—'} | ${p.gender || '—'} | ${p.photoIdType || '—'} ${p.idProofNumber || '—'}`);
    });
    const g = state.general;
    lines.push(`  General: ${g.emailId || '—'} | ${g.city || '—'}, ${g.state || '—'}, ${g.country || '—'} ${g.pincode || '—'}`);
    box.textContent = lines.join('\n');
  }

  function reset() {
    state.pilgrims = [];
    state.general = emptyValues(GENERAL_FIELDS);
    touched.clear();
    Object.keys(errors).forEach((k) => delete errors[k]);
    document.getElementById('result').hidden = true;
    start();
  }

  function start() {
    buildPilgrimRows(Number(document.getElementById('pilgrim-count').value));
    buildGeneral();
    render();
  }

  document.getElementById('pilgrim-count').addEventListener('change', (e) => {
    buildPilgrimRows(Number(e.target.value));
    render();
  });
  document.getElementById('continue-btn').addEventListener('click', showResult);
  document.getElementById('reset-btn').addEventListener('click', reset);

  start();
})();
