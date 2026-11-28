<script setup>
// Prototype group "fields" (П4). Everything here is a DEMO for the browser check; the proofs are the vitest files next to it.
import { computed, onMounted, reactive, ref } from 'vue'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Select from 'primevue/select'
import MultiSelect from 'primevue/multiselect'
import Listbox from 'primevue/listbox'
import AutoComplete from 'primevue/autocomplete'
import DatePicker from 'primevue/datepicker'
import Checkbox from 'primevue/checkbox'
import ToggleSwitch from 'primevue/toggleswitch'
import RadioButton from 'primevue/radiobutton'
import Slider from 'primevue/slider'
import ColorPicker from 'primevue/colorpicker'
import FileUpload from 'primevue/fileupload'
import Button from 'primevue/button'
import { fieldBind } from './fieldPt.js'
import { fromDate, toDate } from './dateAdapter.js'
import { installMatchMedia } from './setup.js'
import OtpField from './OtpField.vue'
import RepeaterDemo from './RepeaterDemo.vue'

installMatchMedia() // no-op in a browser; lets the shared scaffold test mount this page in jsdom
const invalid = ref(true)
const f = reactive({
  text: 'Hello', num: '5', pass: 'secret', sel: 'a', selNone: '', selGone: 'gone', multi: ['a'], list: ['b'], auto: '', date: '2026-03-29', dateEdge: '2026-12-31',
  check: true, tog: false, radio: 'x', slide: 30, color: '#FF8800', otp: '',
})
const options = [{ label: 'Not chosen', value: '' }, { label: 'Alpha', value: 'a' }, { label: 'Beta', value: 'b' }, { label: 'Gone page (unavailable)', value: 'gone', disabled: true }]
const plain = options.slice(1, 3)
const sel = { optionLabel: 'label', optionValue: 'value', optionDisabled: 'disabled' }
const suggestions = ref([])
const search = (e) => { suggestions.value = ['Home', 'About', 'Contact', 'Blog'].filter((s) => s.toLowerCase().includes(e.query.toLowerCase())) }
const labelOf = (v) => options.find((o) => o.value === v)?.label ?? `(deleted) ${v}`

const dateModel = (key) => computed({ get: () => toDate(f[key]), set: (v) => { f[key] = fromDate(v) } })
const date = dateModel('date')
const dateEdge = dateModel('dateEdge')

const bind = (kind, id, extra = {}) => fieldBind(kind, { id, name: id, invalid: invalid.value, describedby: `${id}_h`, labelledby: `${id}_l`, autocomplete: 'off', ...extra })

// NumberField contract: '' or Number
const numberOut = computed(() => (f.num === '' ? "''" : Number(f.num)))

// Items for the repeater
const items = reactive([{ _id: 'a1', title: 'First block' }, { _id: 'a2', title: 'Second block' }, { _id: 'a3', title: 'Third block' }])
const open = ref('a1')
const ro = ref(false)
const reorder = (next) => { items.splice(0, items.length, ...next) }

// File uploads
const picked = ref([])
const upGallery = ref(null)
const onChooseKey = (e) => { if (e.code === 'Space') upGallery.value?.choose() }
const onUploader = (e) => { picked.value = e.files.map((x) => `${x.name} (${x.type || '?'})`); upGallery.value?.clear() }

// 2FA
const submitted = ref('')
const computedFonts = reactive({})
onMounted(() => {
  const read = (sel, key) => { const el = document.querySelector(sel); if (el) computedFonts[key] = getComputedStyle(el).fontSize + ' / ' + Math.round(el.getBoundingClientRect().height) + 'px high' }
  read('.p-datepicker-input', 'datepicker input')
  read('.p-select-label', 'select')
  read('.p-inputtext', 'input text')
})
</script>

<template>
  <section class="pf">
    <h2>fields (P4)</h2>
    <p class="note">
      Proofs are in <code>admin/src/proto/fields/*.test.js</code> (vitest, jsdom). This page is for what jsdom cannot show: sizes, focus ring, touch, the real picker and the real Space key.
      <label class="inv"><input v-model="invalid" type="checkbox"> show fields as invalid</label>
    </p>
    <p class="note">Computed size (font / height): <span v-for="(v, k) in computedFonts" :key="k" class="chip">{{ k }}: {{ v }}</span> (on 375 px the font must be 16 px so iOS does not zoom)</p>

    <div class="grid">
      <div class="fld">
        <label id="t_l" for="t">Text <small>(click the label: focuses the input)</small></label>
        <InputText v-model="f.text" v-bind="bind('inputtext', 't')" fluid />
        <small id="t_h" class="help">help text t_h</small>
      </div>

      <div class="fld">
        <label id="n_l" for="n">Number (type=number)</label>
        <InputText v-model="f.num" type="number" min="0" max="10" inputmode="numeric" v-bind="bind('inputtext', 'n')" fluid />
        <small id="n_h" class="help">model "{{ f.num }}" becomes {{ numberOut }}</small>
      </div>

      <div class="fld">
        <label id="p_l" for="p">Password</label>
        <Password v-model="f.pass" :feedback="false" toggle-mask fluid v-bind="bind('password', 'p', { autocomplete: 'current-password' })" />
        <small id="p_h" class="help">p_h</small>
      </div>

      <div class="fld">
        <label id="s_l" for="s">Select (labelId; click the label)</label>
        <Select v-model="f.sel" :options="plain" v-bind="{ ...sel, ...bind('select', 's') }" fluid append-to="body" />
        <small id="s_h" class="help">value {{ JSON.stringify(f.sel) }}</small>
      </div>

      <div class="fld">
        <label id="s2_l" for="s2">Select with "" option and slot #value</label>
        <Select v-model="f.selNone" :options="options" v-bind="{ ...sel, ...bind('select', 's2') }" fluid append-to="body">
          <template #value="{ placeholder }">{{ labelOf(f.selNone) ?? placeholder }}</template>
        </Select>
        <small id="s2_h" class="help">value {{ JSON.stringify(f.selNone) }}; pick "Not chosen": label must read "Not chosen" (slot), the plain Select below shows blank (finding)</small>
      </div>

      <div class="fld">
        <label id="s3_l" for="s3">Same, without the slot (stock 4.5.5)</label>
        <Select v-model="f.selNone" :options="options" v-bind="{ ...sel, ...bind('select', 's3') }" fluid append-to="body" />
      </div>

      <div class="fld">
        <label id="s4_l" for="s4">Selected unavailable option (#value finds it)</label>
        <Select v-model="f.selGone" :options="options" v-bind="{ ...sel, ...bind('select', 's4') }" fluid append-to="body">
          <template #value>{{ labelOf(f.selGone) }}</template>
        </Select>
      </div>

      <div class="fld">
        <label id="m_l" for="m">MultiSelect</label>
        <MultiSelect v-model="f.multi" :options="plain" v-bind="{ ...sel, ...bind('multiselect', 'm') }" fluid append-to="body" display="chip" />
        <small id="m_h" class="help">m_h</small>
      </div>

      <div class="fld">
        <label id="l_l">Listbox multiple + checkmark</label>
        <Listbox v-model="f.list" :options="plain" multiple checkmark :meta-key-selection="false" v-bind="{ ...sel, ...bind('listbox', 'l') }" fluid />
        <small id="l_h" class="help">l_h</small>
      </div>

      <div class="fld">
        <label id="a_l" for="a">AutoComplete</label>
        <AutoComplete v-model="f.auto" :suggestions="suggestions" dropdown fluid append-to="body" v-bind="bind('autocomplete', 'a')" @complete="search" />
        <small id="a_h" class="help">a_h</small>
      </div>

      <div class="fld">
        <label id="d_l" for="d">DatePicker (string YYYY-MM-DD)</label>
        <DatePicker v-model="date" date-format="yy-mm-dd" show-button-bar manual-input show-icon icon-display="input" append-to="body" fluid v-bind="bind('datepicker', 'd')" />
        <small id="d_h" class="help">model "{{ f.date }}"; Date.toISOString() would be "{{ date ? date.toISOString() : '' }}"</small>
      </div>

      <div class="fld">
        <label id="d2_l" for="d2">DatePicker, day on the boundary</label>
        <DatePicker v-model="dateEdge" date-format="yy-mm-dd" show-button-bar manual-input append-to="body" fluid v-bind="bind('datepicker', 'd2')" />
        <small id="d2_h" class="help">model "{{ f.dateEdge }}" (browser time zone {{ Intl.DateTimeFormat().resolvedOptions().timeZone }})</small>
      </div>

      <div class="fld row">
        <Checkbox v-model="f.check" binary v-bind="bind('checkbox', 'c')" />
        <label id="c_l" for="c">Checkbox</label>
        <ToggleSwitch v-model="f.tog" v-bind="bind('toggleswitch', 'tg')" />
        <label id="tg_l" for="tg">ToggleSwitch</label>
      </div>

      <div class="fld row">
        <RadioButton v-model="f.radio" value="x" v-bind="bind('radiobutton', 'r1', { name: 'radio' })" /><label id="r1_l" for="r1">Radio X</label>
        <RadioButton v-model="f.radio" value="y" v-bind="bind('radiobutton', 'r2', { name: 'radio' })" /><label id="r2_l" for="r2">Radio Y</label>
      </div>

      <div class="fld">
        <label id="sl_l">Slider ({{ f.slide }})</label>
        <Slider v-model="f.slide" v-bind="bind('slider', 'sl')" />
      </div>

      <div class="fld row">
        <label id="co_l" for="co">ColorPicker</label>
        <ColorPicker :model-value="f.color.slice(1)" format="hex" append-to="body" v-bind="bind('colorpicker', 'co', { label: 'Color' })" @update:model-value="(v) => (f.color = '#' + String(v).toUpperCase())" />
        <InputText v-model="f.color" aria-label="Color hex" style="width: 9ch" />
      </div>
    </div>

    <h3>FileUpload basic (U5, I7)</h3>
    <p class="note">Tab to the first button and press <b>Space</b> and <b>Enter</b>: the file dialog opens each time, once. On a phone the second button opens the camera (capture=environment).</p>
    <div class="row">
      <FileUpload ref="upGallery" mode="basic" auto custom-upload accept="image/*" choose-label="Choose photo" :choose-button-props="{ severity: 'secondary', variant: 'outlined', onKeyup: onChooseKey }" :pt="{ input: { tabindex: -1 } }" @uploader="onUploader" />
      <FileUpload mode="basic" auto custom-upload accept="image/*" choose-label="Camera" :choose-button-props="{ severity: 'secondary', variant: 'outlined' }" :pt="{ input: { capture: 'environment', tabindex: -1 } }" @uploader="onUploader" />
    </div>
    <p class="note">chosen: {{ picked.join(', ') || 'nothing' }}</p>

    <h3>Accordion repeater (U4)</h3>
    <p class="note">
      Tab to a header: ArrowUp/Down/Home/End move between headers, Enter/Space toggle. Buttons beside a header must not toggle it. The grip left of a header (Reorder): drag it with a mouse or a finger, or focus it and use the arrow keys; Escape undoes.
      <label class="inv"><input v-model="ro" type="checkbox"> readonly (all open, cannot close)</label>
    </p>
    <RepeaterDemo v-model="open" :items="items" :readonly="ro" @reorder="reorder" @remove="(id) => items.splice(items.findIndex((x) => x._id === id), 1)" @add="items.push({ _id: 'n' + items.length + Date.now(), title: 'New block' })" />
    <p class="note">open: {{ JSON.stringify(open) }}</p>

    <h3>2FA code (I17): InputOtp 6, digits only</h3>
    <p class="note">Copy <code>123 456</code> or <code>123-456</code> from the box below, click the first cell and paste (Ctrl/Cmd+V). Press Enter in any cell: the form submits.</p>
    <p class="note"><code>123 456</code> &nbsp; <code>123-456</code></p>
    <form id="otp-form" class="otp" @submit.prevent="submitted = f.otp">
      <OtpField v-model="f.otp" />
      <Button type="submit" label="Verify" />
    </form>
    <p class="note">code: "{{ f.otp }}"; submitted: "{{ submitted }}"</p>
  </section>
</template>

<style scoped>
.pf { padding: 12px; max-width: 1100px; }
.pf h2 { font-size: 22px; margin: 0 0 8px; }
.pf h3 { font-size: 16px; margin: 20px 0 6px; }
.note { font-size: 13px; margin: 4px 0 8px; opacity: 0.85; }
.chip { display: inline-block; margin-right: 8px; padding: 0 6px; border: 1px solid currentColor; border-radius: 6px; }
.inv { margin-left: 12px; white-space: nowrap; }
.grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
.fld { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.fld.row, .row { flex-direction: row; align-items: center; gap: 8px; flex-wrap: wrap; }
.help { font-size: 12px; opacity: 0.75; }
.otp { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
@media (min-width: 768px) { .grid { grid-template-columns: repeat(2, 1fr); } }
</style>
