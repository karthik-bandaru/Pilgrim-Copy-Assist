// Key names for the computer this runs on, so the hints are right on
// every system:
//   Mac            : Option + V to start, ⌘V to paste
//   Windows/Ubuntu : Alt + V to start,    Ctrl+V to paste
// (The shortcut itself is the same physical key on all of them: the key
// next to the space bar, Option on a Mac and Alt elsewhere, plus V.)

// `var` so that injecting this file twice does not cause an error.
var TTDKeys = (() => {
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
  const isMac = /mac/i.test(platform);
  return {
    isMac,
    next: isMac ? '⌥ Option' : 'Alt',     // first key of the "next box" shortcut
    nextShort: isMac ? '⌥V' : 'Alt+V',
    nextFull: isMac ? 'Option+V' : 'Alt+V',
    paste: isMac ? '⌘V' : 'Ctrl+V',
  };
})();
