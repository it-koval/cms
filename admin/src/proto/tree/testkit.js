// Helpers for the P3 tests (jsdom has no DataTransfer or DragEvent, so drag events are plain Events with a fake `dataTransfer`).
import { defineComponent, h, ref } from 'vue'
import ProtoTree from './ProtoTree.vue'

export function fakeDataTransfer(initial = {}) {
  const store = { ...initial }
  return {
    get types() { return Object.keys(store) },
    setData(k, v) { store[k] = String(v) },
    getData(k) { return store[k] || '' },
    setDragImage() {},
    effectAllowed: 'uninitialized',
    dropEffect: 'none',
  }
}

export function fire(el, type, { dataTransfer, clientY = 0, altKey = false, key = '', code = '', relatedTarget = null, bubbles = true } = {}) {
  const ev = new Event(type, { bubbles, cancelable: true })
  Object.assign(ev, { dataTransfer, clientY, altKey, key, code, relatedTarget })
  el.dispatchEvent(ev)
  return ev
}

/** Gives every `.p-tree-node-content` a 40px tall box at y = 0 (jsdom has no layout): clientY 5 = top quarter (-1), 20 = middle (0), 35 = bottom quarter (1). */
export function layoutRows(root) {
  root.querySelectorAll('[data-pc-section="nodecontent"]').forEach((el) => {
    el.getBoundingClientRect = () => ({ top: 0, left: 0, right: 300, bottom: 40, width: 300, height: 40, x: 0, y: 0 })
  })
}

export const Y = { before: 5, inside: 20, after: 35 }

export const row = (root, id) => [...root.querySelectorAll('.pt-row')].find((el) => el.dataset.id === String(id))
export const content = (root, id) => row(root, id).closest('[data-pc-section="nodecontent"]')
export const grip = (root, id) => row(root, id).querySelector('.pt-grip')
export const lock = (root, id) => row(root, id).querySelector('.pt-lock')
export const item = (root, id) => row(root, id).closest('[role="treeitem"]')
export const order = (root) => [...root.querySelectorAll('.pt-row')].map((el) => el.dataset.id)

/** A drag by the handle: dragstart, dragover at a height, drop, dragend. Returns the dragover event (its dropEffect tells what the browser would show). */
export function dragRow(root, dragId, dropId, where, { drop = true } = {}) {
  layoutRows(root)
  const dataTransfer = fakeDataTransfer()
  fire(grip(root, dragId), 'dragstart', { dataTransfer })
  const over = fire(content(root, dropId), 'dragover', { dataTransfer, clientY: Y[where] })
  if (drop) fire(content(root, dropId), 'drop', { dataTransfer, clientY: Y[where] })
  fire(grip(root, dragId), 'dragend', { dataTransfer })
  return over
}

/**
 * A parent that does what the real screens do: takes `move`, "saves", gives the new tree back (apply: false = refuses to apply, to see that Tree itself changed nothing).
 * `api` gets { tree (ref to ProtoTree), nodes (ref), moves, invalids }.
 */
export function harness({ nodes, props = {}, apply = true, slot = null, api = {} }) {
  api.moves = []
  api.invalids = []
  api.nodes = ref(nodes)
  api.tree = ref(null)
  return defineComponent({
    setup() {
      return () => h(ProtoTree, {
        ref: api.tree, nodes: api.nodes.value, ...props,
        onMove: (e) => { api.moves.push(e); if (apply) api.nodes.value = e.nodes },
        onInvalid: (r) => api.invalids.push(r),
      }, slot ? { default: slot } : {})
    },
  })
}
