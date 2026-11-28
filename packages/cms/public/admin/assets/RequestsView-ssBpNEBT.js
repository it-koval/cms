import{_ as Se,c as Y,b as F,A as Oe,v as X,H as st,aW as it,aX as rt,k as Ne,l as Ee,x as _e,t as he,w as $e,d as Ce,bH as ot,aJ as Me,T as ut,aq as dt,e as H,y as je,b3 as ct,a$ as vt,u as Ae,q as mt,a0 as pt,$ as ft,a1 as _t,a2 as ht,s as yt,b9 as Be,bc as Ue,bk as bt,r as De,bm as gt,p as qt,bI as kt,f as wt,bb as xt,B as $t}from"./start-NmnF4mPP.js";import{a as Z}from"./index-BwpdiOBL.js";import{A as Ct}from"./AdaptiveTable-Cp85dvH5.js";import{_ as me}from"./AnySelect-AdiRXrzV.js";import{B as Tt,s as Pt,f as St,p as Ot}from"./primevue-B2717o0s.js";import{k as r,l as y,O as D,P as ae,m as j,p as n,q as pe,C as h,A as q,B as f,N as c,v as s,f as e,t as N,K as x,b as We,w as be,c as He,y as Fe,z as Te,D as re,a as K,n as zt,s as Vt,o as Rt}from"./vue-C1zquonz.js";import{_ as Le}from"./StatusChip-DwXi6dP3.js";import{t}from"./index-s-1F8IC7.js";import{s as E}from"./index-DnrpL2Q9.js";import{w as J,c as xe,a as Bt,b as Ut,d as ie,e as Dt,r as Lt,s as Kt,i as fe}from"./requestMeta-CTP8oyLW.js";import{W as ye,w as oe}from"./requests-7JHHs_eQ.js";import{_ as It}from"./FilterSheet-BPt8vT2o.js";import"./http-0DdxLRkM.js";import"./index-DELDDBlw.js";import"./index-DZxHQxRR.js";var Nt=`
    .p-timeline {
        display: flex;
        flex-grow: 1;
        flex-direction: column;
        direction: ltr;
        list-style: none;
        margin: 0;
        padding: 0;
    }

    .p-timeline-left .p-timeline-event-opposite {
        text-align: right;
    }

    .p-timeline-left .p-timeline-event-content {
        text-align: left;
    }

    .p-timeline-right .p-timeline-event {
        flex-direction: row-reverse;
    }

    .p-timeline-right .p-timeline-event-opposite {
        text-align: left;
    }

    .p-timeline-right .p-timeline-event-content {
        text-align: right;
    }

    .p-timeline-vertical.p-timeline-alternate .p-timeline-event:nth-child(even) {
        flex-direction: row-reverse;
    }

    .p-timeline-vertical.p-timeline-alternate .p-timeline-event:nth-child(odd) .p-timeline-event-opposite {
        text-align: right;
    }

    .p-timeline-vertical.p-timeline-alternate .p-timeline-event:nth-child(odd) .p-timeline-event-content {
        text-align: left;
    }

    .p-timeline-vertical.p-timeline-alternate .p-timeline-event:nth-child(even) .p-timeline-event-opposite {
        text-align: left;
    }

    .p-timeline-vertical.p-timeline-alternate .p-timeline-event:nth-child(even) .p-timeline-event-content {
        text-align: right;
    }

    .p-timeline-vertical .p-timeline-event-opposite,
    .p-timeline-vertical .p-timeline-event-content {
        padding: dt('timeline.vertical.event.content.padding');
    }

    .p-timeline-vertical .p-timeline-event-connector {
        width: dt('timeline.event.connector.size');
    }

    .p-timeline-event {
        display: flex;
        position: relative;
        min-height: dt('timeline.event.min.height');
    }

    .p-timeline-event:last-child {
        min-height: 0;
    }

    .p-timeline-event-opposite {
        flex: 1;
    }

    .p-timeline-event-content {
        flex: 1;
    }

    .p-timeline-event-separator {
        flex: 0;
        display: flex;
        align-items: center;
        flex-direction: column;
    }

    .p-timeline-event-marker {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        position: relative;
        align-self: baseline;
        border-width: dt('timeline.event.marker.border.width');
        border-style: solid;
        border-color: dt('timeline.event.marker.border.color');
        border-radius: dt('timeline.event.marker.border.radius');
        width: dt('timeline.event.marker.size');
        height: dt('timeline.event.marker.size');
        background: dt('timeline.event.marker.background');
    }

    .p-timeline-event-marker::before {
        content: ' ';
        border-radius: dt('timeline.event.marker.content.border.radius');
        width: dt('timeline.event.marker.content.size');
        height: dt('timeline.event.marker.content.size');
        background: dt('timeline.event.marker.content.background');
    }

    .p-timeline-event-marker::after {
        content: ' ';
        position: absolute;
        width: 100%;
        height: 100%;
        border-radius: dt('timeline.event.marker.border.radius');
        box-shadow: dt('timeline.event.marker.content.inset.shadow');
    }

    .p-timeline-event-connector {
        flex-grow: 1;
        background: dt('timeline.event.connector.color');
    }

    .p-timeline-horizontal {
        flex-direction: row;
    }

    .p-timeline-horizontal .p-timeline-event {
        flex-direction: column;
        flex: 1;
    }

    .p-timeline-horizontal .p-timeline-event:last-child {
        flex: 0;
    }

    .p-timeline-horizontal .p-timeline-event-separator {
        flex-direction: row;
    }

    .p-timeline-horizontal .p-timeline-event-connector {
        width: 100%;
        height: dt('timeline.event.connector.size');
    }

    .p-timeline-horizontal .p-timeline-event-opposite,
    .p-timeline-horizontal .p-timeline-event-content {
        padding: dt('timeline.horizontal.event.content.padding');
    }

    .p-timeline-horizontal.p-timeline-alternate .p-timeline-event:nth-child(even) {
        flex-direction: column-reverse;
    }

    .p-timeline-bottom .p-timeline-event {
        flex-direction: column-reverse;
    }
`,Et={root:function(d){var b=d.props;return["p-timeline p-component","p-timeline-"+b.align,"p-timeline-"+b.layout]},event:"p-timeline-event",eventOpposite:"p-timeline-event-opposite",eventSeparator:"p-timeline-event-separator",eventMarker:"p-timeline-event-marker",eventConnector:"p-timeline-event-connector",eventContent:"p-timeline-event-content"},Mt=Tt.extend({name:"timeline",style:Nt,classes:Et}),jt={name:"BaseTimeline",extends:Pt,props:{value:null,align:{mode:String,default:"left"},layout:{mode:String,default:"vertical"},dataKey:null},style:Mt,provide:function(){return{$pcTimeline:this,$parentInstance:this}}};function ue(o){"@babel/helpers - typeof";return ue=typeof Symbol=="function"&&typeof Symbol.iterator=="symbol"?function(d){return typeof d}:function(d){return d&&typeof Symbol=="function"&&d.constructor===Symbol&&d!==Symbol.prototype?"symbol":typeof d},ue(o)}function Ke(o,d,b){return(d=At(d))in o?Object.defineProperty(o,d,{value:b,enumerable:!0,configurable:!0,writable:!0}):o[d]=b,o}function At(o){var d=Wt(o,"string");return ue(d)=="symbol"?d:d+""}function Wt(o,d){if(ue(o)!="object"||!o)return o;var b=o[Symbol.toPrimitive];if(b!==void 0){var C=b.call(o,d);if(ue(C)!="object")return C;throw new TypeError("@@toPrimitive must return a primitive value.")}return(d==="string"?String:Number)(o)}var Ge={name:"Timeline",extends:jt,inheritAttrs:!1,methods:{getKey:function(d,b){return this.dataKey?Ot(d,this.dataKey):b},getPTOptions:function(d,b){return this.ptm(d,{context:{index:b,count:this.value.length}})}},computed:{dataP:function(){return St(Ke(Ke({},this.layout,this.layout),this.align,this.align))}}},Ht=["data-p"],Ft=["data-p"],Gt=["data-p"],Jt=["data-p"],Xt=["data-p"],Yt=["data-p"],Qt=["data-p"];function Zt(o,d,b,C,T,l){return r(),y("ol",j({class:o.cx("root")},o.ptmi("root"),{"data-p":l.dataP}),[(r(!0),y(D,null,ae(o.value,function(u,g){return r(),y("li",j({key:l.getKey(u,g),class:o.cx("event")},{ref_for:!0},l.getPTOptions("event",g),{"data-p":l.dataP}),[n("div",j({class:o.cx("eventOpposite",{index:g})},{ref_for:!0},l.getPTOptions("eventOpposite",g),{"data-p":l.dataP}),[pe(o.$slots,"opposite",{item:u,index:g})],16,Gt),n("div",j({class:o.cx("eventSeparator")},{ref_for:!0},l.getPTOptions("eventSeparator",g),{"data-p":l.dataP}),[pe(o.$slots,"marker",{item:u,index:g},function(){return[n("div",j({class:o.cx("eventMarker")},{ref_for:!0},l.getPTOptions("eventMarker",g),{"data-p":l.dataP}),null,16,Xt)]}),g!==o.value.length-1?pe(o.$slots,"connector",{key:0,item:u,index:g},function(){return[n("div",j({class:o.cx("eventConnector")},{ref_for:!0},l.getPTOptions("eventConnector",g),{"data-p":l.dataP}),null,16,Yt)]}):h("",!0)],16,Jt),n("div",j({class:o.cx("eventContent")},{ref_for:!0},l.getPTOptions("eventContent",g),{"data-p":l.dataP}),[pe(o.$slots,"content",{item:u,index:g})],16,Qt)],16,Ft)}),128))],16,Ht)}Ge.render=Zt;function Pe(o){switch(o){case"new":return{severity:void 0,class:"wc-new"};case"progress":return{severity:"info",class:"wc-progress"};case"closed":return{severity:"secondary",class:"wc-closed"};case"spam":return{severity:"secondary",class:"wc-spam line-through"};default:return{severity:"secondary",class:"wc-other"}}}const ea={class:"kv rd-details"},ta={class:"num"},aa={class:"num"},na={key:1,class:"muted"},la={__name:"RequestDetails",props:{request:{type:Object,required:!0},form:{type:Object,default:null}},setup(o){const d=o,b=["comment","message","note","text"],C=new Set(["name","phone","city"]),T=x(()=>{var k;return((k=d.form)==null?void 0:k.fields)||[]}),l=k=>T.value.find(S=>S.k===k),u=k=>{var S;return((S=l(k))==null?void 0:S.detail)!==!1},g=(k,S)=>{var P;return((P=l(k))==null?void 0:P.label)||t(S)},B=x(()=>u("phone")?Array.from(String(d.request.phone||"")).slice(0,32).join(""):""),z=x(()=>B.value.replace(/[^\d+]/g,""));function U(k){return k!=null&&typeof k!="object"&&String(k).trim()!==""}const $=x(()=>b.find(k=>{var P;const S=(P=d.request.data)==null?void 0:P[k];return S&&S!=="0"&&typeof S!="object"})),O=x(()=>{if($.value)return u($.value)?g($.value,"ui.rd_message"):null;const k=b.map(l).filter(Boolean);if(!k.length)return t("ui.rd_message");const S=k.find(P=>{var w;return P.detail!==!1&&!U((w=d.request.data)==null?void 0:w[P.k])});return(S==null?void 0:S.label)||null}),ne=x(()=>{var S,P;const k=[];for(const w of T.value){if(w.detail===!1||C.has(w.k)||w.k===$.value||!Object.hasOwn(d.request.data||{},w.k))continue;const M=d.request.data[w.k];if(!U(M))continue;let V=String(M);typeof M=="boolean"&&(V=t(M?"collections.yes":"collections.no")),w.t==="select"&&(V=((P=(S=w.opts)==null?void 0:S.find(([ee])=>String(ee)===V))==null?void 0:P[1])||V),k.push({key:w.k,label:w.label,text:V})}return k});return(k,S)=>(r(),y(D,null,[z.value?(r(),q(e(F),{key:0,as:"a",class:"rd-call",href:"tel:"+z.value},{default:f(()=>[c(Y,{name:"phone"}),n("span",null,s(e(t)("ui.rd_call",{phone:B.value})),1)]),_:1},8,["href"])):h("",!0),n("dl",ea,[n("dt",null,s(e(t)("ui.rd_number")),1),n("dd",ta,s(e(t)("ui.rq_number",{id:o.request.id})),1),o.request.name&&u("name")?(r(),y(D,{key:0},[n("dt",null,s(g("name","ui.rd_name")),1),n("dd",null,s(o.request.name),1)],64)):h("",!0),o.request.phone&&u("phone")?(r(),y(D,{key:1},[n("dt",null,s(g("phone","ui.rd_phone")),1),n("dd",aa,s(o.request.phone),1)],64)):h("",!0),o.request.city&&u("city")?(r(),y(D,{key:2},[n("dt",null,s(g("city","ui.rd_city")),1),n("dd",null,s(o.request.city),1)],64)):h("",!0),n("dt",null,s(e(t)("ui.rd_form")),1),n("dd",null,s(o.request.place),1),e(Oe)()&&o.request.locale?(r(),y(D,{key:3},[n("dt",null,s(e(t)("ui.rd_site_language")),1),n("dd",null,s(e(X)(o.request.locale)),1)],64)):h("",!0),O.value?(r(),y(D,{key:4},[n("dt",null,s(O.value),1),n("dd",null,[o.request.note?(r(),y(D,{key:0},[N(s(o.request.note),1)],64)):(r(),y("span",na,s(e(t)("ui.rd_no_message")),1))])],64)):h("",!0),(r(!0),y(D,null,ae(ne.value,P=>(r(),y(D,{key:P.key},[n("dt",null,s(P.label),1),n("dd",null,s(P.text),1)],64))),128))])],64))}},sa=Se(la,[["__scopeId","data-v-485b8491"]]);function ia(o,d){let b=null;const C=We({text:o,saved:o,saving:!1,get dirty(){return this.text.trim()!==this.saved.trim()},async save(){if(b)return b;if(C.dirty){C.saving=!0,b=T();try{await b}finally{b=null,C.saving=!1}}}});async function T(){for(;C.dirty;){const l=C.text.trim();await d(l),C.saved=l}}return C}const ra=["aria-label"],oa={class:"rd-head"},ua={class:"muted num rd-when"},da={"aria-hidden":"true"},ca={class:"sr"},va={class:"rd-sec"},ma={class:"rd-h"},pa={key:1,class:"rd-ch"},fa={class:"rd-ch-h"},_a={key:2,class:"rd-send"},ha={class:"num"},ya={class:"rd-sec"},ba={class:"rd-h",id:"rd-work"},ga={class:"muted rd-hint"},qa={class:"rd-sec"},ka={class:"rd-h",for:"rd-note"},wa={class:"rd-note-f"},xa={class:"muted rd-hint"},$a={__name:"RequestDrawer",props:{requestId:{type:Number,default:null}},emits:["close","changed"],setup(o,{emit:d}){const b=o,C=d,T=Ae(),l=mt(),u=K(null),g=K(!1),B=K(!1),z=K(""),U=Vt(null);let $=0;const O=x(()=>je("requests","edit")),ne=x(()=>b.requestId!=null),k=st({close:()=>C("close"),scrollLock:!0}),S=ye.map(([v,m])=>({value:v,label:m})),P=K("new");be(()=>u.value?J(u.value):"new",v=>{P.value=v},{immediate:!0});const w=x(()=>u.value?J(u.value):"new"),M=x(()=>!!u.value&&ie(u.value)),V=x(()=>u.value?Dt(u.value):[]),ee=x(()=>u.value?Kt(u.value):[]),ge=x(()=>u.value&&ct(vt.forms,u.value.form));async function qe(v){const m=++$;if(u.value=null,U.value=null,B.value=!1,z.value="",g.value=v!=null,v!=null)try{const I=await H.requests.get(v);if(m!==$)return;u.value=I,U.value=ia(Ut(I),R=>H.requests.update(v,{comment:R}))}catch(I){if(m!==$)return;T.error(I.message||t("ui.rd_open_failed")),C("close")}finally{m===$&&(g.value=!1)}}be(()=>b.requestId,qe,{immediate:!0}),He(()=>{$++});async function ke(v){if(P.value=v??w.value,!u.value||!v||B.value||z.value||v===w.value){await zt(),P.value=w.value;return}const m=$,I=u.value.id;B.value=!0;try{const R=await H.requests.update(I,{work:v});if(C("changed"),m!==$)return;u.value=R,T.show(t("ui.rd_status_set",{id:I,status:oe(v)}))}catch(R){m===$&&(P.value=w.value,T.error(R.message||t("ui.rd_status_failed")))}finally{m===$&&(B.value=!1)}}async function A(v){if(!u.value||B.value||z.value)return;const m=$,I=u.value.id;z.value=v||"all";try{const R=await H.requests.resend(I,v?{channel:v}:void 0);if(C("changed"),m!==$)return;u.value=R;const W=Lt(R,v);W.state==="queued"?T.show(t("ui.rd_queued")):W.state==="pending"?T.error(t("ui.rd_not_sent")):W.state==="failed"?T.error(W.error||t("ui.rd_resend_failed")):T.show(t("ui.rd_delivered",{id:I}))}catch(R){m===$&&T.error(R.message||t("ui.rd_resend_failed"))}finally{m===$&&(z.value="")}}async function te(){const v=U.value;if(!(!v||!v.dirty||v.saving))try{await v.save(),U.value===v&&T.show(t("ui.rd_note_saved"))}catch(m){U.value===v&&T.error(m.message||t("ui.rd_note_failed"))}}async function Q(){const v=U.value;if(!v||!v.dirty&&!v.saving)return!0;try{return await v.save(),!0}catch(m){return l({title:t("settings.leave_title"),message:t("collections.leave_unsaved_text",{reason:m.message||t("ui.rd_note_failed")}),confirmLabel:t("settings.leave_confirm"),cancelLabel:t("settings.stay"),danger:!0})}}return it(Q),rt((v,m)=>v.params.id===m.params.id||Q()),(v,m)=>{const I=Fe("tooltip");return r(),q(e(dt),j({visible:ne.value},e(k).bind,{position:"right",header:u.value?e(t)("ui.rd_title",{id:u.value.id}):e(t)("ui.rd_title_plain"),class:"rd-drawer",style:{width:"min(480px, 100vw)"},"close-on-escape":!1,"block-scroll":!0,"onUpdate:visible":m[4]||(m[4]=R=>!R&&C("close"))}),{footer:f(()=>[c(e(F),{variant:"outlined",severity:"secondary",label:e(t)("ui.close"),onClick:m[3]||(m[3]=R=>C("close"))},null,8,["label"])]),default:f(()=>{var R,W,le;return[g.value&&!u.value?(r(),y("div",{key:0,class:"itk-sk","aria-busy":"true","aria-label":e(t)("ui.loading")},[(r(!0),y(D,null,ae(e(Ne)(7),_=>(r(),q(e(Ee),{key:_.key,width:_.width,height:_.height},null,8,["width","height"]))),128))],8,ra)):u.value?(r(),y(D,{key:1},[n("div",oa,[c(e(E),j({value:e(oe)(w.value)},e(Pe)(w.value)),null,16,["value"]),n("span",ua,s(e(_e)(u.value.dt)),1),e(Oe)()&&u.value.locale?Te((r(),q(e(E),{key:0,class:"lg rd-lg",severity:"secondary"},{default:f(()=>[n("span",da,s(e(he)(u.value.locale)),1),n("span",ca," ("+s(e(X)(u.value.locale))+")",1)]),_:1})),[[I,e($e)(e(X)(u.value.locale))]]):h("",!0)]),n("section",va,[n("div",ma,[N(s(e(t)("ui.rd_delivery"))+" ",1),(R=u.value.queuedChannels)!=null&&R.length?(r(),q(e(E),{key:0,severity:"secondary",role:"status",value:e(t)("ui.rd_queued")},null,8,["value"])):(r(),q(Le,{key:1,status:M.value?"failed":u.value.delivery==="pending"?"pending":"delivered"},null,8,["status"]))]),M.value&&!((W=u.value.queuedChannels)!=null&&W.length)?(r(),q(e(Ce),{key:0,severity:"error",closable:!1},{default:f(()=>[n("b",null,s(e(t)("ui.rd_failed_lead")),1),N(" "+s(e(t)("ui.rd_failed_text")),1)]),_:1})):h("",!0),V.value.length?(r(),y("ul",pa,[(r(!0),y(D,null,ae(V.value,_=>{var G,de;return r(),y("li",{key:_.channel},[n("div",fa,[n("b",null,s(e(xe)(_.channel)),1),(G=u.value.queuedChannels)!=null&&G.includes(_.channel)?(r(),q(e(E),{key:0,severity:"secondary",role:"status",value:e(t)("ui.rd_queued")},null,8,["value"])):(r(),q(Le,{key:1,status:e(Bt)(_.state)},null,8,["status"])),_.state==="failed"&&O.value&&!((de=u.value.queuedChannels)!=null&&de.includes(_.channel))?(r(),q(e(F),{key:2,class:"rd-ch-b",size:"small",variant:"outlined",severity:"secondary",loading:z.value===_.channel,disabled:B.value||!!z.value,label:e(t)("ui.rd_resend_channel",{channel:e(xe)(_.channel)}),onClick:se=>A(_.channel)},{icon:f(()=>[c(Y,{name:"refresh",size:"s14"})]),_:1},8,["loading","disabled","label","onClick"])):h("",!0)])])}),128))])):h("",!0),ee.value.length&&O.value?(r(),y("div",_a,[(r(!0),y(D,null,ae(ee.value.filter(_=>{var G;return!((G=u.value.queuedChannels)!=null&&G.includes(_))}),_=>(r(),q(e(F),{key:_,size:"small",variant:"outlined",severity:"secondary",loading:z.value===_,disabled:B.value||!!z.value,label:e(t)("ui.rd_send_channel",{channel:e(xe)(_)}),onClick:G=>A(_)},{icon:f(()=>[c(Y,{name:"send",size:"s14"})]),_:1},8,["loading","disabled","label","onClick"]))),128))])):h("",!0),c(e(Ge),{class:"rd-log",value:u.value.log,layout:"vertical",align:"left"},{marker:f(({item:_})=>[n("span",{class:re(["d",{f:_[0]==="fail"}])},null,2)]),content:f(({item:_})=>[n("span",{class:re({f:_[0]==="fail"})},[N(s(_[1]),1),n("small",ha,s(e(ot)(_[2])),1)],2)]),_:1},8,["value"]),M.value&&O.value&&!V.value.length&&!((le=u.value.queuedChannels)!=null&&le.length)?(r(),q(e(F),{key:3,class:"rd-resend",loading:z.value==="all",disabled:B.value||!!z.value,label:e(t)("ui.rd_resend"),onClick:m[0]||(m[0]=_=>A())},{icon:f(()=>[c(Y,{name:"refresh",size:"s16"})]),_:1},8,["loading","disabled","label"])):h("",!0)]),c(sa,{request:u.value,form:ge.value},null,8,["request","form"]),n("section",ya,[n("div",ba,s(e(t)("ui.rd_status")),1),c(e(Me),{"model-value":P.value,options:e(S),"option-label":"label","option-value":"value","allow-empty":!1,disabled:B.value||!!z.value||!O.value,"aria-labelledby":"rd-work","onUpdate:modelValue":ke},null,8,["model-value","options","disabled"]),n("p",ga,s(e(t)(O.value?"ui.rd_status_hint_edit":"ui.rd_status_hint_view")),1)]),n("section",qa,[n("label",ka,s(e(t)("ui.rd_note")),1),c(e(ut),{id:"rd-note",modelValue:U.value.text,"onUpdate:modelValue":m[1]||(m[1]=_=>U.value.text=_),rows:"3",maxlength:"500",readonly:!O.value,placeholder:O.value?e(t)("ui.rd_note_placeholder"):e(t)("ui.rd_note_none")},null,8,["modelValue","readonly","placeholder"]),n("div",wa,[n("span",xa,s(e(t)("ui.rd_note_hint")),1),O.value?(r(),q(e(F),{key:0,size:"small",variant:"outlined",severity:"secondary",disabled:!U.value.dirty||U.value.saving,label:e(t)("ui.save"),onClick:m[2]||(m[2]=_=>te())},{icon:f(()=>[c(Y,{name:"save",size:"s14"})]),_:1},8,["disabled","label"])):h("",!0)])])],64)):h("",!0)]}),_:1},16,["visible","header"])}}},Ca=Se($a,[["__scopeId","data-v-54ac338c"]]),Ta={class:"page"},Pa={class:"page-h"},Sa={class:"sub"},Oa={class:"sr",for:"rq-q"},za={key:1,class:"rq-dates"},Va={for:"rq-from"},Ra={for:"rq-to"},Ba={class:"grow num","aria-live":"polite"},Ua={key:1,class:"rq-pad"},Da={key:2,class:"rq-pad"},La=["aria-label"],Ka={class:"rq-c1"},Ia={class:"num"},Na={class:"muted num"},Ea={class:"rq-c2 ph"},Ma={key:0,class:"rq-c3 muted"},ja={key:1,class:"rq-c4"},Aa={"aria-hidden":"true"},Wa={class:"sr"},Ha={key:0,class:"rq-spam muted"},Fa={class:"rq-id"},Ga={class:"ph"},Ja={"aria-hidden":"true"},Xa={class:"sr"},Ya={class:"rq-st"},Qa={class:"rq-c1"},Za={class:"num"},en={class:"muted num"},tn={class:"rq-c2 ph"},an={key:0,class:"rq-c3 muted"},nn={key:1,class:"rq-c3 rq-card-form"},ln={class:"rq-c4"},sn={"aria-hidden":"true"},rn={class:"sr"},Ie="requests.view",on={__name:"RequestsView",setup(o){const d=pt(),b=ft(),C=Ae(),T=Oe(),l=We({q:"",status:"",form:"",locale:"",period:"",from:"",to:""});typeof d.query.status=="string"&&[...ye.map(i=>i[0]),"failed"].includes(d.query.status)&&(l.status=d.query.status);const u=K([]),g=K(0),B=K(1),z=K(50),U=K([]),$=K(!0),O=K(!0),{cursors:ne,position:k,accept:S,parameters:P}=kt(),w=K(""),M=new Date,V=u,ee=x(()=>!!(l.q||l.status||l.form||l.locale||l.period)),ge=x(()=>[l.status,l.form,l.locale,l.period].filter(Boolean).length),qe=x(()=>l.period==="custom"&&l.from&&l.to&&l.from>l.to),ke=x(()=>d.params.id?Number(d.params.id):null);let A=0;async function te(i=!1){const p=++A;$.value=!0,i&&(O.value=!0),w.value="";try{const L=P(),a=await H.requests.list({...l,page:B.value,perPage:z.value,...L});if(p!==A)return;const ve=Math.max(1,Math.ceil(a.total/a.perPage));if(!a.items.length&&(a.page>ve||L.cursor))return Q(Math.min(a.page,ve),!0);S(a),u.value=a.items,g.value=a.total,O.value=!1}catch(L){p===A&&(w.value=L.message||t("ui.rq_load_failed"))}finally{p===A&&($.value=!1)}}function Q(i,p=!1){return clearTimeout(se),k(i,p),B.value=i,te(!0)}function v(i){z.value=i,Q(1,!0)}const m=K("table");Rt(async()=>{U.value=await H.requests.forms().catch(()=>[]);const i=await H.prefs.get(Ie);(i==="board"||i==="table")&&(m.value=i),await te()});function I(i){m.value=i,H.prefs.put(Ie,i).catch(()=>{})}const R=ye.filter(i=>i[0]!=="spam").map(([i,p])=>({value:i,label:p})),W=x(()=>V.value.filter(i=>J(i)!=="spam")),le=x(()=>V.value.length-W.value.length),_=K(!1),G=x(()=>je("requests","edit"));async function de({item:i,to:p}){if(!G.value||_.value)return;const L=u.value;u.value=u.value.map(a=>a.id===i.id?{...a,work:p}:a),_.value=!0;try{await H.requests.update(i.id,{work:p}),await we(),C.show(t("ui.rq_moved",{id:i.id,status:oe(p)}),{undoLabel:t("ui.toast_return"),undo:async()=>{try{await H.requests.update(i.id,{work:J(i)}),await we()}catch(a){C.error(a.message)}}})}catch(a){u.value=L,C.error(a.message||t("ui.rq_move_failed"))}finally{_.value=!1}}let se=null;be(()=>l.q,()=>{++A,k(1,!0),B.value=1,O.value=$.value=!0,clearTimeout(se),se=setTimeout(()=>Q(1,!0),220)}),be(()=>[l.status,l.form,l.locale,l.period,l.from,l.to],()=>Q(1,!0)),He(()=>{++A,clearTimeout(se)});const Je=x(()=>[{value:"",label:t("ui.rq_any_status")},...ye.map(i=>({value:i[0],label:i[1]})),{value:"failed",label:t("ui.rq_failed")}]),Xe=x(()=>[{value:"",label:t("ui.rq_any_form")},...U.value.map(i=>({value:i.key,label:i.title}))]),Ye=x(()=>[{value:"",label:t("ui.rq_any_language")},...wt.languages.list.map(i=>({value:i.code,label:i.name}))]),Qe=x(()=>[{value:"",label:t("ui.rq_period_all")},{value:"today",label:t("ui.rq_period_today")},{value:"7",label:t("ui.rq_period_7")},{value:"30",label:t("ui.rq_period_30")},{value:"custom",label:t("ui.rq_period_custom")}]),Ze=x(()=>[{value:"table",label:t("ui.rq_table")},{value:"board",label:t("ui.rq_board")}]),ze=(i,p)=>{const L=xt(p);L!==l[i]&&(l[i]=L)},et=i=>{i&&i!==m.value&&I(i)};function tt(i){if(i.key!=="Enter"&&i.key!==" ")return;const p=i.target;if(!(p instanceof HTMLElement)||!p.matches("tr[data-p-index]"))return;const L=V.value[Number(p.dataset.pIndex)];L&&(i.preventDefault(),ce(L))}const at={bodyRow:({context:i})=>({tabindex:0,"aria-label":V.value[i.index]?Re(V.value[i.index]):void 0})};function Ve(){Object.assign(l,{q:"",status:"",form:"",locale:"",period:"",from:"",to:""})}const ce=i=>b.push({name:"requests",params:{id:i.id}}),nt=()=>b.push({name:"requests"});async function we(){await Promise.all([te(),$t()])}const lt=x(()=>t("ui.rq_count",{count:V.value.length,total:g.value})),Re=i=>t("ui.rq_card_label",{id:i.id,phone:i.phone})+(fe(i)?", "+t("ui.rq_row_new"):"")+(T?", "+X(i.locale):"");return(i,p)=>{const L=Fe("tooltip");return r(),y("div",Ta,[n("div",Pa,[n("div",null,[n("h1",null,s(e(t)("ui.rq_title")),1),n("p",Sa,s(e(t)("ui.rq_sub")),1)])]),c(e(qt),{class:"rq-sheet","aria-busy":$.value},{content:f(()=>[n("div",{class:re(["rq-bar",{"rq-multi":e(T)}])},[c(e(_t),{class:"rq-search"},{default:f(()=>[n("label",Oa,s(e(t)("ui.rq_search_label")),1),c(e(ht),null,{default:f(()=>[c(Y,{name:"search",size:"s16"})]),_:1}),c(e(yt),{id:"rq-q",modelValue:l.q,"onUpdate:modelValue":p[0]||(p[0]=a=>l.q=a),type:"search",placeholder:e(t)("ui.rq_phone"),inputmode:"tel",autocomplete:"off"},null,8,["modelValue","placeholder"])]),_:1}),c(It,{count:ge.value,onReset:Ve},{default:f(()=>[c(me,{"model-value":l.status,options:Je.value,"aria-label":e(t)("ui.rq_status"),"onUpdate:modelValue":p[1]||(p[1]=a=>l.status=a)},null,8,["model-value","options","aria-label"]),c(me,{"model-value":l.form,options:Xe.value,"aria-label":e(t)("ui.rq_form"),"onUpdate:modelValue":p[2]||(p[2]=a=>l.form=a)},null,8,["model-value","options","aria-label"]),e(T)?(r(),q(me,{key:0,"model-value":l.locale,options:Ye.value,"aria-label":e(t)("ui.rq_locale_label"),"onUpdate:modelValue":p[3]||(p[3]=a=>l.locale=a)},null,8,["model-value","options","aria-label"])):h("",!0),c(me,{"model-value":l.period,options:Qe.value,"aria-label":e(t)("ui.rq_period"),"onUpdate:modelValue":p[4]||(p[4]=a=>l.period=a)},null,8,["model-value","options","aria-label"]),l.period==="custom"?(r(),y("span",za,[n("label",Va,s(e(t)("ui.rq_from")),1),c(e(Be),{"input-id":"rq-from","model-value":e(Ue)(l.from),"date-format":"yy-mm-dd","manual-input":"","show-button-bar":"","append-to":"body","max-date":e(M),"onUpdate:modelValue":p[5]||(p[5]=a=>ze("from",a))},null,8,["model-value","max-date"]),n("label",Ra,s(e(t)("ui.rq_to")),1),c(e(Be),{"input-id":"rq-to","model-value":e(Ue)(l.to),"date-format":"yy-mm-dd","manual-input":"","show-button-bar":"","append-to":"body","max-date":e(M),"onUpdate:modelValue":p[6]||(p[6]=a=>ze("to",a))},null,8,["model-value","max-date"])])):h("",!0)]),_:1},8,["count"]),n("span",Ba,s(O.value?"":lt.value),1),c(e(Me),{class:"rq-views","model-value":m.value,options:Ze.value,"option-label":"label","option-value":"value","allow-empty":!1,"aria-label":e(t)("ui.rq_view"),"onUpdate:modelValue":et},null,8,["model-value","options","aria-label"])],2),qe.value?(r(),q(e(Ce),{key:0,class:"rq-warn",severity:"warn",closable:!1},{default:f(()=>[N(s(e(t)("ui.rq_bad_range")),1)]),_:1})):h("",!0),w.value?(r(),y("div",Ua,[c(e(Ce),{severity:"error",closable:!1},{default:f(()=>[N(s(w.value)+" ",1),c(e(F),{size:"small",variant:"outlined",severity:"secondary",label:e(t)("ui.retry"),onClick:p[7]||(p[7]=a=>te())},null,8,["label"])]),_:1})])):h("",!0),O.value&&$.value?(r(),y("div",Da,[n("div",{class:"itk-sk","aria-busy":"true","aria-label":e(t)("ui.loading")},[(r(!0),y(D,null,ae(e(Ne)(6),a=>(r(),q(e(Ee),{key:a.key,width:a.width,height:a.height},null,8,["width","height"]))),128))],8,La)])):!O.value&&e(V).length&&m.value==="board"?(r(),y(D,{key:3},[c(bt,{columns:e(R),items:W.value,"column-of":e(J),label:a=>e(t)("ui.rq_card_label",{id:a.id,phone:a.phone}),disabled:_.value||!G.value,"aria-label":e(t)("ui.rq_board_label"),"empty-text":e(t)("ui.rq_board_empty"),onMove:de},{card:f(({item:a})=>[c(e(F),{class:re(["rq-card",{unread:e(fe)(a)}]),variant:"text",severity:"secondary",onClick:ve=>ce(a)},{default:f(()=>[n("span",Ka,[n("b",Ia,s(e(t)("ui.rq_number",{id:a.id})),1),n("span",Na,s(e(_e)(a.dt)),1)]),n("span",Ea,s(a.phone),1),a.city||a.place?(r(),y("span",Ma,s([a.city,a.place].filter(Boolean).join(" · ")),1)):h("",!0),e(ie)(a)||e(T)?(r(),y("span",ja,[e(ie)(a)?(r(),q(e(E),{key:0,severity:"danger"},{default:f(()=>[c(Y,{name:"warn",size:"s14"}),N(s(e(t)("ui.rq_not_delivered")),1)]),_:1})):h("",!0),e(T)?Te((r(),q(e(E),{key:1,class:"lg",severity:"secondary"},{default:f(()=>[n("span",Aa,s(e(he)(a.locale)),1),n("span",Wa," ("+s(e(X)(a.locale))+")",1)]),_:2},1024)),[[L,e($e)(e(X)(a.locale))]]):h("",!0)])):h("",!0)]),_:2},1032,["class","onClick"])]),_:1},8,["columns","items","column-of","label","disabled","aria-label","empty-text"]),le.value?(r(),y("p",Ha,s(e(t)("ui.rq_spam_hidden",{count:le.value})),1)):h("",!0)],64)):!O.value&&e(V).length?(r(),q(Ct,{key:4,class:"rq-t",value:e(V),"data-key":"id","row-class":a=>e(fe)(a)?"rq-row unread":"rq-row",pt:at,"aria-label":e(t)("ui.rq_title"),onRowClick:p[8]||(p[8]=({data:a})=>ce(a)),onKeydown:tt},{card:f(({data:a})=>[c(e(F),{class:re(["rq-pc",{unread:e(fe)(a)}]),variant:"text",severity:"secondary","aria-label":Re(a),onClick:ve=>ce(a)},{default:f(()=>[n("span",Qa,[n("b",Za,s(e(t)("ui.rq_number",{id:a.id})),1),n("span",en,s(e(_e)(a.dt)),1)]),n("span",tn,s(a.phone),1),a.city?(r(),y("span",an,s(a.city),1)):h("",!0),a.place?(r(),y("span",nn,s(a.place),1)):h("",!0),n("span",ln,[c(e(E),j({value:e(oe)(e(J)(a))},e(Pe)(e(J)(a))),null,16,["value"]),e(ie)(a)?(r(),q(e(E),{key:0,severity:"danger"},{default:f(()=>[c(Y,{name:"warn",size:"s14"}),N(s(e(t)("ui.rq_not_delivered")),1)]),_:1})):h("",!0),e(T)?(r(),q(e(E),{key:1,class:"lg",severity:"secondary"},{default:f(()=>[n("span",sn,s(e(he)(a.locale)),1),n("span",rn," ("+s(e(X)(a.locale))+")",1)]),_:2},1024)):h("",!0)])]),_:2},1032,["class","aria-label","onClick"])]),default:f(()=>[c(e(Z),{header:e(t)("ui.rq_col_number"),"body-class":"num"},{body:f(({data:a})=>[n("span",Fa,s(a.id),1)]),_:1},8,["header"]),c(e(Z),{header:e(t)("ui.rq_col_received"),"body-class":"nw num"},{body:f(({data:a})=>[N(s(e(_e)(a.dt)),1)]),_:1},8,["header"]),c(e(Z),{header:e(t)("ui.rq_phone"),"body-class":"nw"},{body:f(({data:a})=>[n("span",Ga,s(a.phone),1)]),_:1},8,["header"]),c(e(Z),{header:e(t)("ui.rd_city")},{body:f(({data:a})=>[N(s(a.city),1)]),_:1},8,["header"]),c(e(Z),{header:e(t)("ui.rq_form"),"header-class":"rq-form","body-class":"rq-form"},{body:f(({data:a})=>[N(s(a.place),1)]),_:1},8,["header"]),e(T)?(r(),q(e(Z),{key:0,header:e(t)("ui.language"),"body-class":"nw rq-lg"},{body:f(({data:a})=>[Te((r(),q(e(E),{class:"lg",severity:"secondary"},{default:f(()=>[n("span",Ja,s(e(he)(a.locale)),1),n("span",Xa," ("+s(e(X)(a.locale))+")",1)]),_:2},1024)),[[L,e($e)(e(X)(a.locale))]])]),_:1},8,["header"])):h("",!0),c(e(Z),{header:e(t)("ui.rq_status"),"body-class":"nw"},{body:f(({data:a})=>[n("span",Ya,[c(e(E),j({value:e(oe)(e(J)(a))},e(Pe)(e(J)(a))),null,16,["value"]),e(ie)(a)?(r(),q(e(E),{key:0,severity:"danger"},{default:f(()=>[c(Y,{name:"warn",size:"s14"}),N(s(e(t)("ui.rq_not_delivered")),1)]),_:1})):h("",!0)])]),_:1},8,["header"])]),_:1},8,["value","row-class","aria-label"])):!w.value&&ee.value?(r(),q(De,{key:5,icon:"search",title:e(t)("ui.rq_empty_filtered_title"),text:e(t)("ui.rq_empty_filtered_text")},{default:f(()=>[c(e(F),{label:e(t)("ui.rq_reset_filters"),onClick:Ve},null,8,["label"])]),_:1},8,["title","text"])):w.value?h("",!0):(r(),q(De,{key:6,icon:"inbox",title:e(t)("ui.rq_empty_title"),text:e(t)("ui.rq_empty_text")},null,8,["title","text"])),g.value?(r(),q(gt,{key:7,page:B.value,"per-page":z.value,sizes:[25,50,100],total:g.value,cursors:e(ne),busy:O.value&&$.value,"onUpdate:page":Q,"onUpdate:perPage":v},null,8,["page","per-page","total","cursors","busy"])):h("",!0)]),_:1},8,["aria-busy"]),c(Ca,{"request-id":ke.value,onClose:nt,onChanged:we},null,8,["request-id"])])}}},xn=Se(on,[["__scopeId","data-v-4decc463"]]);export{xn as default};
