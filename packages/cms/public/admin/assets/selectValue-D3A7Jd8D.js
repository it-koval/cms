import{B as v,q as S,f as B}from"./primevue-Kj-YTpxn.js";import{k as l,l as a,p as r,m as g,q as w,t as h,v as o,C as s,f as u,N as p,B as b,D as f,K as C}from"./vue-Bc7sGmO2.js";import{c as k,b as I,d as P,ac as T}from"./start-BcjuPjtn.js";import{t as y}from"./index-CmX0S1aK.js";var V=`
    .p-toggleswitch {
        display: inline-block;
        width: dt('toggleswitch.width');
        height: dt('toggleswitch.height');
    }

    .p-toggleswitch-input {
        cursor: pointer;
        appearance: none;
        position: absolute;
        top: 0;
        inset-inline-start: 0;
        width: 100%;
        height: 100%;
        padding: 0;
        margin: 0;
        opacity: 0;
        z-index: 1;
        outline: 0 none;
        border-radius: dt('toggleswitch.border.radius');
    }

    .p-toggleswitch-slider {
        cursor: pointer;
        width: 100%;
        height: 100%;
        border-width: dt('toggleswitch.border.width');
        border-style: solid;
        border-color: dt('toggleswitch.border.color');
        background: dt('toggleswitch.background');
        transition:
            background dt('toggleswitch.transition.duration'),
            color dt('toggleswitch.transition.duration'),
            border-color dt('toggleswitch.transition.duration'),
            outline-color dt('toggleswitch.transition.duration'),
            box-shadow dt('toggleswitch.transition.duration');
        border-radius: dt('toggleswitch.border.radius');
        outline-color: transparent;
        box-shadow: dt('toggleswitch.shadow');
    }

    .p-toggleswitch-handle {
        position: absolute;
        top: 50%;
        display: flex;
        justify-content: center;
        align-items: center;
        background: dt('toggleswitch.handle.background');
        color: dt('toggleswitch.handle.color');
        width: dt('toggleswitch.handle.size');
        height: dt('toggleswitch.handle.size');
        inset-inline-start: dt('toggleswitch.gap');
        margin-block-start: calc(-1 * calc(dt('toggleswitch.handle.size') / 2));
        border-radius: dt('toggleswitch.handle.border.radius');
        transition:
            background dt('toggleswitch.transition.duration'),
            color dt('toggleswitch.transition.duration'),
            inset-inline-start dt('toggleswitch.slide.duration'),
            box-shadow dt('toggleswitch.slide.duration');
    }

    .p-toggleswitch.p-toggleswitch-checked .p-toggleswitch-slider {
        background: dt('toggleswitch.checked.background');
        border-color: dt('toggleswitch.checked.border.color');
    }

    .p-toggleswitch.p-toggleswitch-checked .p-toggleswitch-handle {
        background: dt('toggleswitch.handle.checked.background');
        color: dt('toggleswitch.handle.checked.color');
        inset-inline-start: calc(dt('toggleswitch.width') - calc(dt('toggleswitch.handle.size') + dt('toggleswitch.gap')));
    }

    .p-toggleswitch:not(.p-disabled):has(.p-toggleswitch-input:hover) .p-toggleswitch-slider {
        background: dt('toggleswitch.hover.background');
        border-color: dt('toggleswitch.hover.border.color');
    }

    .p-toggleswitch:not(.p-disabled):has(.p-toggleswitch-input:hover) .p-toggleswitch-handle {
        background: dt('toggleswitch.handle.hover.background');
        color: dt('toggleswitch.handle.hover.color');
    }

    .p-toggleswitch:not(.p-disabled):has(.p-toggleswitch-input:hover).p-toggleswitch-checked .p-toggleswitch-slider {
        background: dt('toggleswitch.checked.hover.background');
        border-color: dt('toggleswitch.checked.hover.border.color');
    }

    .p-toggleswitch:not(.p-disabled):has(.p-toggleswitch-input:hover).p-toggleswitch-checked .p-toggleswitch-handle {
        background: dt('toggleswitch.handle.checked.hover.background');
        color: dt('toggleswitch.handle.checked.hover.color');
    }

    .p-toggleswitch:not(.p-disabled):has(.p-toggleswitch-input:focus-visible) .p-toggleswitch-slider {
        box-shadow: dt('toggleswitch.focus.ring.shadow');
        outline: dt('toggleswitch.focus.ring.width') dt('toggleswitch.focus.ring.style') dt('toggleswitch.focus.ring.color');
        outline-offset: dt('toggleswitch.focus.ring.offset');
    }

    .p-toggleswitch.p-invalid > .p-toggleswitch-slider {
        border-color: dt('toggleswitch.invalid.border.color');
    }

    .p-toggleswitch.p-disabled {
        opacity: 1;
    }

    .p-toggleswitch.p-disabled .p-toggleswitch-slider {
        background: dt('toggleswitch.disabled.background');
    }

    .p-toggleswitch.p-disabled .p-toggleswitch-handle {
        background: dt('toggleswitch.handle.disabled.background');
    }
`,z={root:{position:"relative"}},O={root:function(t){var i=t.instance,d=t.props;return["p-toggleswitch p-component",{"p-toggleswitch-checked":i.checked,"p-disabled":d.disabled,"p-invalid":i.$invalid}]},input:"p-toggleswitch-input",slider:"p-toggleswitch-slider",handle:"p-toggleswitch-handle"},x=v.extend({name:"toggleswitch",style:V,classes:O,inlineStyles:z}),F={name:"BaseToggleSwitch",extends:S,props:{trueValue:{type:null,default:!0},falseValue:{type:null,default:!1},readonly:{type:Boolean,default:!1},tabindex:{type:Number,default:null},inputId:{type:String,default:null},inputClass:{type:[String,Object],default:null},inputStyle:{type:Object,default:null},ariaLabelledby:{type:String,default:null},ariaLabel:{type:String,default:null}},style:x,provide:function(){return{$pcToggleSwitch:this,$parentInstance:this}}},N={name:"ToggleSwitch",extends:F,inheritAttrs:!1,emits:["change","focus","blur"],methods:{getPTOptions:function(t){var i=t==="root"?this.ptmi:this.ptm;return i(t,{context:{checked:this.checked,disabled:this.disabled}})},onChange:function(t){if(!this.disabled&&!this.readonly){var i=this.checked?this.falseValue:this.trueValue;this.writeValue(i,t),this.$emit("change",t)}},onFocus:function(t){this.$emit("focus",t)},onBlur:function(t){var i,d;this.$emit("blur",t),(i=(d=this.formField).onBlur)===null||i===void 0||i.call(d,t)}},computed:{checked:function(){return this.d_value===this.trueValue},dataP:function(){return B({checked:this.checked,disabled:this.disabled,invalid:this.$invalid})}}},$=["data-p-checked","data-p-disabled","data-p"],q=["id","checked","tabindex","disabled","readonly","aria-checked","aria-labelledby","aria-label","aria-invalid"],j=["data-p"],L=["data-p"];function D(e,t,i,d,c,n){return l(),a("div",g({class:e.cx("root"),style:e.sx("root")},n.getPTOptions("root"),{"data-p-checked":n.checked,"data-p-disabled":e.disabled,"data-p":n.dataP}),[r("input",g({id:e.inputId,type:"checkbox",role:"switch",class:[e.cx("input"),e.inputClass],style:e.inputStyle,checked:n.checked,tabindex:e.tabindex,disabled:e.disabled,readonly:e.readonly,"aria-checked":n.checked,"aria-labelledby":e.ariaLabelledby,"aria-label":e.ariaLabel,"aria-invalid":e.invalid||void 0,onFocus:t[0]||(t[0]=function(){return n.onFocus&&n.onFocus.apply(n,arguments)}),onBlur:t[1]||(t[1]=function(){return n.onBlur&&n.onBlur.apply(n,arguments)}),onChange:t[2]||(t[2]=function(){return n.onChange&&n.onChange.apply(n,arguments)})},n.getPTOptions("input")),null,16,q),r("div",g({class:e.cx("slider")},n.getPTOptions("slider"),{"data-p":n.dataP}),[r("div",g({class:e.cx("handle")},n.getPTOptions("handle"),{"data-p":n.dataP}),[w(e.$slots,"handle",{checked:n.checked})],16,L)],16,j)],16,$)}N.render=D;const A=["data-field-path"],E={class:"lbl"},H=["for","id"],K={key:0,class:"req","aria-hidden":"true"},G=["id"],J={key:0,class:"req","aria-hidden":"true"},M={key:0,class:"mark"},Q={key:2,class:"budget"},R=["id"],U=["id"],_={__name:"FieldShell",props:{label:{type:String,default:""},path:{type:String,default:""},forId:{type:String,default:""},labelId:{type:String,default:""},helpId:{type:String,default:""},help:{type:String,default:""},error:{type:String,default:""},errorId:{type:String,default:""},changed:{type:Boolean,default:!1},top:{type:Boolean,default:!1},budget:{type:Object,default:null},count:{type:Number,default:-1},required:{type:Boolean,default:!1}},emits:["revert"],setup(e){const t=e,i=C(()=>t.budget?T(t.budget.n,t.budget.max):"");return(d,c)=>(l(),a("div",{class:f(["field",{"is-changed":e.changed,"is-error":!!e.error}]),"data-field-path":e.path},[r("div",E,[w(d.$slots,"label",{},()=>[e.forId?(l(),a("label",{key:0,for:e.forId,id:e.labelId||void 0},[h(o(e.label),1),e.required?(l(),a("span",K,"*")):s("",!0)],8,H)):(l(),a("span",{key:1,id:e.labelId||void 0},[h(o(e.label),1),e.required?(l(),a("span",J,"*")):s("",!0)],8,G))]),e.top?(l(),a("span",M,[c[1]||(c[1]=r("span",{class:"pmark","aria-hidden":"true"},[r("i")],-1)),h(o(u(y)("forms.changed")),1),p(u(I),{class:"revert",type:"button",variant:"link",size:"small",label:u(y)("forms.revert"),onClick:c[0]||(c[0]=n=>d.$emit("revert"))},{icon:b(()=>[p(k,{name:"undo",size:"s14"})]),_:1},8,["label"])])):s("",!0),e.budget?(l(),a("span",{key:1,class:f(["budget",i.value]),"aria-live":"off"},o(e.budget.n)+" / "+o(e.budget.max),3)):e.count>=0?(l(),a("span",Q,o(e.count),1)):s("",!0)]),w(d.$slots,"default"),e.help?(l(),a("div",{key:0,id:e.helpId||void 0,class:"help"},o(e.help),9,R)):s("",!0),e.error?(l(),a("div",{key:1,id:e.errorId||void 0,class:"err"},[p(u(P),{severity:"error",variant:"simple",size:"small"},{icon:b(()=>[p(k,{name:"alert",size:"s16"})]),default:b(()=>[h(o(e.error),1)]),_:1})],8,U)):s("",!0)],10,A))}},ee=" ",m=e=>e==null?"":String(e),te=(e,t)=>{var i;return(i=e.find(d=>d.value===t))==null?void 0:i.label},ne=(e,t)=>i=>{m(i)!==e()&&t("update:modelValue",m(i))};export{ee as N,_,m as a,te as l,ne as p,N as s};
