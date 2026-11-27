// The ONE place that reads and saves pilgrim data.
//
// Everything is kept in chrome.storage.local:
//   - stays on this computer only (never uploaded, unlike chrome.storage.sync)
//   - websites, including the TTD site, cannot read it
//   - other extensions cannot read it
//
// All data lives under a single key so that the optional passphrase lock
// (Phase 6) can later encrypt it here, without changing any other file.
//
// Saved shape:
// {
//   version: 1,
//   profiles: [ { id, name, age, gender, idType, idNumber }, ... ],
//   general:  { email, city, state, country, pincode }
// }

const TTDStorage = (() => {
  'use strict';

  const KEY = 'ttdData';
  const MAX_PROFILES = 20;

  function emptyData() {
    return {
      version: 1,
      profiles: [],
      general: { email: '', city: '', state: '', country: 'India', pincode: '' },
    };
  }

  // Fill in anything missing, so older or partial saves never break the page.
  function normalize(raw) {
    const data = emptyData();
    if (!raw || typeof raw !== 'object') return data;
    if (Array.isArray(raw.profiles)) {
      data.profiles = raw.profiles
        .filter((p) => p && typeof p === 'object')
        .map((p) => ({
          id: String(p.id || newId()),
          name: String(p.name || ''),
          age: String(p.age || ''),
          gender: String(p.gender || ''),
          idType: String(p.idType || 'Aadhaar Card'),
          idNumber: String(p.idNumber || ''),
        }));
    }
    if (raw.general && typeof raw.general === 'object') {
      Object.keys(data.general).forEach((k) => {
        if (raw.general[k] != null) data.general[k] = String(raw.general[k]);
      });
    }
    return data;
  }

  function newId() {
    return crypto.randomUUID();
  }

  async function load() {
    const result = await chrome.storage.local.get(KEY);
    return normalize(result[KEY]);
  }

  async function save(data) {
    await chrome.storage.local.set({ [KEY]: normalize(data) });
  }

  // ---- which pilgrims are ticked for the current booking ----
  // Stored separately: just a list of profile ids, in no particular order
  // (fill order always follows the order on the Profiles page).
  // It holds no personal details, so it never needs the passphrase lock.
  const SELECTION_KEY = 'ttdSelection';

  async function loadSelection() {
    const result = await chrome.storage.local.get(SELECTION_KEY);
    const ids = result[SELECTION_KEY];
    return Array.isArray(ids) ? ids.map(String) : [];
  }

  async function saveSelection(ids) {
    await chrome.storage.local.set({ [SELECTION_KEY]: ids.map(String) });
  }

  // ---- fields taught by the user (teach mode) ----
  // { "pilgrim.age": { selectors: ['input[name="age2"]'] }, ... }
  // Only describes WHERE boxes are on the page — no personal details.
  const LEARNED_KEY = 'ttdLearned';

  async function loadLearned() {
    const result = await chrome.storage.local.get(LEARNED_KEY);
    const learned = result[LEARNED_KEY];
    return learned && typeof learned === 'object' ? learned : {};
  }

  async function saveLearned(learned) {
    await chrome.storage.local.set({ [LEARNED_KEY]: learned });
  }

  // ---- captured form layouts (no values, just the structure) ----
  const CAPTURES_KEY = 'ttdCaptures';
  const MAX_CAPTURES = 10;

  async function loadCaptures() {
    const result = await chrome.storage.local.get(CAPTURES_KEY);
    return Array.isArray(result[CAPTURES_KEY]) ? result[CAPTURES_KEY] : [];
  }

  async function addCapture(capture) {
    const list = await loadCaptures();
    list.unshift({ ...capture, id: newId() });
    await chrome.storage.local.set({ [CAPTURES_KEY]: list.slice(0, MAX_CAPTURES) });
  }

  async function saveCaptures(list) {
    await chrome.storage.local.set({ [CAPTURES_KEY]: list });
  }

  // Call `callback` whenever saved data changes (e.g. from another tab).
  function onChange(callback) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[KEY] || changes[SELECTION_KEY] || changes[LEARNED_KEY] || changes[CAPTURES_KEY]) callback();
    });
  }

  return {
    load, save, loadSelection, saveSelection,
    loadLearned, saveLearned, loadCaptures, addCapture, saveCaptures,
    onChange, newId, MAX_PROFILES,
  };
})();
