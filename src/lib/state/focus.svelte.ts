// While a round, an exercise or a QSO runs, a phone held upright gives it the
// whole screen: the header and the tab bar go (App.svelte), and the drill's own
// Back and Stop are the way out. Wider screens look the same as before.

let holders = 0;

/** Call it from an effect while something runs; what it returns ends it. */
export function drillFocus(): () => void {
  holders++;
  document.documentElement.dataset.focus = 'drill';
  // Start may have been pressed at the end of a long list of options.
  if (holders === 1 && window.scrollY > 0) window.scrollTo(0, 0);
  return () => {
    if (--holders === 0) delete document.documentElement.dataset.focus;
  };
}
