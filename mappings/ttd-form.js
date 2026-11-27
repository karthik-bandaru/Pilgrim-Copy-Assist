// Field mapping for the TTD "Pilgrim Details" + "General Details" page.
//
// This is the "translation table": for each detail in a saved profile, how
// to find the matching box on the TTD page.
//
//   selectors : exact CSS selectors, tried first (taken from the real page)
//   labels    : visible label text, used as a backup if TTD renames a field
//   dropdown  : true for TTD's custom dropdowns (you click them yourself)
//   options   : for dropdowns, other spellings the site might use (used
//               when checking that the right choice was picked)
//   typeIt    : true when the site blocks pasting into this box, so you
//               type it yourself (TTD's Age box only lets digits through
//               and blocks Cmd+V)
//
// The same layout was seen on the Accommodation booking page. If
// Angapradakshina or Kalyanotsavam turn out to differ, a separate mapping
// file can be added next to this one.

// `var` (not const) so that injecting this file twice into the same page
// does not cause a "already declared" error.
var TTD_FORM_MAP = {
  pilgrim: {
    name: {
      selectors: ['input[name="fname"]'],
      labels: ['name', 'pilgrim name', 'full name'],
    },
    age: {
      typeIt: true,
      selectors: ['input[name="age"]'],
      labels: ['age'],
    },
    gender: {
      dropdown: true,
      selectors: ['input[name="gender"]'],
      labels: ['gender'],
    },
    idType: {
      dropdown: true,
      selectors: ['input[name="photoIdType"]'],
      labels: ['photo id proof', 'id proof', 'photo id type', 'id type'],
      options: {
        'Aadhaar Card': ['aadhaar card', 'aadhar card', 'aadhaar', 'aadhar'],
        Passport: ['passport'],
      },
    },
    idNumber: {
      selectors: ['input[name="idProofNumber"]'],
      labels: ['photo id number', 'id number', 'id proof number', 'aadhaar number'],
      // TTD locks this box until an ID type is chosen
    },
  },

  // Order matters: ID type must be picked before the ID number box unlocks.
  pilgrimOrder: ['name', 'age', 'gender', 'idType', 'idNumber'],

  general: {
    email: { selectors: ['input[name="emailId"]'], labels: ['email', 'email id'] },
    city: { selectors: ['input[name="city"]'], labels: ['city'] },
    state: { selectors: ['input[name="state"]'], labels: ['state'] },
    country: { selectors: ['input[name="country"]'], labels: ['country'] },
    pincode: { selectors: ['input[name="pincode"]'], labels: ['pincode', 'pin code'] },
  },

  generalOrder: ['email', 'city', 'state', 'country', 'pincode'],
};
