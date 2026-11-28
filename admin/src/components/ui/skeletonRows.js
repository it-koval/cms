// The rows of a loading placeholder as data (SPEC 4.4.3, replaces Skeleton.vue). Use with the PrimeVue Skeleton:
//   <div class="sk-wrap" aria-busy="true" :aria-label="t('ui.loading')">
//     <Skeleton v-for="row in skeletonRows(5)" :key="row.key" :width="row.width" :height="row.height" />
//   </div>
// The widths and heights are those of the old component: the widths repeat in a cycle of six, every third row (the first, the fourth, ...) is 18 px high, the others 14 px.
export const SKELETON_WIDTHS = [40, 100, 82, 94, 60, 88]

/** `count` rows: [{ key, width: '82%', height: '14px' }, ...]. */
export function skeletonRows(count = 5) {
  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    key: i + 1,
    width: `${SKELETON_WIDTHS[i % SKELETON_WIDTHS.length]}%`,
    height: i % 3 === 0 ? '18px' : '14px',
  }))
}
