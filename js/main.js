'use strict';
/**
 * main.js – startup. Loaded last, after all other modules.
 */

/** First render. */
render();
{
  const c = hashCode();
  if (c) startWatch(c);
  else if (S.liveOn && S.lc) startLive(true);
}

/** Follow links opened while the app is already open. */
window.addEventListener('hashchange', () => {
  const c = hashCode();
  if (c && c !== wcode) startWatch(c);
});

/** Offline support (only over HTTPS, i.e. on the published site). */
if ('serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); // always check for a new sw.js.catch(() => {});
