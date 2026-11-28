<script setup>
// The inside of the rail (SPEC 4.4.5): the site block, the content language, the menu, the user line and the product mark. ONE markup for the permanent column of a desktop and for the Drawer
// of a phone and a tablet (AppLayout puts it in a `nav` in either place), so nothing is written twice.
// The menu is data and AppLayout decides what is lit: `rows` (heading | link | sub), `activeKey`. The menu stays our own markup (links, SPEC exception И14); the number of a link is a Badge.
//   bell            the bell of notifications in the corner of the site block (a desktop; below 1200 px it is in the top bar)
//   hide-language   the content language is in the top bar (a phone), not in the rail
// Event `profile`: the name area was pressed («Мой профиль»); AppLayout closes the drawer and opens the dialog.
import Avatar from 'primevue/avatar'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import Icon from '@/components/ui/Icon.vue'
import LanguageSelect from '@/components/ui/LanguageSelect.vue'
import NotificationBell from '@/components/notifications/NotificationBell.vue'
import { app, switchContentLocale } from '@/stores/app.js'
import { tip } from '@/primevue/tip.js'
import { isMulti } from '@/utils/locales.js'
import { logoutUrl } from '@/api/http.js'
import { themeLogo, themeName } from '@/utils/theme.js'
import { initialsOf, siteOrigin } from '@/utils/format.js'
import { t } from '@/i18n/index.js'

defineProps({
  rows: { type: Array, required: true },
  activeKey: { type: String, default: '' },
  bell: { type: Boolean, default: false },
  hideLanguage: { type: Boolean, default: false },
})
const emit = defineEmits(['profile'])

const logo = themeLogo() // the admin's own logo from the developer's config (itk_cms.admin.theme.logo); none = the built-in mark
const productName = themeName() // the name beside it (itk_cms.admin.theme.name); none = ITK CMS
const badgeOf = (it) => (it.key in app.badges ? app.badges[it.key] : it.badge)
// the server ends the session and shows its login page
const onLogout = () => window.location.assign(logoutUrl())
</script>

<template>
  <div class="site-id">
    <NotificationBell v-if="bell" />
    <div class="nm">{{ app.siteInfo.name }}</div>
    <div class="dm">{{ app.siteInfo.domain }}</div>
    <Button as="a" class="open" variant="text" size="small" :href="siteOrigin(app.siteInfo.domain)" target="_blank" rel="noopener">
      <span>{{ t('core.nav_open_site') }}</span><Icon name="external" size="s14" />
    </Button>
  </div>

  <div v-if="isMulti() && !hideLanguage" class="lang-sw">
    <LanguageSelect :model-value="app.locale" :languages="app.languages.list" :label="t('core.nav_content_language')" show-label variant="rail" @update:model-value="switchContentLocale" />
  </div>

  <div class="nav">
    <template v-for="r in rows" :key="r.key">
      <div v-if="r.type === 'head'" class="nav-h"><Icon v-if="r.icon" :name="r.icon" size="s14" /><span>{{ r.label }}</span></div>
      <div v-else-if="r.type === 'sub'" class="sub">
        <router-link v-for="it in r.items" :key="it.key" v-slot="{ href, navigate }" :to="it.to" custom>
          <a :href="href" :aria-current="activeKey === it.key ? 'page' : undefined" @click="navigate">{{ it.label }}</a>
        </router-link>
      </div>
      <router-link v-else v-slot="{ href, navigate }" :to="r.item.to" custom>
        <a :href="href" :aria-current="activeKey === r.item.key ? 'page' : undefined" @click="navigate">
          <Icon :name="r.item.icon || 'doc'" /><span>{{ r.item.label }}</span><Badge v-if="badgeOf(r.item)" :value="badgeOf(r.item)" :aria-label="t('core.nav_badge_new', { count: badgeOf(r.item) })" />
        </a>
      </router-link>
    </template>
  </div>

  <div class="rail-foot">
    <div v-if="app.user" class="userline">
      <Button v-tooltip.bottom="tip(t('core.nav_my_profile'))" class="who" variant="text" aria-haspopup="dialog" @click="emit('profile')">
        <Avatar :label="initialsOf(app.user.name)" shape="circle" :style="{ width: '28px', height: '28px', fontSize: '11px' }" aria-hidden="true" />
        <span class="who-t"><b>{{ app.user.name }}</b><i>{{ app.user.roleName }}</i></span>
      </Button>
      <Button class="out" variant="text" size="small" :label="t('core.nav_logout')" @click="onLogout" />
    </div>
    <div class="brand">
      <img v-if="logo" class="brand-logo" :src="logo" alt="">
      <svg v-else viewBox="0 0 20 20" aria-hidden="true" style="color:var(--brand)"><rect x="1" y="1" width="18" height="18" rx="3" style="fill:var(--brand-ink)" /><rect x="4" y="4" width="12" height="3.2" rx=".8" fill="currentColor" /><rect x="4" y="8.6" width="12" height="3.2" rx=".8" fill="currentColor" opacity=".6" /><rect x="4" y="13.2" width="12" height="3" rx=".8" fill="currentColor" opacity=".3" /></svg>
      <span><b>{{ productName }}</b></span>
    </div>
  </div>
</template>
