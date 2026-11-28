// window.ITK.ui, contract 2.0 (SPEC 6.2): the PrimeVue components the admin itself imports, our own domain components and a few functions.
// This module is loaded lazily by registry.js (only when the page has plugins, or a plugin asks `ITK.loadUi()`): a cold «Сегодня» must not download DataTable, Tree, DatePicker or FileUpload.
// The set is exactly the `primevue/<name>` components that admin/src imports (no one more: each extra component is weight); `contract.test.js` compares it with itk.d.ts and the README table.
// `Toast` and `ConfirmDialog` are not here: they live once in AppOverlays.vue, a plugin calls ITK.toast and ITK.confirm.
import Accordion from 'primevue/accordion'
import AccordionContent from 'primevue/accordioncontent'
import AccordionHeader from 'primevue/accordionheader'
import AccordionPanel from 'primevue/accordionpanel'
import Avatar from 'primevue/avatar'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import ButtonGroup from 'primevue/buttongroup'
import Card from 'primevue/card'
import Checkbox from 'primevue/checkbox'
import Chip from 'primevue/chip'
import ColorPicker from 'primevue/colorpicker'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import DataView from 'primevue/dataview'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import Divider from 'primevue/divider'
import Drawer from 'primevue/drawer'
import Fieldset from 'primevue/fieldset'
import FileUpload from 'primevue/fileupload'
import Fluid from 'primevue/fluid'
import IconField from 'primevue/iconfield'
import InputGroup from 'primevue/inputgroup'
import InputGroupAddon from 'primevue/inputgroupaddon'
import InputIcon from 'primevue/inputicon'
import InputOtp from 'primevue/inputotp'
import InputText from 'primevue/inputtext'
import Listbox from 'primevue/listbox'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import MultiSelect from 'primevue/multiselect'
import Paginator from 'primevue/paginator'
import Password from 'primevue/password'
import Popover from 'primevue/popover'
import ProgressBar from 'primevue/progressbar'
import RadioButton from 'primevue/radiobutton'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Slider from 'primevue/slider'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import Textarea from 'primevue/textarea'
import Timeline from 'primevue/timeline'
import ToggleButton from 'primevue/togglebutton'
import ToggleSwitch from 'primevue/toggleswitch'
import Toolbar from 'primevue/toolbar'
import Tooltip from 'primevue/tooltip'
import Tree from 'primevue/tree'
import { markRaw } from 'vue'
import FieldShell from '@/components/form/FieldShell.vue'
import SchemaForm from '@/components/form/SchemaForm.vue'
import FieldRenderer from '@/components/form/fields/FieldRenderer.vue'
import TextField from '@/components/form/fields/TextField.vue'
import TextareaField from '@/components/form/fields/TextareaField.vue'
import HeadlineField from '@/components/form/fields/HeadlineField.vue'
import NumberField from '@/components/form/fields/NumberField.vue'
import ToggleField from '@/components/form/fields/ToggleField.vue'
import SelectField from '@/components/form/fields/SelectField.vue'
import ImageField from '@/components/form/fields/ImageField.vue'
import LinkField from '@/components/form/fields/LinkField.vue'
import { domId, fieldAria, fieldEmits, fieldProps, fieldPt } from '@/components/form/fieldProps.js'
import SortableTree from '@/components/ui/SortableTree.vue'
import KanbanBoard from '@/components/ui/KanbanBoard.vue'
import Icon from '@/components/ui/Icon.vue'
import { useLayer } from '@/components/ui/overlayStack.js'

// Components under their PrimeVue names, then ours. `markRaw` marks the very object (no copy), so `ITK.ui.Button === Button` of `primevue/button`.
const PRIME = {
  Accordion, AccordionContent, AccordionHeader, AccordionPanel, Avatar, Badge, Button, ButtonGroup, Card, Checkbox, Chip, ColorPicker, Column, DataTable, DataView, DatePicker,
  Dialog, Divider, Drawer, Fieldset, FileUpload, Fluid, IconField, InputGroup, InputGroupAddon, InputIcon, InputOtp, InputText, Listbox, Menu, Message, MultiSelect, Paginator,
  Password, Popover, ProgressBar, RadioButton, Select, SelectButton, Skeleton, Slider, Tab, TabList, TabPanel, TabPanels, Tabs, Tag, Textarea, Timeline, ToggleButton, ToggleSwitch,
  Toolbar, Tree,
}
const DOMAIN = {
  Icon, FieldShell, SchemaForm, FieldRenderer, TextField, TextareaField, HeadlineField, NumberField, ToggleField, SelectField, ImageField, LinkField, KanbanBoard, SortableTree,
}

/** The object that becomes `window.ITK.ui`: frozen, components marked raw, the `Tooltip` directive and the helper functions. */
export const UI = Object.freeze({
  ...Object.fromEntries(Object.entries({ ...PRIME, ...DOMAIN }).map(([name, component]) => [name, markRaw(component)])),
  Tooltip, fieldProps, fieldEmits, fieldAria, fieldPt, domId, useLayer,
})

export default UI
