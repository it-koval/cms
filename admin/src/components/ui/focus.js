// The old home of useOverlay (SPEC 7.1): the mechanism lives in overlayStack.js now. This file only re-exports it for Modal.vue, Drawer.vue and Popover.vue
// and goes away with them on stage 8.
export { useOverlay } from './overlayStack.js'
