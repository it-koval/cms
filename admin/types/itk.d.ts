// window.ITK: the contract between the admin and the scripts of a site's plugins (Registry::adminAssets(js: [...]) on the server).
// Version 2.1.0 (ITK.version). See the Admin plugins section of admin/src/README.md.
// The admin is not published to npm (the package is private), so the file is not in node_modules: copy it into the plugin project (for example to types/itk.d.ts) or point at it by a relative path
// to a checkout of the CMS, and let the project see it:
//
//   // jsconfig.json / tsconfig.json of the plugin project
//   { "compilerOptions": { "checkJs": true, "noEmit": true, "moduleResolution": "bundler", "module": "esnext", "target": "es2020" }, "include": ["src", "types/itk.d.ts"] }
//
// or, in one file, `/// <reference path="../types/itk.d.ts" />`. After that `ITK` (and `window.ITK`) is typed everywhere in the project, no import needed.
//
// Minor versions add things, a major one changes or removes something a plugin could rely on. `vue` is the package `vue` of the plugin project, used for types only: at run time the plugin gets the admin's Vue (ITK.vue).
import type * as VueNamespace from 'vue'
import type { Component, Directive, Ref } from 'vue'

export type ItkAction = 'view' | 'edit' | 'publish' | 'delete'

/** A declarative field of the schema (utils/fields.js on the admin side): { k, t, label, ... }; `t` is a built-in type or the name of a type a plugin registered. */
export interface ItkField {
  k: string
  t: string
  label: string
  req?: boolean
  max?: number
  help?: string
  ro?: boolean
  [more: string]: unknown
}

/** The API client: JSON in and out, the CSRF token is sent for you. An answer is the parsed JSON (null for an empty one); an error is rejected as ApiError. */
export interface ItkHttp {
  get<T = unknown>(path: string, query?: Record<string, unknown>): Promise<T>
  post<T = unknown>(path: string, body?: unknown, query?: Record<string, unknown>): Promise<T>
  put<T = unknown>(path: string, body?: unknown, query?: Record<string, unknown>): Promise<T>
  patch<T = unknown>(path: string, body?: unknown, query?: Record<string, unknown>): Promise<T>
  del<T = unknown>(path: string, query?: Record<string, unknown>): Promise<T>
  upload<T = unknown>(path: string, form: FormData): Promise<T>
}

export interface ItkToast {
  show(message: string, options?: { undo?: () => void; undoLabel?: string; timeout?: number }): number
  error(message: string, options?: { timeout?: number }): number
  dismiss(id: number): void
}

export interface ItkConfirmOptions {
  title?: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

/** How a window of `ITK.openDialog` ended. Cancellation and success both resolve; only a technical failure rejects with ItkDialogError. */
export type ItkDialogResult<T> =
  | { status: 'resolved'; value: T }
  | { status: 'cancelled'; reason: 'close' | 'escape' | 'route-change' | 'host-unmount' }

export interface ItkDialogOptions<P extends object = Record<string, unknown>> {
  /** The visible title and accessible name of the dialog. Must be non-empty. */
  title: string
  /** Props for the content component. The dialog prop is reserved for the controls. */
  props?: P & { dialog?: never }
  /** While a window with this key is alive (including its closing animation), repeat calls share its Promise and keep the first call's options. */
  key?: string
  /** A CSS selector inside the dialog for initial focus. */
  initialFocus?: string
  /** The element to focus after the dialog closes. Defaults to the active element at the time of the call. */
  trigger?: HTMLElement | null
  /** A non-empty label adds a submit button associated with the form identified by dialog.formId. */
  submitLabel?: string | Readonly<Ref<string>>
}

/** The `dialog` prop supplied to the content component by `ITK.openDialog`. */
export interface ItkDialogControls<T = unknown> {
  /** A unique form ID targeted by the footer's submit button; also a prefix for field IDs. */
  readonly formId: string
  /** Reactive: true while `setBusy(true)`. A busy window cannot be closed by the user or by `close()`. */
  readonly busy: boolean
  /** Aborted as soon as closing starts, including a route change or host unmount. Stop pending work that nobody waits for. */
  readonly signal: AbortSignal
  /** Mark the window busy; calls after closing starts are ignored. */
  setBusy(value: boolean): void
  /** Cancel with { status: 'cancelled', reason: 'close' }. Does nothing while busy or after closing starts. */
  close(): void
  /** Resolve with { status: 'resolved', value }, even while busy. Calls after closing starts are ignored. */
  resolve(value: T): void
}

export type ItkDialogErrorCode = 'INVALID_OPTIONS' | 'INVALID_COMPONENT' | 'HOST_UNAVAILABLE' | 'UI_LOAD_FAILED' | 'COMPONENT_FAILED'

/** What `ITK.openDialog` rejects with. `message` is in the interface language; `cause`, when present, is the original failure. */
export interface ItkDialogError extends Error {
  code: ItkDialogErrorCode
  cause?: unknown
}

/** A text of a catalogue: a string, or the forms by the categories of Intl.PluralRules (`other` is always there). */
export type ItkMessage = string | ({ other: string } & Partial<Record<'zero' | 'one' | 'two' | 'few' | 'many', string>>)

/** The language of the interface (not the language of the content: `locale` of a context is that one). The page reloads when it changes, so nothing here needs to be reactive. */
export interface ItkI18n {
  /** The text of a key in the language of the screen, then in English, then the key itself. {name} takes params.name; a text with forms takes params.count. */
  t(key: string, params?: Record<string, unknown>): string
  /** 'en' | 'ru' | 'kk'. */
  readonly locale: string
  /** Adds the texts of the plugin for one language: `{ 'reports.title': 'Отчёты' }`, `{ 'reports.count': { one: '{count} отчёт', few: '{count} отчёта', many: '{count} отчётов', other: '{count} отчёта' } }`. */
  add(locale: string, messages: Record<string, ItkMessage>): void
}

/** What the function of `actions` gets. `run(input)` sends the action to the server (POST) and answers with its ActionResult. */
export interface ItkActionContext {
  resource: string
  action: { key: string; label: string; [more: string]: unknown }
  ids: string[]
  records: Array<Record<string, unknown>>
  locale: string
  run(input?: Record<string, unknown>): Promise<unknown>
  done(result: unknown): Promise<void>
  toast: ItkToast
  http: ItkHttp
}

/** The result of an action: what the screen does next. */
export interface ItkActionResult {
  message?: string
  reload?: boolean
  redirect?: string
  download?: unknown
}

/** What `run(ctx)` and `when(ctx)` of an editor button get. */
export interface ItkEditorContext {
  pageId: string
  locale: string
  title: string
  /** 'published' | 'draft' | 'changed' */
  status: string
  /** The key of the template of the page. */
  template: string
  readOnly: boolean
  /** The button that started the action (on a phone: the «⋯» button). Pass it as `ITK.openDialog`'s trigger to restore focus. null in `when(ctx)`, before any press. */
  trigger?: HTMLElement | null
  /** A copy of the page as it is on screen (read when you ask: nothing you change in it reaches the editor). */
  readonly page: { id: string; title: string; url: string; template: string; fields: Record<string, unknown>; sections: Array<{ id: string; type: string; data: Record<string, unknown>; hidden?: boolean }>; [more: string]: unknown }
  /** Save what waits for the autosave. `run` is called after it already. */
  flush(): Promise<void>
  /** Read the draft from the server again (after your button changed the page through ITK.http). */
  reload(): Promise<void>
  toast: ItkToast
  http: ItkHttp
}

/** A button in the top bar of the page editor. A name of an icon of the admin is optional (an unknown one draws a document). */
export interface ItkEditorAction {
  label: string
  run(ctx: ItkEditorContext): void | Promise<void>
  icon?: string
  title?: string
  /** Buttons go by `order` (default 0), then in the order they were registered. */
  order?: number
  /** Return false to hide the button for this page. */
  when?(ctx: ItkEditorContext): boolean
}

export interface ItkPlugin {
  /** Types of fields: a field of the schema with t: 'color' is drawn by this component (props: ItkUi.fieldProps; a `cell(value, field)` function on the component gives the text of a list column). */
  fields?: Record<string, Component>
  /** Screens: NavItem::make('Отчёты', '/x/reports') opens #/x/reports with this component (props: path, query). */
  panels?: Record<string, Component>
  /** The client side of a server action: 'resource:action' or just 'action'. A function, or { modal: Component }. */
  actions?: Record<string, ((ctx: ItkActionContext) => ItkActionResult | void | Promise<ItkActionResult | void>) | { modal: Component }>
  /** The card on the record page of a collection (props: cfg, data). */
  previews?: Record<string, Component>
  /** Blocks under the sections of «Сегодня» (props: locale). The component draws its own `Card` (`ITK.ui.Card`). */
  widgets?: Record<string, Component>
  /** Buttons in the top bar of the page editor. */
  editorActions?: Record<string, ItkEditorAction>
}

export interface ItkRoute {
  /** Starts with «/»; its first part is not one of the admin's own («pages», «collections», «settings», «x»...). */
  path: string
  component: Component | (() => Promise<{ default: Component }>)
  name?: string
  /** layout: 'app' (inside the rail, default) | 'bare'; title: the tab title. */
  meta?: { layout?: 'app' | 'bare'; title?: string; [more: string]: unknown }
}

/**
 * The layer options of `ITK.ui.useLayer` (admin/src/components/ui/overlayStack.js): an overlay of the plugin that opens over another overlay registers in the stack of the admin.
 * A lone overlay works without it. Give the component `closeOnEscape: false` and spread `bind` into it.
 */
export interface ItkLayerOptions {
  /** Called when Escape reaches this layer (close it: set your `visible` to false). */
  close: () => void
  /** A selector of the element that gets the focus on open, or a function returning one. */
  initial?: string | (() => string | undefined)
  /** Give the focus back to the element that had it before the layer opened (default true). */
  restoreFocus?: boolean
}
export interface ItkLayer {
  /** Spread into the PrimeVue component: `h(Dialog, { ...layer.bind })`. */
  bind: Record<string, unknown>
  /** The element the focus goes back to, for a layer that opens by an event. */
  remember(el?: Element | null): void
}

/**
 * What `window.ITK.ui` holds (contract 2.0): the PrimeVue components under their PrimeVue names (the very modules the admin imports, so they get its configuration),
 * our own building blocks, the `Tooltip` directive and a few functions. Props and events of PrimeVue components: the PrimeVue 4.5.5 documentation; of ours: the component's own file in admin/src/components.
 * `Toast` and `ConfirmDialog` are not here: call `ITK.toast` and `ITK.confirm`. `ITK.ui` is ready on the first line of a plugin script; later code awaits `ITK.loadUi()`.
 */
export interface ItkUi {
  // PrimeVue: forms
  Button: Component
  ButtonGroup: Component
  InputText: Component
  Textarea: Component
  Password: Component
  InputOtp: Component
  Checkbox: Component
  RadioButton: Component
  ToggleSwitch: Component
  ToggleButton: Component
  Select: Component
  MultiSelect: Component
  Listbox: Component
  DatePicker: Component
  SelectButton: Component
  Slider: Component
  ColorPicker: Component
  IconField: Component
  InputIcon: Component
  InputGroup: Component
  InputGroupAddon: Component
  FileUpload: Component
  Fluid: Component
  // PrimeVue: output
  Message: Component
  Tag: Component
  Chip: Component
  Badge: Component
  Avatar: Component
  Skeleton: Component
  ProgressBar: Component
  Card: Component
  Fieldset: Component
  Divider: Component
  Toolbar: Component
  Timeline: Component
  Accordion: Component
  AccordionPanel: Component
  AccordionHeader: Component
  AccordionContent: Component
  Tabs: Component
  TabList: Component
  Tab: Component
  TabPanels: Component
  TabPanel: Component
  // PrimeVue: overlays
  Dialog: Component
  Drawer: Component
  Popover: Component
  Menu: Component
  // PrimeVue: data
  DataTable: Component
  Column: Component
  DataView: Component
  Paginator: Component
  Tree: Component
  // PrimeVue: directive. Use it as withDirectives(h(...), [[ITK.ui.Tooltip, text]]).
  Tooltip: Directive
  // Ours
  /** An icon of the admin by name (props as before). PrimeIcons classes (`pi pi-*`) can also be used directly in markup. */
  Icon: Component
  FieldShell: Component
  SchemaForm: Component
  FieldRenderer: Component
  TextField: Component
  TextareaField: Component
  HeadlineField: Component
  NumberField: Component
  ToggleField: Component
  SelectField: Component
  ImageField: Component
  LinkField: Component
  KanbanBoard: Component
  SortableTree: Component
  /** The props and the events every field component takes (components/form/fieldProps.js). */
  fieldProps: Record<string, unknown>
  fieldEmits: string[]
  /** `aria-invalid` and `aria-describedby` of a field control: fieldAria(id, help, error). */
  fieldAria(id: string, help?: string, error?: string): Record<string, string | undefined>
  /** The `pt` of a PrimeVue control whose attributes do not reach the focusable node: fieldPt(kind, id, help, error, required). */
  fieldPt(kind: 'select' | 'datepicker' | 'switch' | 'listbox', id: string, help?: string, error?: string, required?: boolean): Record<string, unknown>
  /** The id of a field control: domId(formId, path). */
  domId(formId: string, path: string): string
  /** Registers an overlay of the plugin in the layer stack of the admin (Escape closes the top layer, focus goes back). */
  useLayer(options: ItkLayerOptions): ItkLayer
}

export interface ItkApi {
  /** The version of this contract, semver. */
  readonly version: string
  /** The plugins registered so far. */
  readonly plugins: ItkPlugin[]
  registerPlugin(plugin: ItkPlugin): void
  /** Add a route of your own; answers a function that removes it, or null when the route was refused (the console says why). */
  addRoute(route: ItkRoute): (() => void) | null
  /** The whole of Vue the admin runs on: the same instance, so reactivity is shared, and everything the compiled .vue files import. */
  readonly vue: typeof VueNamespace
  readonly http: ItkHttp
  readonly toast: ItkToast
  confirm(options?: ItkConfirmOptions): Promise<boolean>
  /**
   * Opens a plugin window in the admin shell (title, cancel and optional submit buttons, focus, Escape, scroll lock, bottom sheet on a phone).
   * The component draws the content and receives its props plus `dialog` (ItkDialogControls). Since 2.1: check `typeof ITK.openDialog === 'function'`.
   */
  openDialog<T = void, P extends object = Record<string, unknown>>(component: Component, options: ItkDialogOptions<P>): Promise<ItkDialogResult<T>>
  /** The language of the interface and the texts of the plugin. */
  i18n: ItkI18n
  /** The building blocks. Ready on the first line of a plugin script (the page has plugins); undefined until `loadUi()` resolves when the page had none at the start, and after a failed load of the chunk (then call `loadUi()` again). */
  readonly ui: ItkUi | undefined
  /** Loads the building blocks once and answers the same object every time: for code that runs later than the first line of a plugin script (a plugin added after the start). */
  loadUi(): Promise<ItkUi>
}

declare global {
  /** The contract of the admin: `ITK.registerPlugin(...)`, `ITK.version`... (the same object as window.ITK). */
  var ITK: ItkApi
  interface Window {
    /** What the server shell wrote before the admin started (admin/src/README.md). */
    ITK_ADMIN?: Record<string, unknown>
  }
}
