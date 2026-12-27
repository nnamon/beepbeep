/** Runs `fn` when the page goes out of sight: another app, another tab, the screen locked. Returns the way to stop. */
export function whenHidden(fn: () => void): () => void {
  const f = () => {
    if (document.visibilityState === 'hidden') fn();
  };
  document.addEventListener('visibilitychange', f);
  return () => document.removeEventListener('visibilitychange', f);
}
