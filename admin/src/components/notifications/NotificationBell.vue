<script setup>
// The bell in the rail with the number of unread notifications, and the panel «Уведомления» it opens (a drawer).
//   <NotificationBell />      the button; the panel is part of it. The number is asked of the server every 60 seconds (stores/notifications.js).
// The panel: «Все» / «Непрочитанные», «Отметить всё прочитанным», one row per notification (what happened, the details, when). A click on a row marks it read and goes to its
// link: a route of this admin goes through the router, a full address opens in a new tab; a row without a link is only marked read.
// RIGHTS: nothing to check here, the server sends each person only what is meant for him.
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Icon from '@/components/ui/Icon.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { tip } from '@/primevue/tip.js'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useToast } from '@/components/ui/useToast.js'
import { notes, startPolling, stopPolling, openPanel, closePanel, setUnreadOnly, loadList, markRead, markAllRead } from '@/stores/notifications.js'
import { fmtUpdated } from '@/utils/format.js'
import { t } from '@/i18n/index.js'

const router = useRouter()
const toast = useToast()

onMounted(startPolling)
onBeforeUnmount(stopPolling)

const shown = computed(() => (notes.unread > 99 ? '99+' : String(notes.unread)))
const label = computed(() => (notes.unread ? t('core.notes_label_unread', { count: notes.unread }) : t('core.notes_title')))
const LEVELS = { info: t('core.notes_level_info'), warning: t('core.notes_level_warning'), error: t('core.notes_level_error') }
const levelOf = (n) => LEVELS[n.level] || LEVELS.info

// The panel opens only by a click on the bell (a closed Drawer never announces `visible = true`); every way of closing it is closePanel(). The same DOM node of the button stays when the counter changes.
const layer = useLayer({ close: closePanel, scrollLock: true })
function onBell(event) { layer.remember(event.currentTarget); openPanel() }
const TABS = computed(() => [{ value: 'all', label: t('core.notes_all') }, { value: 'unread', label: t('core.notes_unread') }])
function pickTab(v) {
  const unreadOnly = v === 'unread'
  if (!v || unreadOnly === notes.unreadOnly) return // SelectButton announces the same pick again
  setUnreadOnly(unreadOnly)
}

async function go(n) {
  try { await markRead(n) } catch (e) { toast.error((e && e.message) || t('core.notes_mark_failed')) }
  if (!n.link) return
  if (n.link.startsWith('/')) {
    closePanel()
    router.push(n.link)
  } else {
    window.open(n.link, '_blank', 'noopener')
  }
}

async function readAll() {
  try { await markAllRead() } catch (e) { toast.error((e && e.message) || t('core.notes_mark_all_failed')) }
}
</script>

<template>
  <div class="bell-wrap">
    <span class="bell-box">
      <Button class="bell" variant="text" rounded :aria-label="label" aria-haspopup="dialog" :aria-expanded="notes.open" v-tooltip.bottom="tip(label)" @click="onBell">
        <template #icon><Icon name="bell" /></template>
      </Button>
      <Badge v-if="notes.unread" :value="shown" severity="danger" class="itk-bell-n" aria-hidden="true" />
    </span>

    <Drawer
      :visible="notes.open" v-bind="layer.bind" position="right" :header="t('core.notes_title')" class="nt-drawer" :style="{ width: 'min(440px, 100vw)' }" :close-on-escape="false" :block-scroll="true"
      @update:visible="(v) => (v ? openPanel() : closePanel())"
    >
      <div class="nt-bar">
        <SelectButton class="nt-switch" :model-value="notes.unreadOnly ? 'unread' : 'all'" :options="TABS" option-label="label" option-value="value" :allow-empty="false" size="small" :aria-label="t('core.notes_which')" @update:model-value="pickTab">
          <template #option="{ option }">{{ option.label }}<span v-if="option.value === 'unread' && notes.unread" class="nt-cnt">{{ notes.unread }}</span></template>
        </SelectButton>
        <Button variant="text" size="small" :disabled="!notes.unread" :label="t('core.notes_mark_all')" @click="readAll" />
      </div>

      <div v-if="notes.loading && !notes.loaded" aria-busy="true"><div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(6)" :key="r.key" :width="r.width" :height="r.height" /></div></div>
      <Message v-else-if="notes.error" severity="error" :closable="false">{{ notes.error }} <Button size="small" :label="t('core.retry')" @click="loadList()" /></Message>
      <EmptyState v-else-if="!notes.items.length" icon="bell" :title="notes.unreadOnly ? t('core.notes_all_read') : t('core.notes_none')" :text="notes.unreadOnly ? t('core.notes_no_unread') : t('core.notes_empty_hint')" />
      <template v-else>
        <ul class="nt-list">
          <li v-for="n in notes.items" :key="n.id">
            <Button :class="['nt-row', { unread: !n.read }]" variant="text" severity="secondary" @click="go(n)">
              <span class="nt-dot" :data-level="n.level" aria-hidden="true" />
              <span class="nt-main">
                <b>{{ n.title }}<span class="sr"> {{ t(n.read ? 'core.notes_sr_read' : 'core.notes_sr_unread', { level: levelOf(n) }) }}</span></b>
                <span v-if="n.body" class="nt-body">{{ n.body }}</span>
                <span class="muted nt-when">{{ fmtUpdated(n.createdAt) }}</span>
              </span>
              <Icon v-if="n.link" name="chevR" size="s14" />
            </Button>
          </li>
        </ul>
        <p v-if="notes.items.length < notes.total" class="nt-more"><Button variant="outlined" severity="secondary" :loading="notes.more" @click="loadList({ append: true })">{{ t('core.notes_show_more') }}<span class="nt-left">{{ t('core.notes_left', { count: notes.total - notes.items.length }) }}</span></Button></p>
      </template>
    </Drawer>
  </div>
</template>

<style>
.bell-wrap{display:inline-flex}
.bell-box{position:relative;display:inline-flex}
.nt-bar{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;margin-bottom:12px}
.nt-cnt{margin-left:6px;font-variant-numeric:tabular-nums}
.nt-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--hair-2)}
.nt-list li{border-bottom:1px solid var(--hair-2)}
.nt-row.p-button{display:grid;grid-template-columns:10px 1fr 16px;gap:12px;align-items:start;justify-content:stretch;width:100%;height:auto;padding:12px 8px;text-align:left;font:inherit;color:inherit;border-radius:4px}
.nt-row:not(:has(.ic)){grid-template-columns:10px 1fr}
.nt-row.unread{background:var(--sheet-2)}
.nt-dot{width:8px;height:8px;margin-top:6px;border-radius:50%;background:var(--cy)}
.nt-dot[data-level="warning"]{background:var(--amber)}
.nt-dot[data-level="error"]{background:var(--red)}
.nt-row:not(.unread) .nt-dot{opacity:.35}
.nt-main{display:flex;flex-direction:column;gap:2px;min-width:0;font-size:var(--t-sm);font-weight:400}
.nt-main b{font-weight:400}
.nt-row.unread .nt-main b{font-weight:650}
.nt-body{color:var(--ink-2);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.nt-when{font-size:var(--t-xs)}
.nt-more{margin:12px 0 0}
.nt-left{margin-left:8px;color:var(--ink-3);font-weight:400}
</style>
