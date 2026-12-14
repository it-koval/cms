<script setup>
// Sidebar mode «Добавить секцию»: the block library by group, each with a silhouette. Picking inserts at the marked place.
import { computed, inject } from 'vue'
import Button from 'primevue/button'
import SelectButton from 'primevue/selectbutton'
import SchemaEmptyNote from '@/components/ui/SchemaEmptyNote.vue'
import Silhouette from '@/components/ui/Silhouette.vue'
import { t } from '@/i18n/index.js'
import { groupLabel, sectionLibrary } from '@/schema/sections.js'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

const ed = inject(EDITOR_KEY)
const ui = inject(EDITOR_UI_KEY)
const groups = computed(() => sectionLibrary())
const tabs = computed(() => [{ v: '', l: t('editor.lib_all') }, ...groups.value.map((g) => ({ v: g.group, l: groupLabel(g.group) }))])
// SelectButton gives null for a click on the picked one unless allowEmpty is off; the model is written only by a real change
const pickGroup = (v) => { if (v != null && v !== ed.libGrp) ed.libGrp = v }
const shown = computed(() => groups.value.filter((g) => !ed.libGrp || g.group === ed.libGrp))
</script>

<template>
  <div v-if="!ed.canAdd" id="sbBody" class="sb-body"><p class="sb-help">{{ t('editor.lib_no_sections', { name: ed.template.name }) }}</p></div>
  <div v-if="ed.canAdd && !groups.length" id="sbBody" class="sb-body"><SchemaEmptyNote /></div>
  <div v-if="ed.canAdd && groups.length" class="lib-tabs">
    <SelectButton :model-value="ed.libGrp || ''" :options="tabs" option-value="v" option-label="l" :allow-empty="false" size="small" :pt="{ root: { 'aria-label': t('editor.lib_categories') } }" @update:model-value="pickGroup" />
  </div>
  <div v-if="ed.canAdd && groups.length" id="sbBody" class="sb-body">
    <section v-for="g in shown" :key="g.group" class="lib-g">
      <h3>{{ groupLabel(g.group) }}</h3>
      <Button v-for="i in g.items" :key="i.key" type="button" class="lib-i" variant="text" severity="secondary" plain @click="ui.pickType(i.key)">
        <span class="lib-sl"><Silhouette :type="i.key" :w="184" :h="92" fit="meet" /></span>
        <span class="lib-tx"><b>{{ i.name }}</b><span>{{ i.about }}</span></span>
      </Button>
    </section>
  </div>
</template>
