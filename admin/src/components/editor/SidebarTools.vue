<script setup>
// The buttons at the right of every sidebar header: на весь экран (everywhere but a phone, where the sidebar is already the whole screen) · свернуть.
import { inject } from 'vue'
import Button from 'primevue/button'
import ToggleButton from 'primevue/togglebutton'
import Icon from '@/components/ui/Icon.vue'
import { tip } from '@/primevue/tip.js'
import { t } from '@/i18n/index.js'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'
import { vp } from '@/utils/viewport.js'

const ed = inject(EDITOR_KEY)
const ui = inject(EDITOR_UI_KEY)
</script>

<template>
  <ToggleButton
    v-if="!vp.phone" v-tooltip.bottom="tip(ed.sbFull ? t('editor.tools_shrink_hint') : t('editor.tools_expand_hint'))" class="itk-icon-toggle sb-tool" size="small" data-act="sb-full" :model-value="ed.sbFull"
    :aria-label="ed.sbFull ? t('editor.tools_shrink') : t('editor.tools_expand')" @update:model-value="ui.toggleFull()"
  ><template #icon="{ value }"><Icon :name="value ? 'shrink' : 'expand'" size="s16" /></template></ToggleButton>
  <Button
    v-tooltip.bottom="tip(vp.phone ? t('editor.tools_show_page') : t('editor.tools_collapse_hint'))" class="sb-tool" type="button" variant="text" severity="secondary" size="small"
    :aria-label="vp.phone ? t('editor.tools_show_page') : t('editor.tools_collapse')" @click="ui.collapseSb(true)"
  ><template #icon><Icon :name="vp.phone ? 'eye' : 'panelL'" size="s16" /></template></Button>
</template>
