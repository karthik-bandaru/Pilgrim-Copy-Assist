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

  // ---------- captured forms ----------

  const LABELS = {
    'pilgrim.name': 'Name', 'pilgrim.age': 'Age', 'pilgrim.gender': 'Gender',
    'pilgrim.idType': 'Photo ID Proof', 'pilgrim.idNumber': 'Photo ID Number',
    'general.email': 'Email', 'general.city': 'City', 'general.state': 'State',
    'general.country': 'Country', 'general.pincode': 'Pincode',
  };

  function download(filename, object) {
    const blob = new Blob([JSON.stringify(object, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function renderCaptures() {
    const captures = await TTDStorage.loadCaptures();
    const list = $('#capture-list');
    list.replaceChildren();
    $('#capture-empty').hidden = captures.length > 0;

    captures.forEach((cap) => {
      const when = new Date(cap.capturedAt);
      const stamp = when.toISOString().slice(0, 16).replace(/[:T]/g, '-');
      const dl = el('button', { type: 'button', text: 'Download' });
      const del = el('button', { type: 'button', class: 'danger', text: 'Delete' });
      dl.addEventListener('click', () => download(`ttd-form-capture-${stamp}.json`, cap));
      del.addEventListener('click', async () => {
        const all = await TTDStorage.loadCaptures();
        await TTDStorage.saveCaptures(all.filter((c) => c.id !== cap.id));
        renderCaptures();
      });
      list.append(el('li', {}, [
        el('div', {}, [
          el('div', { class: 'what', text: `${when.toLocaleString()} · ${(cap.headings || [])[0] || cap.title || 'Form'}` }),
          el('div', { class: 'meta', text: `${cap.page} · ${cap.fieldCount} fields · ${cap.pilgrimRowsFound} pilgrim row(s)` }),
        ]),
        el('div', { class: 'actions' }, [dl, del]),
      ]));
    });
  }

  // ---------- taught fields ----------

  async function renderLearned() {
    const learned = await TTDStorage.loadLearned();
    const keys = Object.keys(learned);
    const list = $('#learned-list');
    list.replaceChildren();
    $('#learned-empty').hidden = keys.length > 0;
    $('#forget-all-btn').hidden = keys.length === 0;

    keys.forEach((key) => {
      const item = learned[key] || {};
      const forget = el('button', { type: 'button', class: 'danger', text: 'Forget' });
      forget.addEventListener('click', async () => {
        const now = await TTDStorage.loadLearned();
        delete now[key];
        await TTDStorage.saveLearned(now);
        renderLearned();
      });
      const meta = el('div', { class: 'meta' }, [
        el('code', { text: (item.selectors || []).join(', ') }),
        document.createTextNode(item.taughtAt ? `  · taught ${new Date(item.taughtAt).toLocaleDateString()}` : ''),
      ]);
      list.append(el('li', {}, [
        el('div', {}, [el('div', { class: 'what', text: LABELS[key] || key }), meta]),
        el('div', { class: 'actions' }, [forget]),
      ]));
    });
  }

  $('#forget-all-btn').addEventListener('click', async () => {
    if (!confirm('Forget all taught fields? The built-in mapping will be used again.')) return;
    await TTDStorage.saveLearned({});
    renderLearned();
  });

  // ---------- start ----------

  // ---------- backup / other laptops ----------
  // The file is always passphrase-locked (see lib/backup.js).

  const exportForm = $('#export-form');
  const importForm = $('#import-form');
  let pending = null; // an opened backup, waiting for "Add" or "Replace"

  function setBackupError(form, key, message) {
    form.querySelector(`.err[data-for="${key}"]`).textContent = message || '';
  }

  exportForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { pass1, pass2 } = exportForm.elements;
    setBackupError(exportForm, 'export', '');
    if (!data.profiles.length) return setBackupError(exportForm, 'export', 'There are no pilgrims to back up yet.');
    if (pass1.value.length < TTDBackup.MIN_PASSPHRASE) return setBackupError(exportForm, 'export', `The passphrase must be at least ${TTDBackup.MIN_PASSPHRASE} characters.`);
    if (pass1.value !== pass2.value) return setBackupError(exportForm, 'export', 'The two passphrases are not the same.');
    try {
      const file = await TTDBackup.lock({ data, learned: await TTDStorage.loadLearned() }, pass1.value);
      const day = new Date().toISOString().slice(0, 10);
      download(`ttd-pilgrims-${day}.ttdbackup`, file);
      exportForm.reset();
      toast(`Backup downloaded (${data.profiles.length} pilgrims). Keep the passphrase safe.`);
    } catch (err) {
      setBackupError(exportForm, 'export', err.message);
    }
  });

  function closePreview() {
    pending = null;
    $('#import-preview').hidden = true;
  }

  importForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    closePreview();
    setBackupError(importForm, 'import', '');
    const file = importForm.elements.file.files[0];
    if (!file) return setBackupError(importForm, 'import', 'Choose the backup file first.');
    if (file.size > 1024 * 1024) return setBackupError(importForm, 'import', 'This file is too big to be a backup from this extension.');
    try {
      const opened = await TTDBackup.unlock(await file.text(), importForm.elements.pass.value);
      const profiles = Array.isArray(opened.data.profiles) ? opened.data.profiles : [];
      if (!profiles.length) throw new Error('This backup has no pilgrims in it.');
      pending = opened;
      const names = profiles.map((p) => String(p.name || '?')).join(', ');
      $('#import-summary').textContent = `Backup opened: ${profiles.length} pilgrim(s): ${names}. `
        + `This laptop has ${data.profiles.length}. "Add" keeps yours and adds the new ones (same ID number = skipped). "Replace" deletes yours and uses the backup.`;
      $('#import-preview').hidden = false;
    } catch (err) {
      setBackupError(importForm, 'import', err.message);
    }
  });

  const sameId = (a, b) => a.idType === b.idType && String(a.idNumber).trim() && String(a.idNumber).trim() === String(b.idNumber).trim();

  async function applyBackup(mode) {
    if (!pending) return;
    const incoming = pending.data;
    const backupProfiles = (incoming.profiles || []).filter((p) => p && typeof p === 'object');
    let added = 0;
    let skipped = 0;
    if (mode === 'replace') {
      if (!confirm(`Delete the ${data.profiles.length} pilgrim(s) on this laptop and use the ${backupProfiles.length} from the backup?`)) return;
      data = { ...data, profiles: backupProfiles.slice(0, TTDStorage.MAX_PROFILES), general: { ...data.general, ...(incoming.general || {}) } };
      added = data.profiles.length;
      await TTDStorage.saveLearned({ ...(await TTDStorage.loadLearned()), ...pending.learned });
    } else {
      const ids = new Set(data.profiles.map((p) => p.id));
      for (const p of backupProfiles) {
        if (data.profiles.some((mine) => sameId(mine, p))) { skipped++; continue; }
        if (data.profiles.length >= TTDStorage.MAX_PROFILES) { skipped++; continue; }
        const copy = { ...p };
        if (!copy.id || ids.has(copy.id)) copy.id = TTDStorage.newId();
        ids.add(copy.id);
        data.profiles.push(copy);
        added++;
      }
      // general details: only fill the ones that are empty here
      const general = { ...data.general };
      Object.entries(incoming.general || {}).forEach(([k, v]) => {
        if (k in general && !String(general[k] || '').trim() && v) general[k] = String(v);
      });
      data.general = general;
      await TTDStorage.saveLearned({ ...pending.learned, ...(await TTDStorage.loadLearned()) });
    }
    await TTDStorage.save(data);
    data = await TTDStorage.load();
    closePreview();
    importForm.reset();
    render();
    renderLearned();
    toast(`Restored: ${added} pilgrim(s) added${skipped ? `, ${skipped} skipped` : ''}.`);
  }

  $('#import-add').addEventListener('click', () => applyBackup('add'));
  $('#import-replace').addEventListener('click', () => applyBackup('replace'));
  $('#import-cancel').addEventListener('click', closePreview);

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
    renderCaptures();
    renderLearned();
    // If anything changes in another tab, show the new version here.
    TTDStorage.onChange(async () => {
      data = await TTDStorage.load();
      render();
      renderCaptures();
      renderLearned();
    });
  }

  start();
})();
