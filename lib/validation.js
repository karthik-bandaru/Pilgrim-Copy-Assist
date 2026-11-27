// TTD form rules, written once and shared by every part of the extension.
//
// The rules come from the real TTD pilgrim page (see test/practice-form):
//   Name   : letters and spaces, max 80
//   Age    : number, max 3 digits
//   Gender : Female / Male / Transgender (custom dropdown)
//   Photo ID Proof : Aadhaar Card / Passport (custom dropdown)
//   Photo Id Number: max 12 characters
//   State/Country  : letters and spaces, max 50
//   City : max 50, Pincode : 6 digits
//
// Checking these when you SAVE a profile means typos are caught at home,
// not in the middle of a fast booking.

const TTDRules = (() => {
  'use strict';

  // Must match the option text shown on the TTD dropdowns exactly.
  const GENDERS = ['Male', 'Female', 'Transgender'];
  const ID_TYPES = ['Aadhaar Card', 'Passport'];

  // ---- Aadhaar check digit (Verhoeff algorithm) ----
  // The last digit of every real Aadhaar number is calculated from the other
  // 11. Checking it catches almost every single-digit typo or swapped pair.
  const VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
  ];
  const VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
  ];

  function verhoeffValid(digits) {
    let c = 0;
    const reversed = digits.split('').reverse();
    for (let i = 0; i < reversed.length; i++) {
      c = VERHOEFF_D[c][VERHOEFF_P[i % 8][Number(reversed[i])]];
    }
    return c === 0;
  }

  // ---- tidy-up helpers ----
  const squeeze = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const digitsOnly = (s) => String(s ?? '').replace(/[\s-]/g, '');

  // ---- pilgrim ----
  // Returns { value: cleaned profile, errors: { field: message } }.
  function checkPilgrim(input) {
    const value = {
      name: squeeze(input.name),
      age: String(input.age ?? '').trim(),
      gender: input.gender || '',
      idType: input.idType || 'Aadhaar Card',
      idNumber: '',
    };
    value.idNumber = value.idType === 'Passport'
      ? digitsOnly(input.idNumber).toUpperCase()
      : digitsOnly(input.idNumber);

    const errors = {};

    if (!value.name) errors.name = 'Please enter the name.';
    else if (!/^[A-Za-z ]+$/.test(value.name)) errors.name = 'Only English letters and spaces (TTD rule). No dots or initials with dots.';
    else if (value.name.length > 80) errors.name = 'Maximum 80 characters.';

    if (!value.age) errors.age = 'Please enter the age.';
    else if (!/^\d{1,3}$/.test(value.age) || Number(value.age) < 1 || Number(value.age) > 120) errors.age = 'Enter an age between 1 and 120.';
    else value.age = String(Number(value.age)); // "07" -> "7"

    if (!GENDERS.includes(value.gender)) errors.gender = 'Please choose a gender.';
    if (!ID_TYPES.includes(value.idType)) errors.idType = 'Please choose an ID type.';

    if (!value.idNumber) {
      errors.idNumber = 'Please enter the ID number.';
    } else if (value.idType === 'Aadhaar Card') {
      if (!/^\d{12}$/.test(value.idNumber)) errors.idNumber = 'Aadhaar must be exactly 12 digits.';
      else if (/^[01]/.test(value.idNumber)) errors.idNumber = 'Aadhaar numbers never start with 0 or 1. Please re-check.';
      else if (!verhoeffValid(value.idNumber)) errors.idNumber = 'This is not a valid Aadhaar number. Please re-check the digits.';
    } else if (value.idType === 'Passport') {
      if (!/^[A-Z][0-9]{7}$/.test(value.idNumber)) errors.idNumber = 'Indian passport number: 1 letter + 7 digits (e.g. A1234567).';
    }

    return { value, errors };
  }

  // ---- general details (filled once per booking) ----
  function checkGeneral(input) {
    const value = {
      email: String(input.email ?? '').trim(),
      city: squeeze(input.city),
      state: squeeze(input.state),
      country: squeeze(input.country),
      pincode: digitsOnly(input.pincode),
    };
    const errors = {};

    if (!value.email) errors.email = 'Please enter the email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) errors.email = 'Please enter a valid email.';

    if (!value.city) errors.city = 'Please enter the city.';
    else if (value.city.length > 50) errors.city = 'Maximum 50 characters.';

    if (!value.state) errors.state = 'Please enter the state.';
    else if (!/^[A-Za-z ]+$/.test(value.state)) errors.state = 'Only letters and spaces (TTD rule).';
    else if (value.state.length > 50) errors.state = 'Maximum 50 characters.';

    if (!value.country) errors.country = 'Please enter the country.';
    else if (!/^[A-Za-z ]+$/.test(value.country)) errors.country = 'Only letters and spaces (TTD rule).';
    else if (value.country.length > 50) errors.country = 'Maximum 50 characters.';

    if (!value.pincode) errors.pincode = 'Please enter the pincode.';
    else if (!/^[1-9]\d{5}$/.test(value.pincode)) errors.pincode = 'Pincode must be 6 digits and not start with 0.';

    return { value, errors };
  }

  // "Aadhaar •••• •••• 9012" — for showing in lists without exposing the number.
  function maskId(idType, idNumber) {
    const last4 = String(idNumber || '').slice(-4);
    return idType === 'Passport' ? `Passport ••••${last4}` : `Aadhaar •••• •••• ${last4}`;
  }

  return { GENDERS, ID_TYPES, checkPilgrim, checkGeneral, maskId, verhoeffValid };
})();
