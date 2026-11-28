// The global styles live in CSS layers (SPEC 3.3), the styles of the components do not, and a rule outside a layer beats a rule in a layer whatever its specificity.
// A pair of rules that used to be decided by specificity in favour of the global one is a regression in waiting. This test runs the search (layerConflicts.lib.js)
// and fails on every pair that is neither fixed in the component (a rule that repeats the override) nor on the list below.
import { describe, expect, it } from 'vitest'
import { collect, findConflicts, key } from './layerConflicts.lib.js'

// Pairs checked by hand and found harmless. Each entry: the id printed by the test and why the two rules never decide one element (or give the same result).
// Add an entry only after reading both rules and the markup; a pair that really changed the look is fixed in the component instead.
const HARMLESS = {
  'src/styles/editor.css: #editor[data-dev=phone] .pv-wrap  <>  src/components/editor/FullPreview.vue: .fp-st :deep(.pv-wrap)': 'FullPreview teleports itself to <body>, so its .pv-wrap is never inside #editor',
  'src/components/ui/readOnly.css: .ro-zone .p-button:not(.keep)  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'the rows of the notification panel are in a Drawer in <body>, never inside a read-only zone (.ro-zone is a form of a screen)',
  'src/styles/editor.css: .imgf .btns .p-select  <>  src/components/ui/FilterSheet.vue: .fs-body .p-select': '.imgf is the image field of a form, .fs-body the filter sheet of a list: no select is in both',
  'src/styles/prime.css: a.p-button:hover  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'a.p-button is a Button drawn as a link (as="a"); a row of the notification panel is a plain <button>, never an <a>',
  'src/styles/prime.css: a.p-button:visited  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'a.p-button is a Button drawn as a link (as="a"); a row of the notification panel is a plain <button>, never an <a>',
  'src/styles/prime.css: a.p-button:focus-visible  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'a.p-button is a Button drawn as a link (as="a"); a row of the notification panel is a plain <button>, never an <a>',
  'src/styles/prime.css: .bell.p-button:focus-visible  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'the bell and a row of the panel are two different buttons (the row is in the Drawer in <body>)',
  'src/styles/prime.css: .bell.p-button:hover  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'same: the bell and a row of the panel are two different buttons',
  'src/styles/prime.css: .field .revert.p-button  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'the revert link of a form field is never a row of the notification panel',
  'src/styles/prime.css: .rep-h .rep-grip.p-button  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'the handle of a repeater block is never a row of the notification panel',
  'src/styles/prime.css: .rep-h .rep-grip.p-button:active  <>  src/components/collections/CollectionList.vue: .cl-handle.p-button': '.rep-h is a repeater block of a form, .cl-handle the handle of a card in the order mode of a list: no button is in both',
  'src/styles/prime.css: .userline .p-button.who  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'the user line of the rail never holds a row of the notification panel',
  'src/styles/prime.css: .userline .p-button:hover  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'same: the user line of the rail never holds a row of the notification panel',
  'src/styles/prime.css: @media (max-width:767px) .ed-top .p-toolbar.ed-sub .p-togglebutton  <>  src/components/collections/list/CalendarView.vue: @media (max-width: 767px) .cv-mode :deep(.p-togglebutton)': 'the Form/Preview switch lives only in the editor top bar (.ed-top), the calendar mode switch only on the collection list: never the same toggle',
  'src/styles/prime.css: @media (max-width:767px) .ed-top .p-toolbar.ed-sub .p-togglebutton  <>  src/components/history/HistoryDrawer.vue: .hd-lang :deep(.p-togglebutton)': 'same: the history drawer is teleported to <body>, outside the editor top bar',
  'src/styles/prime.css: @media (max-width:767px) .ed-top .p-toolbar.ed-sub .p-togglebutton  <>  src/views/TrashView.vue: @media (max-width: 767px) .tr-bar :deep(.p-togglebutton)': 'same: the trash screen has no editor top bar',
  'src/styles/prime.css: .itk-ed-sb .sb-back.p-button  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'sb-back sits only in the editor sidebar, nt-row only in the notifications popover: no button has both classes',
  'src/styles/prime.css: .itk-ed-sb .sb-tool.p-button  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'same: editor sidebar tools and notification rows are different buttons',
  'src/styles/prime.css: .ol-row .ol-go.p-button  <>  src/components/notifications/NotificationBell.vue: .nt-row.p-button': 'same: the outline row button of the editor is never a notification row',
  'src/styles/prime.css: .mdi .pic .pdf.p-tag  <>  src/components/media/MediaDrawer.vue: .md-pdf.p-tag': '.mdi is a tile of the grid, .md-pdf the preview in the card of a file: the card is not inside a tile',
  'src/styles/prime.css: .mdi .pic .pdf.p-tag  <>  src/components/ui/LangChip.vue: .lc :deep(.p-tag)': 'a language chip is never inside a media tile',
  'src/styles/prime.css: .p-button.mdi:not(:disabled):hover  <>  src/components/collections/CollectionList.vue: .cl-cmore.p-button': '.mdi is a media tile button (MediaView, picker), .cl-cmore the more button of a collection card: never one button',
  'src/styles/prime.css: .p-button.mdi:not(:disabled):hover  <>  src/views/TodayView.vue: .all.p-button': 'same: the «all requests» link button of Today is never a media tile',
  'src/styles/prime.css: .mdi .pic .pdf.p-tag  <>  src/components/collections/CollectionList.vue: .cl-pos.p-tag': 'the PDF tag sits inside a media tile, the position tag inside a collection card: never the same Tag',
  'src/styles/prime.css: @media (max-width:767px) .ed-top .p-toolbar.ed-sub .p-togglebutton  <>  src/components/settings/MenuRow.vue: .mr-kind :deep(.p-togglebutton)': 'the Form/Preview switch lives only in the editor top bar, the link kind switch only in a menu row of the settings: never the same toggle',
  'src/styles/prime.css: .mdi .pic .pdf.p-tag  <>  src/components/settings/SettingsFormTab.vue: .sf-cap :deep(.p-tag)': 'the PDF tag sits inside a media tile, the caption tag inside a settings form tab: never the same Tag',
}

describe('CSS layers: the winner of a pair of rules did not change (SPEC 3.3)', () => {
  const found = findConflicts()
  const ids = found.map((c) => key(c.layered, c.unlayered))

  it('every pair where a layered global rule used to win is fixed in the component or listed as harmless', () => {
    const unknown = found.filter((c) => !(key(c.layered, c.unlayered) in HARMLESS))
    const text = unknown.map((c) => `${c.props.join(', ')}\n  layered   ${c.layered.file}:${c.layered.line} ${c.layered.media} ${c.layered.selector}\n  unlayered ${c.unlayered.file}:${c.unlayered.line} ${c.unlayered.media} ${c.unlayered.selector}\n  id: ${key(c.layered, c.unlayered)}`).join('\n')
    expect(unknown.length, `a rule outside a layer now beats a layered one. Repeat the override in the component (see NotificationBell.vue) or, if the two never meet, list the id in HARMLESS with the reason:\n${text}`).toBe(0)
  })

  it('the harmless list has no stale entries', () => {
    expect(Object.keys(HARMLESS).filter((id) => !ids.includes(id))).toEqual([])
  })

  it('the search itself: finds the bell (a global <style>: a scoped one gets +1 from [data-v] and ties), and stops finding it once the component repeats the override', () => {
    const layered = collect('@media (max-width:1199px){.appbar .bell{width:44px;height:44px}}', 'a.css', { layered: true, scoped: false })
    const broken = collect('.bell{width:34px;height:34px}', 'Bell.vue', { layered: false, scoped: false })
    const fixed = collect('.bell{width:34px;height:34px}@media (max-width:1199px){.appbar .bell{width:44px;height:44px}}', 'Bell.vue', { layered: false, scoped: false })
    expect(findConflicts({ layered, unlayered: broken }).map((c) => c.props)).toEqual([['height', 'width']])
    expect(findConflicts({ layered, unlayered: fixed })).toEqual([])
    // a different context (no shared class) and an equal value are not conflicts
    expect(findConflicts({ layered, unlayered: collect('.other{width:34px}', 'B.vue', { layered: false, scoped: false }) })).toEqual([])
    expect(findConflicts({ layered, unlayered: collect('.bell{width:44px;height:44px}', 'B.vue', { layered: false, scoped: false }) })).toEqual([])
  })
})
