// Profile Manager page: add, edit, delete and reorder pilgrims, and save the
// general details. All saving goes through TTDStorage (lib/storage.js) and
// all checking through TTDRules (lib/validation.js).
//
// Safety note: pilgrim data is always put on the page with textContent,
// never innerHTML, so a name can never be treated as code.

(() => {
  'use strict';

  let data = null;        // the saved data, as loaded from storage
  let editingId = null;   // id of the pilgrim being edited, or null when adding

  const $ = (sel) => document.querySelector(sel);
  const list = $('#profile-list');
  const pilgrimForm = $('#pilgrim-form');
  const generalForm = $('#general-form');

  // ---------- small helpers ----------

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

  let toastTimer;
  function toast(message) {
    const t = $('#toast');
    t.textContent = message;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }

  function readForm(form) {
    const values = {};
    new FormData(form).forEach((v, k) => { values[k] = v; });
    return values;
  }

  function fillForm(form, values) {
    Object.entries(values).forEach(([k, v]) => {
      if (form.elements[k]) form.elements[k].value = v;
    });
  }

  function showErrors(form, errors) {
    form.querySelectorAll('.err').forEach((span) => {
      const field = span.dataset.for;
      span.textContent = errors[field] || '';
      if (form.elements[field]) form.elements[field].classList.toggle('invalid', Boolean(errors[field]));
    });
    const first = Object.keys(errors)[0];
    if (first && form.elements[first]) form.elements[first].focus();
  }

  async function persist(message) {
    await TTDStorage.save(data);
    render();
    if (message) toast(message);
  }

  // ---------- pilgrim list ----------

  function render() {
    const { profiles } = data;
    list.replaceChildren();
    $('#empty').hidden = profiles.length > 0;
    $('#count').textContent = profiles.length ? `(${profiles.length} of ${TTDStorage.MAX_PROFILES})` : '';
    $('#add-btn').disabled = profiles.length >= TTDStorage.MAX_PROFILES;

    profiles.forEach((p, i) => {
      const up = el('button', { type: 'button', class: 'icon', title: 'Move up', 'aria-label': `Move ${p.name} up`, text: '↑' });
      const down = el('button', { type: 'button', class: 'icon', title: 'Move down', 'aria-label': `Move ${p.name} down`, text: '↓' });
      const edit = el('button', { type: 'button', text: 'Edit' });
      const del = el('button', { type: 'button', class: 'danger', text: 'Delete' });
      up.disabled = i === 0;
      down.disabled = i === profiles.length - 1;

      up.addEventListener('click', () => move(i, -1));
      down.addEventListener('click', () => move(i, 1));
      edit.addEventListener('click', () => openForm(p));
      del.addEventListener('click', () => remove(p));

      list.append(el('li', { class: 'profile' }, [
        el('div', { class: 'person-tag', text: `Person ${i + 1}` }),
        el('div', {}, [
          el('div', { class: 'name', text: p.name }),
          el('div', { class: 'meta', text: `${p.age} yrs · ${p.gender} · ${TTDRules.maskId(p.idType, p.idNumber)}` }),
        ]),
        el('div', { class: 'actions' }, [up, down, edit, del]),
      ]));
    });

    // Only refill the general form if the user isn't in the middle of typing in it.
    if (!generalForm.contains(document.activeElement)) fillForm(generalForm, data.general);
  }

  async function move(index, delta) {
    const target = index + delta;
    const arr = data.profiles;
    [arr[index], arr[target]] = [arr[target], arr[index]];
    await persist();
  }

  async function remove(profile) {
    if (!confirm(`Delete ${profile.name}? This cannot be undone.`)) return;
    data.profiles = data.profiles.filter((p) => p.id !== profile.id);
    if (editingId === profile.id) closeForm();
    await persist(`${profile.name} deleted`);
  }

  // ---------- add / edit form ----------

  function openForm(profile) {
    editingId = profile ? profile.id : null;
    $('#form-title').textContent = profile ? `Edit ${profile.name}` : 'Add pilgrim';
    pilgrimForm.reset();
    fillForm(pilgrimForm, profile || { idType: 'Aadhaar Card' });
    updateIdHint();
    showErrors(pilgrimForm, {});
    pilgrimForm.hidden = false;
    pilgrimForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pilgrimForm.elements.name.focus();
  }

  function closeForm() {
    editingId = null;
    pilgrimForm.hidden = true;
    pilgrimForm.reset();
  }

  // Aadhaar is numbers only; passport starts with a letter.
  function updateIdHint() {
    const isPassport = pilgrimForm.elements.idType.value === 'Passport';
    const box = pilgrimForm.elements.idNumber;
    box.placeholder = isPassport ? 'A1234567' : '1234 5678 9012';
    box.inputMode = isPassport ? 'text' : 'numeric';
  }

  pilgrimForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { value, errors } = TTDRules.checkPilgrim(readForm(pilgrimForm));

    // Same ID number saved twice is almost always a copy-paste mistake.
    const twin = data.profiles.findIndex((p) => p.idNumber === value.idNumber && p.id !== editingId);
    if (!errors.idNumber && value.idNumber && twin !== -1) {
      errors.idNumber = `This ID number is already saved for Person ${twin + 1} (${data.profiles[twin].name}).`;
    }

    showErrors(pilgrimForm, errors);
    if (Object.keys(errors).length) return;

    if (editingId) {
      const i = data.profiles.findIndex((p) => p.id === editingId);
      if (i !== -1) data.profiles[i] = { ...value, id: editingId };
    } else {
      if (data.profiles.length >= TTDStorage.MAX_PROFILES) return;
      data.profiles.push({ ...value, id: TTDStorage.newId() });
    }
    closeForm();
    await persist(`${value.name} saved`);
  });

  $('#add-btn').addEventListener('click', () => openForm(null));
  $('#cancel-btn').addEventListener('click', closeForm);
  pilgrimForm.elements.idType.addEventListener('change', updateIdHint);

  // ---------- general details ----------

  generalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { value, errors } = TTDRules.checkGeneral(readForm(generalForm));
    showErrors(generalForm, errors);
    if (Object.keys(errors).length) return;
    data.general = value;
    generalForm.querySelector('button[type=submit]').focus(); // let render() refill the boxes
    await persist('General details saved');
  });

  // ---------- start ----------

  function fillDropdowns() {
    const gender = pilgrimForm.elements.gender;
    TTDRules.GENDERS.forEach((g) => gender.append(el('option', { value: g, text: g })));
    const idType = pilgrimForm.elements.idType;
    TTDRules.ID_TYPES.forEach((t) => idType.append(el('option', { value: t, text: t })));
  }

  async function start() {
    fillDropdowns();
    data = await TTDStorage.load();
    render();
    // If the data changes in another tab, show the new version here.
    TTDStorage.onChange(async () => {
      data = await TTDStorage.load();
      render();
    });
  }

  start();
})();
