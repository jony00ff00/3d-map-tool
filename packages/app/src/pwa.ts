/** Registers the service worker that makes the app work offline after the first visit. */
export function registerOffline() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const url = `${import.meta.env.BASE_URL}sw.js`;
  navigator.serviceWorker.register(url, { scope: import.meta.env.BASE_URL, type: 'module' }).catch((e) => {
    console.warn('offline support unavailable:', e);
  });
}
