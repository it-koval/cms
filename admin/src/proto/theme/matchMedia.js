// jsdom has no window.matchMedia and PrimeVue's Select calls it when it mounts (orientation listener). A browser always has it; this stand-in matches nothing.
export function ensureMatchMedia() {
  if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })
  }
}
ensureMatchMedia()
