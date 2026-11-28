// jsdom lacks window.matchMedia (Select, MultiSelect and others call it in `mounted`); a tiny stand-in for the tests.
export function installMatchMedia(matches = false) {
  if (typeof window.matchMedia === 'function') return
  window.matchMedia = (query) => ({
    matches, media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  })
}
