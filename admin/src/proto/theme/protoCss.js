// The CSS of the theme prototype (SPEC 3.1 variables and size rules) as a string: vitest does not read .css files, a JS module works in the browser and in tests alike.
export const PROTO_CSS = `/* SPEC 3.1: the new variables of tokens.css and the size rules of src/styles/prime.css, as the prototype needs them (mobile first).
   :root  before a selector stands for the layer order of SPEC 3.3 (itk-admin above primevue): the prototype shell does not set the layers up,
   PrimeVue's own sheet is injected later and unlayered, so the same specificity would lose. */
:root{
  --itk-mask-background:rgba(10,24,32,.42); --itk-disabled-color:#6E7D87; --itk-danger-ink:#fff;
  --itk-btn-h:44px; --itk-btn-sm-h:44px; --itk-btn-fs:var(--t-base); --itk-btn-sm-fs:var(--t-sm);
  --itk-field-h:44px; --itk-field-fs:16px;
}
@media (min-width:1200px),(min-width:768px) and (pointer:fine){
  :root{ --itk-btn-h:34px; --itk-btn-sm-h:28px; }
}
@media (min-width:768px){
  :root{ --itk-field-h:36px; --itk-field-fs:var(--t-base); }
}

/* SPEC 3.1, the rules exactly as written */
:root .p-button{min-height:var(--itk-btn-h);font-size:var(--itk-btn-fs)}
:root .p-button.p-button-sm{min-height:var(--itk-btn-sm-h);font-size:var(--itk-btn-sm-fs)}
:root .p-button-icon-only{width:var(--itk-btn-h)}
:root .p-button-icon-only.p-button-sm{width:var(--itk-btn-sm-h)}
:root .p-inputtext,:root .p-select,:root .p-multiselect,:root .p-datepicker-input,:root .p-password-input,:root .p-autocomplete-input{min-height:var(--itk-field-h);font-size:var(--itk-field-fs)}
:root .p-textarea{font-size:var(--itk-field-fs)}
/* SPEC 3.1: Aura has no background token for outlined buttons, so outlined secondary gets its sheet here */
:root .p-button-outlined.p-button-secondary{background:var(--sheet)}

/* PROPOSAL of the prototype (not in the SPEC): min-height alone cannot make a Button shorter than its content + padding (about 40 px at 15 px text
   with the page line-height 1.5, 34 px small). With the block padding taken out the content is centered in min-height (the button is inline-flex), so 34/28 hold.
   Applied only inside .th-fix on the page, to measure both variants side by side. */
:root .th-fix .p-button{padding-block:0}
:root .th-fix .p-inputtext,:root .th-fix .p-select{padding-block:0}
:root .th-fix .p-select-label,:root .th-fix .p-multiselect-label{padding-block:0}
`
