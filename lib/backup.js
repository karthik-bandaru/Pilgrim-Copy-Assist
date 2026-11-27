// Backup files: move your pilgrims to another laptop (Mac, Windows, Ubuntu).
//
// A backup file is ALWAYS locked with a passphrase you choose, because it
// holds Aadhaar / passport numbers and could end up in Downloads, email or
// a pen drive. Without the passphrase the file is unreadable.
//
// How the lock works (all built into the browser, nothing downloaded):
//   1. Your passphrase is stretched into a 256-bit key with PBKDF2-SHA-256
//      (600,000 rounds, plus a random "salt"), which makes guessing slow.
//   2. The data is encrypted with AES-256-GCM, which also detects any
//      change to the file (a damaged or edited file will not open).
//
// The file contains: pilgrim profiles, general details and taught fields.
// It does NOT contain: which pilgrims are ticked, or captured forms.

const TTDBackup = (() => {
  'use strict';

  const FORMAT = 'ttd-smart-booking-backup';
  const ITERATIONS = 600000;
  const MIN_PASSPHRASE = 8;

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
  const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

  async function keyFrom(passphrase, salt, iterations) {
    const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  }

  // contents: { data, learned }  ->  object to save as the backup file
  async function lock(contents, passphrase) {
    if (String(passphrase).length < MIN_PASSPHRASE) {
      throw new Error(`The passphrase must be at least ${MIN_PASSPHRASE} characters.`);
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await keyFrom(passphrase, salt, ITERATIONS);
    const plain = enc.encode(JSON.stringify(contents));
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    return {
      format: FORMAT,
      version: 1,
      createdAt: new Date().toISOString(),
      kdf: { name: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: toBase64(salt) },
      cipher: { name: 'AES-256-GCM', iv: toBase64(iv) },
      data: toBase64(cipher),
    };
  }

  // file text -> { data, learned }; throws a plain-language Error if it fails
  async function unlock(fileText, passphrase) {
    let file;
    try {
      file = JSON.parse(fileText);
    } catch {
      throw new Error('This is not a backup file from this extension.');
    }
    if (!file || file.format !== FORMAT || file.version !== 1 || !file.kdf || !file.cipher) {
      throw new Error('This is not a backup file from this extension.');
    }
    let plain;
    try {
      const iterations = Number(file.kdf.iterations);
      if (!(iterations >= 100000 && iterations <= 10000000)) throw new Error('bad');
      const key = await keyFrom(passphrase, fromBase64(file.kdf.salt), iterations);
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(file.cipher.iv) }, key, fromBase64(file.data));
    } catch {
      throw new Error('Wrong passphrase, or the file is damaged.');
    }
    const contents = JSON.parse(dec.decode(plain));
    return {
      data: contents.data || {},
      learned: contents.learned && typeof contents.learned === 'object' ? contents.learned : {},
    };
  }

  return { lock, unlock, MIN_PASSPHRASE };
})();
