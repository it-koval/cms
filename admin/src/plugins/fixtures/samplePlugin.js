// A plugin as a site writes it (SPEC 6.7): plain JS, no imports, nothing but window.ITK. It registers one of each kind with h(), the way packages/cms/skeleton/*.js.tpl do.
// samplePlugin.test.js runs it against the real admin; the names below are what that test looks for.
const { defineComponent, h, ref } = window.ITK.vue
const { Button, Card, Dialog, Drawer, FieldShell, Icon, InputText, useLayer } = window.ITK.ui
const { t } = window.ITK.i18n

/** A screen (#/x/sample): a Card with a Button that opens a Dialog. The Dialog is not registered in the stack: a lone overlay of a plugin closes itself on Escape. */
const SamplePanel = defineComponent({
  name: 'SamplePanel',
  setup() {
    const open = ref(false)
    const name = ref('')
    return () => h('div', { class: 'page' }, [
      h(Card, null, {
        title: () => 'Sample',
        content: () => [
          h(Button, { label: 'Open', class: 'sample-open', onClick: () => { open.value = true } }),
          h(Dialog, { visible: open.value, modal: true, header: 'Sample dialog', 'onUpdate:visible': (v) => { open.value = v } }, () => h(FieldShell, { label: 'Name', path: 'name', forId: 'sample_name', helpId: 'sample_name_h' }, () => h(InputText, { id: 'sample_name', modelValue: name.value, 'onUpdate:modelValue': (v) => { name.value = v } }))),
        ],
      }),
    ])
  },
})

/** A Drawer of the plugin with a Dialog inside: both are registered in the stack with useLayer, both give Escape to the coordinator. */
const NestedPanel = defineComponent({
  name: 'NestedPanel',
  setup() {
    const panel = ref(false)
    const ask = ref(false)
    const outer = useLayer({ close: () => { panel.value = false } })
    const inner = useLayer({ close: () => { ask.value = false }, restoreFocus: false })
    return () => [
      h(Button, { label: 'Panel', class: 'nested-open', onClick: () => { panel.value = true } }),
      h(Drawer, { visible: panel.value, position: 'right', closeOnEscape: false, blockScroll: true, header: 'Outer', ...outer.bind, 'onUpdate:visible': (v) => { panel.value = v } },
        () => h(Button, { label: 'Ask', class: 'nested-ask', onClick: () => { ask.value = true } })),
      h(Dialog, { visible: ask.value, modal: true, closeOnEscape: false, header: 'Inner', ...inner.bind, 'onUpdate:visible': (v) => { ask.value = v } }, () => 'Sure?'),
    ]
  },
})

/** A field type: an InputText inside FieldShell; `cell` is the text of the column of a list. */
const SampleField = defineComponent({
  name: 'SampleField',
  props: window.ITK.ui.fieldProps,
  emits: window.ITK.ui.fieldEmits,
  cell: (value) => String(value ?? ''),
  setup(props, { emit }) {
    const id = () => `f_${props.path.replace(/\./g, '_')}`
    return () => h(FieldShell, { label: props.field.label, path: props.path, forId: id(), helpId: `${id()}_h`, help: props.field.help, error: props.error, changed: props.changed, top: props.top, onRevert: () => emit('revert') },
      () => h(InputText, { id: id(), modelValue: props.modelValue ?? '', maxlength: props.field.max || undefined, 'onUpdate:modelValue': (v) => emit('update:modelValue', v) }))
  },
})

/** The dialog of an action: `{ modal: Component }` gets resource, action, ids, close() and run(input). */
const SampleActionModal = defineComponent({
  name: 'SampleActionModal',
  props: { resource: { type: String, default: '' }, action: { type: String, default: '' }, ids: { type: Array, default: () => [] }, close: { type: Function, required: true }, run: { type: Function, required: true } },
  setup(props) {
    return () => h(Dialog, { visible: true, modal: true, header: 'Sample action', 'onUpdate:visible': (v) => { if (!v) props.close() } }, {
      default: () => h('p', `${props.resource}:${props.action} ${props.ids.length}`),
      footer: () => [h(Button, { label: 'Cancel', severity: 'secondary', onClick: () => props.close() }), h(Button, { label: 'Run', onClick: () => props.run({ ok: true }) })],
    })
  },
})

/** A block of «Сегодня»: draws its own Card. */
const SampleWidget = defineComponent({
  name: 'SampleWidget',
  props: { locale: { type: String, default: '' } },
  setup(props) {
    return () => h(Card, null, { title: () => 'Sample widget', content: () => [h(Icon, { name: 'check' }), ` ${props.locale}`] })
  },
})

/** Content of the editor action's dialog. The admin owns the window and the footer. */
const SampleEditorDialog = defineComponent({
  props: { dialog: { type: Object, required: true }, title: { type: String, default: '' } },
  setup(props) {
    const title = ref(props.title)
    const inputId = `${props.dialog.formId}-title`
    return () => h('form', {
      id: props.dialog.formId,
      onSubmit(event) {
        event.preventDefault()
        props.dialog.resolve(title.value)
      },
    }, [
      h('label', { for: inputId }, t('pages.col_title')),
      h(InputText, { id: inputId, modelValue: title.value, 'onUpdate:modelValue': (value) => { title.value = value } }),
    ])
  },
})

async function checkPage(ctx) {
  const result = await window.ITK.openDialog(SampleEditorDialog, {
    title: t('core.change_page'), props: { title: ctx.title }, key: 'sample:check',
    initialFocus: 'input', trigger: ctx.trigger, submitLabel: t('ui.done'),
  })
  if (result.status === 'resolved') ctx.toast.show(result.value)
}

window.ITK.registerPlugin({
  panels: { sample: SamplePanel, nested: NestedPanel },
  fields: { 'sample-text': SampleField },
  actions: { 'sample:go': { modal: SampleActionModal } },
  widgets: { sample: SampleWidget },
  editorActions: { sample: { label: 'Sample check', icon: 'check', run: checkPage } },
})
