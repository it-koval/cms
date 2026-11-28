// Translated relation choices, cached separately for every collection and content language.
// Used by the form field (fields/RelationField.vue) and by the relation filter of a list (collections/list/ListFilters.vue). A collection the person may not open or that does not exist gives [].
import { reactive } from 'vue'
import { api } from '@/api/index.js'
import { app } from '@/stores/app.js'
import { getCollectionConfig } from '@/schema/collections.js'
import { setRelationTitle } from '@/utils/fields.js'
import { t } from '@/i18n/index.js'

const cache = reactive({})
const pending = {}
const state = reactive({}) // key -> { busy, error }: for the filter of a list (relationState); the forms do not read it
const keyOf = (to, locale) => JSON.stringify([to, locale])

function startLoad(to, locale, key) {
  state[key] = { busy: true, error: false }
  pending[key] = api.collections.list(to, { locale, onlyTranslated: false }).then((rows) => {
    const cfg = getCollectionConfig(to)
    cache[key] = rows.map((r) => ({ id: String(r.id), title: String((cfg && r[cfg.titleField]) || '').trim() || t('forms.untitled'), translated: r.translated !== false }))
    state[key] = { busy: false, error: false }
  }).catch(() => { cache[key] = []; state[key] = { busy: false, error: true } }).finally(() => { delete pending[key] })
  return pending[key]
}

function build(key, selected) {
  if (!(key in cache)) return []
  const ids = selected.map(String)
  const rows = cache[key]
  return [
    ...rows.filter((r) => r.translated || ids.includes(r.id)).map((r) => r.translated ? [r.id, r.title] : [r.id, t('forms.relation_untranslated', { title: r.title }), { unavailable: true }]),
    ...ids.filter((id) => !rows.some((r) => r.id === id)).map((id) => [id, t('forms.relation_gone'), { unavailable: true }]),
  ]
}

/** Translated choices plus any existing untranslated or deleted selections, which can be removed. */
export function relationOptions(to, locale = app.locale, selected = []) {
  if (!to) return []
  const key = keyOf(to, locale)
  if (!(key in cache) && !pending[key]) startLoad(to, locale, key)
  return build(key, selected)
}

// The filter of a list (SPEC 4.7, 2.2): it must not fire a request while it is drawn, only when the person opens it.
/** The same tuples as relationOptions, from the cache only: no request is started. */
export function peekRelationOptions(to, locale = app.locale, selected = []) {
  return to ? build(keyOf(to, locale), selected) : []
}
/** Starts the request unless the key is cached or the request is on its way. Returns the promise. */
export function loadRelationOptions(to, locale = app.locale) {
  if (!to) return Promise.resolve()
  const key = keyOf(to, locale)
  if (key in cache) return Promise.resolve()
  return pending[key] || startLoad(to, locale, key)
}
/** Forgets the cached answer (and the error), then loads again. */
export function retryRelationOptions(to, locale = app.locale) {
  if (!to) return Promise.resolve()
  const key = keyOf(to, locale)
  if (pending[key]) return pending[key]
  delete cache[key]
  delete state[key]
  return loadRelationOptions(to, locale)
}
/** Reactive { busy, error } of the collection in the language. A failed request still caches [] (the forms behave as before) and sets `error`. */
export function relationState(to, locale = app.locale) {
  return state[keyOf(to, locale)] || { busy: false, error: false }
}
export const relationLoaded = (to, locale = app.locale) => JSON.stringify([to, locale]) in cache

// The title of one record for the title of a repeater row («{bike} · {yearFrom}»): utils/fields.js asks for it by collection and id; '' until the records have arrived (the row then updates on its own, the cache is reactive)
setRelationTitle((to, id) => {
  relationOptions(to)
  return cache[JSON.stringify([to, app.locale])]?.find((r) => r.id === String(id))?.title || ''
})
