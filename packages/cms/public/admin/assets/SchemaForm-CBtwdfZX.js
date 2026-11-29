import{B as V,s as I,_ as Z,Y as j,n as M,t as $,c as W,D as Y,K,r as X,W as G,x as w,S as J}from"./primevue-Kj-YTpxn.js";import{j as Q,a9 as ee,aa as te,O as v,aR as m,b5 as x,H as ne,u as oe,aW as ie,aX as re,aP as se}from"./start-BcjuPjtn.js";import{x as le,y as ae,k as h,A as P,B as y,N as E,T as ce,m as b,z as de,l as O,q as z,C as ue,p as pe,D as T,f as fe,n as D,K as B,b as he,a as ve,L as C}from"./vue-Bc7sGmO2.js";import{_ as me,a as be,s as ye}from"./FieldRenderer-BRou-NP-.js";import{t as q}from"./index-CmX0S1aK.js";var Le=`
    .p-popover {
        margin-block-start: dt('popover.gutter');
        background: dt('popover.background');
        color: dt('popover.color');
        border: 1px solid dt('popover.border.color');
        border-radius: dt('popover.border.radius');
        box-shadow: dt('popover.shadow');
        will-change: transform;
    }

    .p-popover-content {
        padding: dt('popover.content.padding');
    }

    .p-popover-flipped {
        margin-block-start: calc(dt('popover.gutter') * -1);
        margin-block-end: dt('popover.gutter');
    }

    .p-popover:after,
    .p-popover:before {
        bottom: 100%;
        left: calc(dt('popover.arrow.offset') + dt('popover.arrow.left'));
        content: ' ';
        height: 0;
        width: 0;
        position: absolute;
        pointer-events: none;
    }

    .p-popover:after {
        border-width: calc(dt('popover.gutter') - 2px);
        margin-left: calc(-1 * (dt('popover.gutter') - 2px));
        border-style: solid;
        border-color: transparent;
        border-bottom-color: dt('popover.background');
    }

    .p-popover:before {
        border-width: dt('popover.gutter');
        margin-left: calc(-1 * dt('popover.gutter'));
        border-style: solid;
        border-color: transparent;
        border-bottom-color: dt('popover.border.color');
    }

    .p-popover-flipped:after,
    .p-popover-flipped:before {
        bottom: auto;
        top: 100%;
    }

    .p-popover.p-popover-flipped:after {
        border-bottom-color: transparent;
        border-top-color: dt('popover.background');
    }

    .p-popover.p-popover-flipped:before {
        border-bottom-color: transparent;
        border-top-color: dt('popover.border.color');
    }
`,ke={root:"p-popover p-component",content:"p-popover-content"},ge=V.extend({name:"popover",style:Le,classes:ke}),we={name:"BasePopover",extends:I,props:{dismissable:{type:Boolean,default:!0},appendTo:{type:[String,Object],default:"body"},baseZIndex:{type:Number,default:0},autoZIndex:{type:Boolean,default:!0},breakpoints:{type:Object,default:null},closeOnEscape:{type:Boolean,default:!0}},style:ge,provide:function(){return{$pcPopover:this,$parentInstance:this}}},Ce={name:"Popover",extends:we,inheritAttrs:!1,emits:["show","hide"],data:function(){return{visible:!1}},watch:{dismissable:{immediate:!0,handler:function(e){e?this.bindOutsideClickListener():this.unbindOutsideClickListener()}}},selfClick:!1,target:null,eventTarget:null,outsideClickListener:null,scrollHandler:null,resizeListener:null,container:null,styleElement:null,overlayEventListener:null,documentKeydownListener:null,contentResizeObserver:null,beforeUnmount:function(){this.dismissable&&this.unbindOutsideClickListener(),this.scrollHandler&&(this.scrollHandler.destroy(),this.scrollHandler=null),this.destroyStyle(),this.unbindResizeListener(),this.unbindContentResizeListener(),this.target=null,this.container&&this.autoZIndex&&w.clear(this.container),this.overlayEventListener&&(v.off("overlay-click",this.overlayEventListener),this.overlayEventListener=null),this.container=null},mounted:function(){this.breakpoints&&this.createStyle()},methods:{toggle:function(e,i){this.visible?this.hide():this.show(e,i)},show:function(e,i){this.visible=!0,this.eventTarget=e.currentTarget,this.target=i||e.currentTarget},hide:function(){this.visible=!1},onContentClick:function(){this.selfClick=!0},onEnter:function(e){var i=this;J(e,{position:"absolute",top:"0"}),this.alignOverlay(),this.dismissable&&this.bindOutsideClickListener(),this.bindScrollListener(),this.bindResizeListener(),this.autoZIndex&&w.set("overlay",e,this.baseZIndex||this.$primevue.config.zIndex.overlay),this.overlayEventListener=function(n){i.container.contains(n.target)&&(i.selfClick=!0)},this.bindContentResizeListener(),this.focus(),v.on("overlay-click",this.overlayEventListener),this.$emit("show"),this.closeOnEscape&&this.bindDocumentKeyDownListener()},onLeave:function(){this.unbindOutsideClickListener(),this.unbindScrollListener(),this.unbindResizeListener(),this.unbindDocumentKeyDownListener(),this.unbindContentResizeListener(),v.off("overlay-click",this.overlayEventListener),this.overlayEventListener=null,this.$emit("hide")},onAfterLeave:function(e){this.autoZIndex&&w.clear(e)},alignOverlay:function(){Y(this.container,this.target,!1);var e=K(this.container),i=K(this.target),n=0;e.left<i.left&&(n=i.left-e.left),this.container.style.setProperty(X("popover.arrow.left").name,"".concat(n,"px")),e.top<i.top&&(this.container.setAttribute("data-p-popover-flipped","true"),!this.isUnstyled&&G(this.container,"p-popover-flipped"))},onContentKeydown:function(e){e.code==="Escape"&&this.closeOnEscape&&(this.hide(),W(this.target))},onButtonKeydown:function(e){switch(e.code){case"ArrowDown":case"ArrowUp":case"ArrowLeft":case"ArrowRight":e.preventDefault()}},focus:function(){var e=this.container.querySelector("[autofocus]");e&&e.focus()},onKeyDown:function(e){e.code==="Escape"&&this.closeOnEscape&&(this.visible=!1)},bindDocumentKeyDownListener:function(){this.documentKeydownListener||(this.documentKeydownListener=this.onKeyDown.bind(this),window.document.addEventListener("keydown",this.documentKeydownListener))},unbindDocumentKeyDownListener:function(){this.documentKeydownListener&&(window.document.removeEventListener("keydown",this.documentKeydownListener),this.documentKeydownListener=null)},bindOutsideClickListener:function(){var e=this;!this.outsideClickListener&&$()&&(this.outsideClickListener=function(i){e.visible&&!e.selfClick&&!e.isTargetClicked(i)&&(e.visible=!1),e.selfClick=!1},document.addEventListener("click",this.outsideClickListener))},unbindOutsideClickListener:function(){this.outsideClickListener&&(document.removeEventListener("click",this.outsideClickListener),this.outsideClickListener=null,this.selfClick=!1)},bindScrollListener:function(){var e=this;this.scrollHandler||(this.scrollHandler=new M(this.target,function(){e.visible&&(e.visible=!1)})),this.scrollHandler.bindScrollListener()},unbindScrollListener:function(){this.scrollHandler&&this.scrollHandler.unbindScrollListener()},bindResizeListener:function(){var e=this;this.resizeListener||(this.resizeListener=function(){e.visible&&!j()&&(e.visible=!1)},window.addEventListener("resize",this.resizeListener))},unbindResizeListener:function(){this.resizeListener&&(window.removeEventListener("resize",this.resizeListener),this.resizeListener=null)},bindContentResizeListener:function(){var e=this;this.contentResizeObserver||(this.contentResizeObserver=new ResizeObserver(function(){e.visible&&e.alignOverlay()}),this.contentResizeObserver.observe(this.container))},unbindContentResizeListener:function(){this.contentResizeObserver&&(this.contentResizeObserver.disconnect(),this.contentResizeObserver=null)},isTargetClicked:function(e){return this.eventTarget&&(this.eventTarget===e.target||this.eventTarget.contains(e.target))},containerRef:function(e){this.container=e},createStyle:function(){if(!this.styleElement&&!this.isUnstyled){var e;this.styleElement=document.createElement("style"),this.styleElement.type="text/css",Z(this.styleElement,"nonce",(e=this.$primevue)===null||e===void 0||(e=e.config)===null||e===void 0||(e=e.csp)===null||e===void 0?void 0:e.nonce),document.head.appendChild(this.styleElement);var i="";for(var n in this.breakpoints)i+=`
                        @media screen and (max-width: `.concat(n,`) {
                            .p-popover[`).concat(this.$attrSelector,`] {
                                width: `).concat(this.breakpoints[n],` !important;
                            }
                        }
                    `);this.styleElement.innerHTML=i}},destroyStyle:function(){this.styleElement&&(document.head.removeChild(this.styleElement),this.styleElement=null)},onOverlayClick:function(e){v.emit("overlay-click",{originalEvent:e,target:this.target})}},directives:{focustrap:te,ripple:ee},components:{Portal:Q}},Ee=["aria-modal"];function Oe(t,e,i,n,u,o){var L=le("Portal"),k=ae("focustrap");return h(),P(L,{appendTo:t.appendTo},{default:y(function(){return[E(ce,b({name:"p-anchored-overlay",onEnter:o.onEnter,onLeave:o.onLeave,onAfterLeave:o.onAfterLeave},t.ptm("transition")),{default:y(function(){return[u.visible?de((h(),O("div",b({key:0,ref:o.containerRef,role:"dialog","aria-modal":u.visible,onClick:e[3]||(e[3]=function(){return o.onOverlayClick&&o.onOverlayClick.apply(o,arguments)}),class:t.cx("root")},t.ptmi("root")),[t.$slots.container?z(t.$slots,"container",{key:0,closeCallback:o.hide,keydownCallback:function(p){return o.onButtonKeydown(p)}}):(h(),O("div",b({key:1,class:t.cx("content"),onClick:e[0]||(e[0]=function(){return o.onContentClick&&o.onContentClick.apply(o,arguments)}),onMousedown:e[1]||(e[1]=function(){return o.onContentClick&&o.onContentClick.apply(o,arguments)}),onKeydown:e[2]||(e[2]=function(){return o.onContentKeydown&&o.onContentKeydown.apply(o,arguments)})},t.ptm("content")),[z(t.$slots,"default")],16))],16,Ee)),[[k]]):ue("",!0)]}),_:3},16,["onEnter","onLeave","onAfterLeave"])]}),_:3},8,["appendTo"])}Ce.render=Oe;var ze={root:"p-fluid"},Se=V.extend({name:"fluid",classes:ze}),Re={name:"BaseFluid",extends:I,style:Se,provide:function(){return{$pcFluid:this,$parentInstance:this}}},F={name:"Fluid",extends:Re,inheritAttrs:!1};function Ke(t,e,i,n,u,o){return h(),O("div",b({class:t.cx("root")},t.ptmi("root")),[z(t.$slots,"default")],16)}F.render=Ke;const xe='input:not([type=checkbox]):not([type=file]),textarea,[contenteditable="true"],[role=combobox],[role=listbox],[role=switch],button';function Te(t){return t&&(t.querySelector('.rt [contenteditable="true"]')||t.querySelector("[data-focus-target]")||[...t.querySelectorAll(xe)].find(e=>!e.closest(".lbl")||e.matches("input[role=switch]")))||null}const De=["inert"],A={n:0},Fe={__name:"SchemaForm",props:{schema:{type:Array,required:!0},modelValue:{type:Object,required:!0},published:{type:Object,default:null},idPrefix:{type:String,default:""},readonly:{type:Boolean,default:!1},plainRequired:{type:Boolean,default:!1},quiet:{type:Boolean,default:!1}},emits:["update:modelValue"],setup(t,{expose:e,emit:i}){const n=t,u=i,o=oe();let L=A.n=(A.n||0)+1;const k=n.idPrefix||`sf${L}`,g=he({});C("formId",k),C("schemaForm",{open:g}),C("formReadonly",B(()=>n.readonly));const p=ve(null),H=B(()=>ye(n.schema).map(s=>{if(s.t==="readonly")return{f:s,ro:!0};const l=m(n.modelValue,s.k);return{f:s,v:l,changed:n.published?!se(s,l,m(n.published,s.k)):!1,error:!n.quiet&&ie(s,l)?n.plainRequired?q("forms.required_plain",{label:s.label}):re(s):""}})),U=(s,l)=>u("update:modelValue",x(n.modelValue,s,l));function _(s){u("update:modelValue",x(n.modelValue,s.k,ne(m(n.published,s.k)))),o.show(q("forms.reverted"))}async function N(s){let l=n.schema,r=String(s),c="";for(;r;){const a=l.find(d=>r===d.k||r.startsWith(d.k+"."));if(!a)break;if(a.t==="repeater"&&r.length>a.k.length){const d=r.slice(a.k.length+1).match(/^(\d+)(?:\.(.*))?$/);if(d){const R=(m(n.modelValue,c+a.k)||[])[Number(d[1])];R&&(g[c+a.k]=R._id),c=`${c}${a.k}.${d[1]}.`,l=a.sub,r=d[2]||"";continue}}break}await D(),await D();const f=p.value&&p.value.$el.querySelector(`[data-field-path="${CSS.escape(s)}"]`);if(!f)return!1;f.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}),f.classList.add("hl"),setTimeout(()=>f.classList.remove("hl"),1200);const S=Te(f);return S&&S.focus({preventScroll:!0}),!0}return e({focusField:N}),(s,l)=>(h(),P(fe(F),{ref_key:"root",ref:p,class:T(["schema-form",{"ro-zone":t.readonly}]),inert:t.readonly},{default:y(()=>[E(me,{items:H.value,"field-of":r=>r.f},{default:y(({item:r})=>[pe("div",{class:T({"ro-zone":r.f.ro}),inert:r.f.ro||void 0},[E(be,{field:r.f,path:r.f.k,"model-value":r.v,top:!r.ro,changed:r.changed,error:r.error||"","onUpdate:modelValue":c=>U(r.f.k,c),onRevert:c=>_(r.f)},null,8,["field","path","model-value","top","changed","error","onUpdate:modelValue","onRevert"])],10,De)]),_:1},8,["items","field-of"])]),_:1},8,["class","inert"]))}};export{Fe as _,F as a,Ce as s};
