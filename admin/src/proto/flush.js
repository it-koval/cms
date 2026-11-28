import { nextTick } from 'vue'

/** Waits for pending promises and a render tick (async components, dynamic imports). */
export async function flushPromises() {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}
