// GrInnZoVe v25 - consulenza aziendale e doppia esportazione Excel

"use strict";

const STORAGE_KEY = "grinnzove_lca_webapp_v2";
const ACTIVE_KEY = "grinnzove_lca_active_company_v2";
const $ = (q, root=document) => root.querySelector(q);
const $$ = (q, root=document) => [...root.querySelectorAll(q)];
const main = $("#main");
let memory = {};
let persistent = true;
let state = {screen:"home", draft:null, stableDraft:null, boxDraft:null, rationDraft:null, cropsDraft:null, biogasDraft:null,
  completionDraft:null,pendingExport:false,requiredRation:false};

function uid(){ return globalThis.crypto?.randomUUID?.() || "id-"+Date.now()+"-"+Math.random().toString(16).slice(2); }
function today(){ return new Date().toISOString().slice(0,10); }
function esc(v){ return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m])); }

function sget(k){ try{return localStorage.getItem(k)}catch(e){persistent=false;return memory[k]??null} }
function sset(k,v){ try{localStorage.setItem(k,v);return true}catch(e){persistent=false;memory[k]=v;return false} }

function db(){
  try{
    const x=JSON.parse(sget(STORAGE_KEY)||'{"companies":[]}');
    if(!Array.isArray(x.companies)) x.companies=[];
    return x;
  }catch{return {companies:[]}}
}
function saveDB(x){
  const ok=sset(STORAGE_KEY,JSON.stringify(x));
  updateStorageChip();
  return ok;
}
function activeId(){ return sget(ACTIVE_KEY)||""; }
function setActiveId(id){ sset(ACTIVE_KEY,id||""); }
function companyById(id){ return db().companies.find(c=>c.id===id); }
function activeCompany(){ return companyById(activeId()); }

function deepGet(o,path){
  return path.split(".").reduce((a,k)=>a==null?undefined:a[k],o);
}
function deepSet(o,path,val){
  const p=path.split("."); let x=o;
  p.forEach((k,i)=>{ if(i===p.length-1){x[k]=val;return} if(!x[k]||typeof x[k]!=="object")x[k]={}; x=x[k]; });
}
function toast(msg){
  const el=$("#toast"); el.textContent=msg; el.classList.add("show");
  clearTimeout(toast.t); toast.t=setTimeout(()=>el.classList.remove("show"),2600);
}
function updateStorageChip(){
  const el=$("#storageChip"); if(!el)return;
  el.textContent=persistent?"Dati locali":"Memoria temporanea";
}
function ensureActive(){
  const d=db();
  if(!d.companies.length){ setActiveId(""); return null; }
  let c=d.companies.find(x=>x.id===activeId());
  if(!c){ c=d.companies[0]; setActiveId(c.id); }
  return c;
}
function upsertCompany(c){
  const d=db(); const i=d.companies.findIndex(x=>x.id===c.id);
  c.updatedAt=new Date().toISOString();
  if(i>=0)d.companies[i]=c;else d.companies.unshift(c);
  saveDB(d); setActiveId(c.id);
}
function updateCompany(id,fn){
  const d=db(); const i=d.companies.findIndex(x=>x.id===id); if(i<0)return;
  fn(d.companies[i]); d.companies[i].updatedAt=new Date().toISOString(); saveDB(d);
}
function defaultChecklistExtra(){
  return {
    ventilazioneNaturale:"",monitoraggioAutomaticoTU:"",raffrescamento:"",proceduraPuliziaDisinfezione:"",sistemaPuliziaBox:"",
    igieneMagazzino:"",registroPulizieMagazzino:"",somministrazioneRazione:"",controlloCarroMiscelatore:"",
    campioneUnifeed:"",campioneInsilato:"",campioneFieno:"",campionePastone:"",analisiQualitative:"",
    minimaLavorazione:"",coverCrops:"",ecoschema4:"",acaPsrAltri:"",precisionFarming40:"",stabilizzatoriAzoto:"",
    dietaInsilatiLe35:"",additiviEfficacia:"",additiviRiduzioneEmissioni:"",
    classyDDDA:"",classyBenessere:"",classyBiosicurezza:""
  };
}
function checklistExtra(c){ return {...defaultChecklistExtra(),...(c?.checklistExtra||{})}; }

function newCompanyDraft(){
  return {
    id:uid(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),
    general:{dataRilievo:today(),ragioneSociale:"",indirizzo:"",comune:"",provincia:"",cap:"",telefono:"",email:"",sito:"",cuaa:"",sauHa:"",satHa:"",consistenzaCapi:""},
    personale:{
      addettiFamiliari:"",ruoliFamiliari:"",istruzioneFamiliari:"",formazioneFamiliari:"",argomentiFamiliari:"",
      addettiSalariati:"",ruoliSalariati:"",istruzioneSalariati:"",formazioneSalariati:"",argomentiSalariati:"",
      veterinario:"",armadietto:"",alimentarista:""
    },
    strutture:{
      nStalle:"",stallaCondizionamento:"",concimaiaCoperta:"",vascaCoperta:"",materialeLettiera:"",qLettiera:"",
      conformitaElettrico:"",approvvigionamentoIdrico:"",analisiAcqua:"",note:""
    },
    management:{
      carroModelloMarca:"",carroSemoventeTrainato:"",carroVerticaleOrizzontale:"",controlloMoscheRoditori:"",
      freqAsportazioneDeiezioni:"",freqPuliziaMangiatoia:"",ispezioneGiornaliera:"",rimozioneRefluoVasca:"",
      trinciapaglia:"",biogas:"",produzioneBiogasKW:"",usoTuttoLetame:"",usoTuttoLiquame:"",
      fotovoltaico:"",produzioneFotovoltaicoKW:"",consumiElettricita:"",consumiGasolio:"",consumiAcquaStalle:"",note:""
    },
    stables:[], boxes:[], rations:[], crops:[], biogasRations:[],
    checklistExtra:defaultChecklistExtra()
  };
}
function newStableDraft(){
  return {id:uid(),companyId:activeId(),nome:"",ristallo:"",struttura:{},ambientali:{},condizioni:{},_groups:[],_boxDraft:null,_boxOpen:false};
}
function newBoxDraft(){
  return {id:uid(),companyId:activeId(),stableId:"",nome:"",caratteristiche:{},condizioni:{}};
}
function emptyRationRow(){ return {id:uid(),materiaPrima:"",kgCapoGiorno:"",autoprodotto:"",origine:""}; }
function newRationDraft(){
  return {id:uid(),companyId:activeId(),dataRilievo:today(),titolo:"",tipoGeneticoSesso:"",rows:Array.from({length:3},emptyRationRow),cartellinoMangime:"",cartellinoIntegratore:""};
}
function rationAutoprodotto(x){
  if(x.autoprodotto!==undefined)return x.autoprodotto;
  const v=String(x.approvvigionamento??"").trim(), k=v.toLowerCase();
  if(["sì","si","autoprodotto","autoprodotta","autoproduzione","aziendale","prodotto in azienda"].includes(k))return "Sì";
  if(["no","acquistato","acquistata","acquisto","comprato","comprata"].includes(k))return "No";
  return v?"Storico: "+v:"";
}
function rationProvenienza(x){
  if(rationAutoprodotto(x)==="Sì" || (x.autoprodotto!==undefined&&x.autoprodotto!=="No"))return "";
  const v=String(x.origine??"").trim();
  if(!v)return "";
  const k=v.toLowerCase();
  if(k==="italia")return "Italia";
  if(k==="ue")return "UE";
  if(["non-ue","non ue","extra ue","extra-ue"].includes(k))return "Non-UE";
  return "Storico: "+v;
}
function cropIrrigationMode(x){return x.irrigata==="Sì"?x.modalitaIrrigazione??"":"";}
function emptyCropRow(){ return {id:uid(),coltura:"",superficie:"",prodotto:"",note:"",resa:"",irrigata:"",modalitaIrrigazione:""}; }
function newCropsDraft(){ return {id:uid(),companyId:activeId(),anno:new Date().getFullYear(),rows:Array.from({length:3},emptyCropRow)}; }
function emptyBiogasRow(){ return {id:uid(),materiaPrima:"",kgGiorno:"",autoprodotto:"",origine:""}; }
function newBiogasDraft(){ return {id:uid(),companyId:activeId(),dataRilievo:today(),rows:Array.from({length:3},emptyBiogasRow),note:""}; }

const NAV=[
  ["home","","Home"],
  ["review","","Dati inseriti"],
  ["company","","Nuova azienda"],
  ["stable","","Nuova stalla"],
  ["ration","","Razione animali"],
  ["crops","","Piano colturale"],
  ["biogas","","Razione biogas"],
];
function renderNav(){
  $("#nav").innerHTML=`<div class="nav-group">${NAV.map(([s,i,l])=>`<button class="nav-btn ${state.screen===s?"active":""}" data-nav="${s}">${l}</button>`).join("")}</div>`;
}
function goto(screen){
  if(state.screen==="stableNext"&&!["stable","ration"].includes(screen)){toast("Scegli una nuova stalla oppure passa alle razioni animali.");return;}
  if(state.screen==="ration"&&state.requiredRation){if(screen!=="ration")toast("Salva almeno una razione animale prima di proseguire.");return;}
  if(state.screen==="stable"&&state.requiredRation){toast("Completa la stalla oppure torna alla scelta per passare alle razioni animali.");return;}
  if(state.screen==="completion"&&screen!=="completion"){state.pendingExport=false;state.completionDraft=null;}
  state.screen=screen;
  if(screen==="company"){state.draft=newCompanyDraft();}
  if(screen==="stable"){state.stableDraft=newStableDraft();}
  if(screen==="ration"){state.rationDraft=newRationDraft();}
  if(screen==="crops"){state.cropsDraft=newCropsDraft();}
  if(screen==="biogas"){state.biogasDraft=newBiogasDraft();}
  if(screen==="completion"){state.completionDraft=prepareChecklistCompletionDraft(activeCompany());}
  render();
  window.scrollTo({top:0,behavior:"smooth"});
}
function render(){ renderNav(); ({
  home:renderHome,review:renderReview,company:()=>renderCompany(1),companyManagement:()=>renderCompany(2),
  stable:renderStable,stableNext:renderStableNext,ration:renderRation,crops:renderCrops,biogas:renderBiogas,companyBiogas:renderBiogas,
  completion:renderChecklistCompletion
}[state.screen]||renderHome)(); }

function activeSelect(cls=""){
  const d=db(), a=activeId();
  return `<select id="activeCompanySelect" class="${cls}">
    <option value="">Seleziona azienda…</option>
    ${d.companies.map(c=>`<option value="${c.id}" ${c.id===a?"selected":""}>${esc(c.general.ragioneSociale||"Azienda senza nome")}</option>`).join("")}
  </select>`;
}

function requirementNote(){
  return ``;
}
function renderHome(){
  const c=ensureActive(), d=db();
  main.innerHTML=`
    <section class="hero">
      <div>
        <span class="eyebrow">Raccolta dati aziendali</span>
        <h2>Consulenza Sostenibilità ambientale GRINNZOVE</h2>
        
        <div class="hero-actions">
          <button class="btn btn-primary" data-action="new-company">＋ Nuova azienda</button>
          <button class="btn btn-secondary" data-nav="review" ${c?"":"disabled"}>Dati inseriti</button>
          <button class="btn btn-secondary btn-download-data" data-action="export-all-xlsx" ${c?"":"disabled"}><span>Scarica dati raccolti</span><small>Excel azienda + Excel checklist</small></button>
          <button class="btn btn-secondary" data-action="export-json">Scarica Backup</button>
          <button class="btn btn-secondary" data-action="import-json">Importa backup</button>
        </div>
      </div>
      <img src="cow.jpg" class="hero-cow" alt="">
    </section>

    ${requirementNote()}

    <div class="context-bar">
      <div class="context-copy"><strong>Azienda attiva</strong><span>Usata per tutti i moduli di raccolta dati</span></div>
      ${activeSelect()}
      ${c?`<span class="badge">ID: ${esc(companyExcelId(c))}</span><span class="badge">${esc(c.general.comune||"Comune non indicato")}${c.general.provincia?` · ${esc(c.general.provincia)}`:""}</span>`:""}
    </div>

    ${c?`<div class="mini-stats">
      <div class="mini-stat"><span>Stalle</span><strong>${c.stables?.length||0}</strong></div>
      <div class="mini-stat"><span>Gruppi box</span><strong>${c.boxes?.length||0}</strong></div>
      <div class="mini-stat"><span>Razioni</span><strong>${c.rations?.length||0}</strong></div>
      <div class="mini-stat"><span>Piani colturali</span><strong>${c.crops?.length||0}</strong></div>
    </div>`:""}

    <div class="card-grid">
      ${actionCard("＋","Inserisci nuova azienda","Anagrafica, personale, strutture generali e management.","company","Sempre disponibile")}
      ${actionCard("▤","Inserisci nuova stalla","Caratteristiche strutturali, impianti, condizioni e gruppi di box.","stable",c?"Azienda attiva selezionata":"Serve prima un’azienda",!c)}
      ${actionCard("◫","Inserisci razione","Materia prima, kg/capo/giorno, autoproduzione e provenienza degli acquisti.","ration","Dati alimentari",!c)}
            ${actionCard("⌁","Inserisci piano colturale","Superficie, prodotto ottenuto, resa e informazioni di base.","crops","Dati colturali",!c)}
      ${actionCard("♻","Inserisci razione biogas","Materie prime, quantità giornaliera e origine.","biogas","Dati impianto",!c)}
    </div>`;
}
function actionCard(icon,title,copy,screen,badge,disabled=false){
  return `<article class="action-card">
    <h3>${title}</h3><p>${copy}</p>
    <div><span class="badge">${badge}</span></div>
    <button class="btn ${disabled?"btn-secondary":"btn-primary"}" style="margin-top:12px" data-nav="${screen}" ${disabled?"disabled":""}>Apri modulo</button>
  </article>`;
}

function input(label,path,value="",type="text",cls="field",hint=""){
  return `<div class="${cls}"><label class="label">${esc(label)}</label><input data-bind="${path}" type="${type}" ${type==="number"?'step="any"':""} value="${esc(value)}">${hint?`<div class="hint">${esc(hint)}</div>`:""}</div>`;
}
function textarea(label,path,value="",cls="field full"){
  return `<div class="${cls}"><label class="label">${esc(label)}</label><textarea data-bind="${path}">${esc(value)}</textarea></div>`;
}
function select(label,path,value,opts,cls="field",placeholder="Seleziona…"){
  const os=opts.map(x=>typeof x==="string"?{v:x,l:x}:x);
  return `<div class="${cls}"><label class="label">${esc(label)}</label><select data-bind="${path}"><option value="">${placeholder}</option>${os.map(o=>`<option value="${esc(o.v)}" ${String(o.v)===String(value)?"selected":""}>${esc(o.l)}</option>`).join("")}</select></div>`;
}
function yesno(label,path,value,cls="field"){
  return `<div class="${cls}"><label class="label">${esc(label)}</label><div class="segment">
    ${["Sì","No"].map(v=>`<label><input type="radio" name="${path}" data-bind="${path}" value="${v}" ${value===v?"checked":""}><span>${v}</span></label>`).join("")}
  </div></div>`;
}
function card(title,subtitle,body){
  return `<section class="form-card"><div class="form-card-head"><div><h3>${title}</h3>${subtitle?`<p>${subtitle}</p>`:""}</div></div><div class="form-card-body">${body}</div></section>`;
}
function header(title,subtitle,badge=""){
  return `<div class="section-title"><div><span class="eyebrow">Consulenza aziendale</span><h2>${title}</h2><p>${subtitle}</p></div>${badge?`<span class="badge">${badge}</span>`:""}</div>`;
}
function companyProgress(step){
  return `<div class="progress">
    <div class="progress-step ${step>=1?"done":""} ${step===1?"current":""}"><span class="dot">1</span><span>Azienda</span></div>
    <span class="progress-line"></span>
    <div class="progress-step ${step>=2?"done":""} ${step===2?"current":""}"><span class="dot">2</span><span>Management</span></div>
    <span class="progress-line"></span>
    <div class="progress-step"><span class="dot">3</span><span>Stalla</span></div>
  </div>`;
}
const EDUCATION_LEVELS=["Diploma scuole medie","Diploma scuole superiori","Laurea","Laurea inerente al settore agricolo/allevamento","Titolo di studio post laurea"];
const TRAINING_OPTIONS=["Sì","No"];
const WATER_OPTIONS=["Pozzo","Acquedotto","Entrambi"];
// Conserva eventuali valori liberi provenienti da backup precedenti.
function optionsWithLegacy(options,value){return value&&!options.includes(value)?[...options,value]:options;}

function renderCompany(step){
  if(!state.draft)state.draft=newCompanyDraft();
  const c=state.draft;
  if(step===1){
    main.innerHTML=header("Nuova azienda","Prima parte del flusso guidato originale","Passaggio 1 di 2")+companyProgress(1)+
      card("Anagrafica","Dati generali del rilievo",`<div class="fields">
        ${input("Data rilievo","general.dataRilievo",c.general.dataRilievo,"date","field third")}
        ${input("Ragione sociale","general.ragioneSociale",c.general.ragioneSociale,"text","field")}
        ${input("Indirizzo","general.indirizzo",c.general.indirizzo,"text","field full")}
        ${input("Comune","general.comune",c.general.comune,"text","field")}
        ${input("Provincia","general.provincia",c.general.provincia,"text","field")}
      </div>`)+
      card("Personale","Addetti familiari e salariati",`<div class="fields">
        ${input("Addetti familiari (numero)","personale.addettiFamiliari",c.personale.addettiFamiliari,"number","field third")}
        ${input("Ruolo/i svolto/i in azienda","personale.ruoliFamiliari",c.personale.ruoliFamiliari,"text","field third")}
        ${select("Livello di istruzione","personale.istruzioneFamiliari",c.personale.istruzioneFamiliari,optionsWithLegacy(EDUCATION_LEVELS,c.personale.istruzioneFamiliari),"field third")}
        ${select("Frequenza corsi di formazione","personale.formazioneFamiliari",c.personale.formazioneFamiliari,optionsWithLegacy(TRAINING_OPTIONS,c.personale.formazioneFamiliari))}
        ${textarea("Argomenti formazione","personale.argomentiFamiliari",c.personale.argomentiFamiliari,"field")}
        ${input("Addetti salariati (numero)","personale.addettiSalariati",c.personale.addettiSalariati,"number","field third")}
        ${input("Ruolo/i svolto/i in azienda (salariati)","personale.ruoliSalariati",c.personale.ruoliSalariati,"text","field third")}
        ${select("Livello di istruzione (salariati)","personale.istruzioneSalariati",c.personale.istruzioneSalariati,optionsWithLegacy(EDUCATION_LEVELS,c.personale.istruzioneSalariati),"field third")}
        ${select("Frequenza corsi di formazione (salariati)","personale.formazioneSalariati",c.personale.formazioneSalariati,optionsWithLegacy(TRAINING_OPTIONS,c.personale.formazioneSalariati))}
        ${textarea("Argomenti formazione (salariati)","personale.argomentiSalariati",c.personale.argomentiSalariati,"field")}
        ${input("Veterinario (nome e cognome)","personale.veterinario",c.personale.veterinario)}
        ${yesno("Presenza armadietto medicinali","personale.armadietto",c.personale.armadietto)}
        ${input("Alimentarista (nome e cognome)","personale.alimentarista",c.personale.alimentarista)}
      </div>`)+
      card("Strutture aziendali","Informazioni generali dell’azienda",`<div class="fields">
        ${input("Numero stalle","strutture.nStalle",c.strutture.nStalle,"number","field third")}
        ${yesno("Stalla di condizionamento","strutture.stallaCondizionamento",c.strutture.stallaCondizionamento,"field third")}
        ${select("Concimaia coperta","strutture.concimaiaCoperta",c.strutture.concimaiaCoperta,["Sì","No","Non presente"],"field third")}
        ${select("Vasca coperta","strutture.vascaCoperta",c.strutture.vascaCoperta,["Sì","No","Non presente"],"field third")}
        ${input("Materiale lettiera","strutture.materialeLettiera",c.strutture.materialeLettiera,"text","field third","Se usata in azienda indicare il materiale utilizzato")}
        ${input("Quantità materiale lettiera (q/anno)","strutture.qLettiera",c.strutture.qLettiera,"number","field third")}
        ${yesno("Conformità impianto elettrico","strutture.conformitaElettrico",c.strutture.conformitaElettrico)}
        ${select("Approvvigionamento idrico","strutture.approvvigionamentoIdrico",c.strutture.approvvigionamentoIdrico,optionsWithLegacy(WATER_OPTIONS,c.strutture.approvvigionamentoIdrico))}
        ${yesno("Analisi acqua","strutture.analisiAcqua",c.strutture.analisiAcqua)}
        ${textarea("Note","strutture.note",c.strutture.note||"")}
      </div>`)+
      `<div class="form-actions"><button class="btn btn-secondary" data-nav="home">Annulla</button><button class="btn btn-primary" data-action="company-next">Avanti → Management</button></div>`;
  }else{
    const m=c.management;
    main.innerHTML=header("Management","Seconda parte dei dati aziendali","Passaggio 2 di 2")+companyProgress(2)+
      card("Gestione e alimentazione","Carro miscelatore, pulizie e controlli",`<div class="fields">
        ${input("Carro miscelatore: modello e marca","management.carroModelloMarca",m.carroModelloMarca)}
        ${select("Carro miscelatore","management.carroSemoventeTrainato",m.carroSemoventeTrainato,["Semovente","Trainato"])}
        ${select("Orientamento carro","management.carroVerticaleOrizzontale",m.carroVerticaleOrizzontale,["Verticale","Orizzontale"])}
        ${select("Controllo mosche e roditori","management.controlloMoscheRoditori",m.controlloMoscheRoditori,["Sì","No"])}
        ${input("Frequenza asportazione completa lettiera (indicare ogni quante settimane)","management.freqAsportazioneDeiezioni",m.freqAsportazioneDeiezioni)}
        ${input("Rimozione refluo vasche sottostanti stalla in grigliato (indicare ogni quante settimane)","management.rimozioneRefluoVasca",m.rimozioneRefluoVasca)}
        ${input("Frequenza pulizia mangiatoie (n/giorno)","management.freqPuliziaMangiatoia",m.freqPuliziaMangiatoia,"number")}
        ${yesno("Ispezione giornaliera animali","management.ispezioneGiornaliera",m.ispezioneGiornaliera)}
        ${yesno("Trinciapaglia","management.trinciapaglia",m.trinciapaglia)}
      </div>`)+
      card("Biogas","Dati energetici presenti nel modulo Management",`<div class="fields">
        ${yesno("Impianto biogas","management.biogas",m.biogas,"field full")}
        ${input("Produzione (kW)","management.produzioneBiogasKW",m.produzioneBiogasKW,"number","field full")}
        ${yesno("Uso di tutto il letame nel biogas","management.usoTuttoLetame",m.usoTuttoLetame)}
        ${yesno("Uso di tutto il liquame nel biogas","management.usoTuttoLiquame",m.usoTuttoLiquame)}
        ${m.biogas==="Sì"?`<div class="field full"><button class="btn btn-primary" data-action="company-biogas">${c.biogasRations?.length?"Modifica razione biogas":"Compila razione biogas →"}</button><div class="hint">${c.biogasRations?.length?"Razione compilata. Puoi salvare l’azienda.":"Compila e salva la razione biogas prima di salvare l’azienda."}</div></div>`:""}
      </div>`)+
      card("Produzione energetica e consumi aziendali","Fotovoltaico, elettricità, gasolio e acqua",`<div class="fields">
        ${yesno("Fotovoltaico","management.fotovoltaico",m.fotovoltaico,"field full")}
        ${input("Produzione (kW)","management.produzioneFotovoltaicoKW",m.produzioneFotovoltaicoKW,"number","field full")}
        ${input("Consumi elettricità (kW/anno)","management.consumiElettricita",m.consumiElettricita,"number")}
        ${input("Consumi gasolio (L/anno)","management.consumiGasolio",m.consumiGasolio,"number")}
        ${input("Consumi acqua per stalle (m³/anno)","management.consumiAcquaStalle",m.consumiAcquaStalle??"","number")}
      </div>`)+
      card("Note","",`<div class="fields">${textarea("Note","management.note",m.note||"")}</div>`)+
      `<div class="form-actions"><button class="btn btn-secondary" data-action="company-back">← Indietro</button><div class="actions-right"><button class="btn btn-primary" data-action="save-company" ${m.biogas==="Sì"&&!c.biogasRations?.length?"disabled":""}>Salva azienda e continua →</button></div></div>`;
  }
}

function renderStable(){
  if(!activeCompany()){main.innerHTML=header("Nuova stalla","Seleziona o crea prima un’azienda")+`<div class="empty-state">Nessuna azienda disponibile.<br><br><button class="btn btn-primary" data-nav="company">Crea azienda</button></div>`;return}
  if(!state.stableDraft)state.stableDraft=newStableDraft();
  const s=state.stableDraft, a=activeCompany();
  s.struttura ||= {}; s.ambientali ||= {};
  main.innerHTML=header((a.stables||[]).some(x=>x.id===s.id)?"Modifica stalla":"Nuova stalla",`Azienda: ${esc(a.general.ragioneSociale)}`,"Modulo Stalle")+
    `<div class="context-bar"><div class="context-copy"><strong>Azienda</strong><span>Collegamento della stalla</span></div>${state.requiredRation?`<strong>${esc(a.general.ragioneSociale)}</strong>`:activeSelect()}</div>`+
    card("Identificazione stalla","Campi iniziali del record Stalle",`<div class="fields">
      ${input("Nome stalla","nome",s.nome,"text","field")}
      ${yesno("È una stalla indipendente usata unicamente di ristallo/quarantena?","ristallo",s.ristallo,"field")}
    </div>`)+
    card("Struttura","Geometria, tetto, acqua, ventilazione, illuminazione, infermeria e paddock",`<div class="fields">
      ${select("Stalla aperta / chiusa","struttura.apertaChiusa",s.struttura.apertaChiusa??"",["Aperta", "Chiusa"],"field")}
      ${input("Lunghezza stalla (m)","struttura.lunghezza",s.struttura.lunghezza??"","number","field","")}
      ${input("Larghezza stalla (m)","struttura.larghezza",s.struttura.larghezza??"","number","field","")}
      ${input("Altezza stalla (m)","struttura.altezza",s.struttura.altezza??"","number","field","")}
      ${input("Orientamento stalla","struttura.orientamento",s.struttura.orientamento??"","text","field","Indicare la direzione dell’asse longitudinale della stalla (es. Nord–Sud, Est–Ovest).")}
      ${input("Larghezza corsia centrale (m) se presente","struttura.corsia",s.struttura.corsia??"","number","field","")}
      ${input("Falde tetto (n.)","struttura.faldeTetto",s.struttura.faldeTetto??"","number","field","")}
      ${input("Tipo di copertura","struttura.tipoCopertura",s.struttura.tipoCopertura??"","text","field","")}
      ${yesno("Copertura con isolamento termico","struttura.isolamentoTermico",s.struttura.isolamentoTermico??"","field")}
      ${s.struttura.isolamentoTermico==="Sì"?`${input("Spessore isolamento (cm)","struttura.spessoreIsolante",s.struttura.spessoreIsolante??"","number","field","")}`:""}
      ${yesno("Presenza cupolino per ricircolo aria sul tetto","struttura.cupolino",s.struttura.cupolino??"","field")}
      ${yesno("Ombreggiamento","struttura.ombreggiamento",s.struttura.ombreggiamento??"","field")}
      ${select("Fonte idrica","struttura.fonteIdrica",s.struttura.fonteIdrica??"",["Acquedotto", "Pozzo", "Entrambi"],"field")}
      ${yesno("Presenza impianto ricircolo e riscaldamento acqua","struttura.riscaldamentoAcqua",s.struttura.riscaldamentoAcqua??"","field")}
      ${input("Trattamenti acqua","struttura.trattamentiAcqua",s.struttura.trattamentiAcqua??"","text","field","")}
      ${yesno("Presenza correnti d’aria fredda sugli animali","struttura.correnteAriaFredda",s.struttura.correnteAriaFredda??"","field")}
      ${yesno("Ventilazione forzata","struttura.ventilazioneForzata",s.struttura.ventilazioneForzata??"","field")}
      ${select("Modalità controllo ventilazione","struttura.modalitaControllo",s.struttura.modalitaControllo??"",["Manuale in base a temperatura rilevata", "Manuale in base a THI rilevato", "Tramite centralina in base a T rilevata", "Tramite centralina in base a THI rilevato"],"field full")}
      ${input("Numero ventilatori","struttura.nVentilatori",s.struttura.nVentilatori??"","number","field","")}
      ${select("Tipo ventilatori","struttura.tipoVentilatori",s.struttura.tipoVentilatori??"",[{"v": "O", "l": "Orizzontali (O)"}, {"v": "D", "l": "Destratificatori (D)"}],"field")}
      ${yesno("Presenza illuminazione artificiale","struttura.illuminazioneArtificiale",s.struttura.illuminazioneArtificiale??"","field")}
      ${s.struttura.illuminazioneArtificiale==="Sì"?`${input("Tipo di illuminazione","struttura.tipoLuci",s.struttura.tipoLuci??"","text","field","")}
        ${input("Numero di lampade","struttura.nLuci",s.struttura.nLuci??"","number","field","")}
        ${yesno("Illuminazione continua durante le ore notturne","struttura.illuminazioneNotturna",s.struttura.illuminazioneNotturna??"","field")}`:""}
      ${yesno("Presenza box infermeria","struttura.infermeria",s.struttura.infermeria??"","field")}
      ${s.struttura.infermeria==="Sì"?`<div class="field full hint">* Campi obbligatori</div>
        ${markRequired(input("Numero box infermeria *","struttura.nBoxInfermeria",s.struttura.nBoxInfermeria??"","number","field",""))}
        ${markRequired(input("Larghezza box infermeria (m) *","struttura.larghezzaBoxInfermeria",s.struttura.larghezzaBoxInfermeria??"","number","field",""))}
        ${markRequired(input("Lunghezza box infermeria (m) *","struttura.lunghezzaBoxInfermeria",s.struttura.lunghezzaBoxInfermeria??"","number","field",""))}
        ${markRequired(input("Tipo stabulazione infermeria *","struttura.tipoStabulazioneInfermeria",s.struttura.tipoStabulazioneInfermeria??"","text","field",""))}`:""}
      ${yesno("Presenza paddock","struttura.paddock",s.struttura.paddock??"","field")}
      ${s.struttura.paddock==="Sì"?`<div class="field full hint">* Campi obbligatori</div>
        ${markRequired(input("Lunghezza paddock (m) *","struttura.lunghezzaPaddock",s.struttura.lunghezzaPaddock??"","number","field",""))}
        ${markRequired(input("Larghezza paddock (m) *","struttura.larghezzaPaddock",s.struttura.larghezzaPaddock??"","number","field",""))}
        ${markRequired(input("% copertura paddock *","struttura.coperturaPaddock",s.struttura.coperturaPaddock??"","number","field",""))}
        ${markRequired(yesno("Presenza abbeveratoi nel paddock *","struttura.abbeveratoiPaddock",s.struttura.abbeveratoiPaddock??"","field"))}
        ${markRequired(input("Box con accesso al paddock (n.) *","struttura.boxAccessoPaddock",s.struttura.boxAccessoPaddock??"","number","field",""))}`:""}
      ${textarea("Note struttura","struttura.note",s.struttura.note??"","field full")}
    </div>`)+
    card("Parametri ambientali stalla","Misure rilevate durante il sopralluogo",`<div class="fields">
      ${input("Temperatura rilevata internamente alla stalla (°C)","ambientali.temperaturaInterna",s.ambientali.temperaturaInterna??"","number","field","")}
      ${input("Temperatura rilevata esternamente alla stalla (°C)","ambientali.temperaturaEsterna",s.ambientali.temperaturaEsterna??"","number","field","")}
      ${input("NH₃ misurata (ppm) internamente alla stalla","ambientali.nh3Interna",s.ambientali.nh3Interna??"","number","field","")}
      ${input("NH₃ misurata (ppm) esternamente alla stalla","ambientali.nh3Esterna",s.ambientali.nh3Esterna??"","number","field","Entro 20/100 m dalla stalla.")}
      ${input("CO₂ rilevata in stalla (ppm)","ambientali.co2Interna",s.ambientali.co2Interna??"","number","field","")}
      ${textarea("Note parametri ambientali","ambientali.note",s.ambientali.note??"","field full")}
    </div>`)+
    card("Condizioni stalla","Valutazioni qualitative del sopralluogo",`<div class="fields">
      ${select("Livello pulizia stalla","condizioni.pulizia",s.condizioni.pulizia||"",["Buono","Intermedio","Scarso"])}
      ${select("Livello deterioramento stalla","condizioni.deterioramento",s.condizioni.deterioramento||"",["Buono","Intermedio","Scarso"])}
      ${select("Condizione generale attrezzature","condizioni.attrezzature",s.condizioni.attrezzature||"",["Buona","Intermedia","Scarsa"])}
      ${yesno("Ambiente polveroso","condizioni.polveroso",s.condizioni.polveroso||"")}
      ${yesno("Cattivi odori","condizioni.odori",s.condizioni.odori||"")}
    </div>`)+
    renderStableGroups(s,a)+
    `<div class="form-actions"><button class="btn btn-secondary" ${state.requiredRation?'data-action="stable-back-to-choice"':'data-nav="home"'}>${state.requiredRation?"← Annulla nuova stalla e torna alla scelta":"Annulla"}</button><div class="actions-right"><button class="btn btn-primary" data-action="save-stable">Salva stalla e gruppi di box</button></div></div>`;
}
function stableGroupLabel(name){const n=String(name||"").trim();return !n?"Stalla (nome da inserire)":/^stalla(?:\s|$)/i.test(n)?n:"Stalla "+n;}
function stableGroupCount(s,c){return new Set([...(c.boxes||[]).filter(b=>b.stableId===s.id),...(s._groups||[])].map(b=>b.id)).size;}
function renderStableGroups(s,c){
  const groups=s._groups||[], existing=(c.boxes||[]).filter(b=>b.stableId===s.id);
  return `<section class="form-card stable-groups"><div class="form-card-body" style="padding:20px; border:2px solid var(--green-600); border-radius:14px; background:var(--green-100)">
    <button class="btn btn-primary" data-action="toggle-stable-group" aria-expanded="${!!s._boxOpen}" style="white-space:normal;text-align:left;font-size:clamp(18px,2.4vw,23px);font-weight:750;line-height:1.35;padding:15px 20px;width:100%;display:block"><span>${s._boxOpen?"−":"＋"}</span> Inserisci gruppo di box per <span id="groupStableName">${esc(stableGroupLabel(s.nome))}</span></button>
    <div class="hint" style="margin-top:5px">Per box con caratteristiche uniformi all’interno della stessa stalla. È obbligatorio inserire almeno un gruppo di box.</div>
    ${existing.length?`<div class="hint">${existing.length} gruppi già salvati per questa stalla.</div>`:""}
    ${groups.map((b,i)=>`<div class="context-bar" style="margin-top:8px;margin-bottom:0"><strong>${esc(b.nome)}</strong><span class="hint">${esc(b.caratteristiche.nBox||"—")} box · ${esc(b.caratteristiche.pavimento||"—")}</span><button class="btn btn-secondary" data-action="edit-staged-group" data-index="${i}">Modifica</button><button class="btn btn-secondary" data-action="remove-staged-group" data-index="${i}">Rimuovi</button></div>`).join("")}
    ${s._boxDraft&&!s._boxOpen?`<div class="hint">Gruppo in compilazione: riapri per modificarlo.</div>`:""}
    ${s._boxOpen&&s._boxDraft?`<div style="margin-top:14px">${renderBoxFields(s._boxDraft)}<div class="form-actions"><button class="btn btn-secondary" data-action="cancel-stable-group">Annulla gruppo</button><button class="btn btn-primary" data-action="stage-stable-group">Conferma gruppo di box</button></div><div class="hint">Il gruppo verrà salvato insieme alla stalla. Puoi aggiungere altri gruppi.</div></div>`:""}
  </div></section>`;
}
function renderBoxFields(b){
  return     card("Identificazione","Riferimenti del gruppo di box",`<div class="fields">${input("ID / nome gruppo box","box.nome",b.nome,"text","field full")}</div>`)+
    card("Caratteristiche box","Dati dimensionali, animali e dotazioni",`<div class="fields">
      ${input("Box (n.)","box.caratteristiche.nBox",b.caratteristiche.nBox||"","number","field third")}
      ${input("Lunghezza box (m)","box.caratteristiche.lunghezza",b.caratteristiche.lunghezza??"","number","field third")}
      ${input("Larghezza box (m)","box.caratteristiche.larghezza",b.caratteristiche.larghezza??"","number","field third")}
      ${input("Capi per box (n.)","box.caratteristiche.capiPerBox",b.caratteristiche.capiPerBox||"","number","field third")}
      ${input("Tipo genetico","box.caratteristiche.tipoGenetico",b.caratteristiche.tipoGenetico||"")}
      ${select("Sesso animali","box.caratteristiche.sesso",({Maschi:"Maschio",Femmine:"Femmina"}[b.caratteristiche.sesso]||b.caratteristiche.sesso||""),["Maschio","Femmina"])}
      ${yesno("Corridoio movimentazione","box.caratteristiche.corridoio",b.caratteristiche.corridoio||"")}
      ${select("Pavimentazione","box.caratteristiche.pavimento",b.caratteristiche.pavimento||"",["Grigliato","Grigliato con tappetino","Lettiera"])}
      ${b.caratteristiche.pavimento==="Lettiera"?input("Materiale lettiera","box.caratteristiche.lettiera",b.caratteristiche.lettiera||""):""}
      <div class="field full" style="padding:0"><div class="fields">${select("Mangiatoia","box.caratteristiche.mangiatoia",b.caratteristiche.mangiatoia||"",["Piana","Concava"])}
      ${input("Lunghezza mangiatoia (m)","box.caratteristiche.lunghezzaMangiatoia",b.caratteristiche.lunghezzaMangiatoia??"","number")}</div></div>
      ${yesno("Irraggiamento diretto animali","box.caratteristiche.irraggiamento",b.caratteristiche.irraggiamento||"")}
      ${yesno("Vie di fuga","box.caratteristiche.vieFuga",b.caratteristiche.vieFuga||"")}
      ${yesno("Autocatture","box.caratteristiche.autocatture",b.caratteristiche.autocatture||"")}
      ${select("Abbeveratoi per box","box.caratteristiche.nAbbeveratoi",b.caratteristiche.nAbbeveratoi||"",["1","2","3","4","2 condivisi"])}
      ${input("Tipo di abbeveratoi","box.caratteristiche.tipoAbbeveratoi",b.caratteristiche.tipoAbbeveratoi||"")}
    </div>`)+
    card("Condizioni box","Valutazione dello stato al momento del rilievo",`<div class="fields">
      ${select("Livello pulizia box","box.condizioni.puliziaBox",b.condizioni.puliziaBox||"",["Buono","Intermedio","Scarso"])}
      ${select("Livello scivolosità pavimento","box.condizioni.scivolosita",b.condizioni.scivolosita||"",["Basso","Intermedio","Elevato"])}
      ${select("Livello pulizia mangiatoia","box.condizioni.puliziaMangiatoia",b.condizioni.puliziaMangiatoia||"",["Buono","Intermedio","Scarso"])}
      ${select("Livello pulizia abbeveratoio","box.condizioni.puliziaAbbeveratoio",b.condizioni.puliziaAbbeveratoio||"",["Buono","Intermedio","Scarso"])}
      ${select("Livello pulizia animali","box.condizioni.puliziaAnimali",b.condizioni.puliziaAnimali||"",["Buono","Intermedio","Scarso"])}
      ${select("Stato deterioramento cancellate","box.condizioni.cancellate",b.condizioni.cancellate||"",["Buono","Intermedio","Scarso"])}
    </div>`)+
    card("Note gruppo di box","",`<div class="fields">${textarea("Note","box.note",b.note||"")}</div>`);
}
function stableSelect(c,val){
  return `<select id="stableSelect"><option value="">Seleziona stalla…</option>${(c.stables||[]).map(s=>`<option value="${s.id}" ${s.id===val?"selected":""}>${esc(s.nome||"Stalla senza nome")}</option>`).join("")}</select>`;
}

function renderRation(){
  const c=activeCompany();
  if(!c){main.innerHTML=header("Razione animali","Seleziona o crea prima un’azienda")+`<div class="empty-state">Nessuna azienda disponibile.</div>`;return}
  if(!state.rationDraft)state.rationDraft=newRationDraft();
  const r=state.rationDraft;
  main.innerHTML=header("Razione animali",`Azienda: ${esc(c.general.ragioneSociale)}`,"Modulo Razioni animali")+
    `<div class="context-bar"><div class="context-copy"><strong>Azienda</strong><span>Intestazione della razione</span></div>${state.requiredRation?`<strong>${esc(c.general.ragioneSociale)}</strong>`:activeSelect()}</div>`+
    (state.requiredRation?`<div class="notice"><strong>Compilazione obbligatoria:</strong> salva almeno una razione animale prima di proseguire.</div>`:"")+
    card("Intestazione razione","Dati identificativi della razione",`<div class="fields">
      ${input("Data rilievo","dataRilievo",r.dataRilievo,"date","field quarter")}
      ${input("Nome / tipo razione","titolo",r.titolo,"text","field quarter")}
      ${input("Tipo genetico e sesso","tipoGeneticoSesso",r.tipoGeneticoSesso,"text","field")}
    </div>`)+
    card("Materie prime","Sono disponibili 3 materie prime iniziali; puoi aggiungerne altre.",`<div class="rows" id="rationRows">${r.rows.map((x,i)=>rationRow(x,i)).join("")}</div><button class="btn btn-soft" data-action="add-ration-row" style="margin-top:11px">＋ Aggiungi materia prima</button>`)+
    card("Cartellini","Foto dei cartellini di mangimi e integratori",`<div class="photo-grid">
      ${photoBox("Cartellino mangime","cartellinoMangime",r.cartellinoMangime)}
      ${photoBox("Cartellino integratore","cartellinoIntegratore",r.cartellinoIntegratore)}
    </div>`)+
    `<div class="form-actions"><button class="btn btn-secondary" ${state.requiredRation?'data-action="ration-back-to-stables"':'data-nav="home"'}>${state.requiredRation?"← Torna alla scelta stalle":"Annulla"}</button><button class="btn btn-primary" data-action="save-ration">Salva razione</button></div>`;
}
function rationRow(x,i){
  return `<div class="data-row"><div class="data-row-head"><strong>Materia prima ${i+1}</strong>${i>=1?`<button class="remove-row" data-action="remove-ration-row" data-index="${i}">Rimuovi</button>`:""}</div><div class="fields">
    ${input("Materia prima",`rows.${i}.materiaPrima`,x.materiaPrima,"text","field third")}
    ${input("kg / capo / giorno",`rows.${i}.kgCapoGiorno`,x.kgCapoGiorno,"number","field third")}
    ${select("Autoprodotto",`rows.${i}.autoprodotto`,x.autoprodotto,["Sì","No"],"field third")}
    ${x.autoprodotto==="No"?select("Provenienza se prodotto acquistato",`rows.${i}.origine`,x.origine,["Italia","UE","Non-UE"],"field full"):""}
  </div></div>`;
}
function photoBox(title,key,value){
  return `<div class="photo-box"><strong>${title}</strong><input type="file" accept="image/*" capture="environment" data-photo="${key}">
    <div class="hint">Le immagini vengono ridimensionate prima del salvataggio locale.</div>
    <div class="photo-preview">${value?`<img src="${value}" alt="${title}">`:"Nessuna immagine acquisita"}</div>
    ${value?`<button class="btn btn-secondary" data-action="remove-photo" data-key="${key}" style="margin-top:9px">Rimuovi immagine</button>`:""}
  </div>`;
}

function renderCrops(){
  const c=activeCompany();
  if(!c){main.innerHTML=header("Piano colturale","Seleziona o crea prima un’azienda")+`<div class="empty-state">Nessuna azienda disponibile.</div>`;return}
  if(!state.cropsDraft)state.cropsDraft=newCropsDraft();
  const x=state.cropsDraft;
  main.innerHTML=header("Piano colturale",`Azienda: ${esc(c.general.ragioneSociale)}`,"Modulo Colture aziendali")+
    `<div class="context-bar"><div class="context-copy"><strong>Azienda</strong><span>Intestazione del piano colturale</span></div>${activeSelect()}</div>`+
    card("Anno campagna","Dato comune alle colture inserite",`<div class="fields">${input("Anno campagna","anno",x.anno,"number","field third")}</div>`)+
    card("Colture","Sono disponibili 3 colture iniziali; puoi aggiungerne altre.",`<div class="rows">${x.rows.map((r,i)=>cropRow(r,i)).join("")}</div><button class="btn btn-soft" data-action="add-crop-row" style="margin-top:11px">＋ Aggiungi coltura</button>`)+
    `<div class="form-actions"><button class="btn btn-secondary" data-nav="home">Annulla</button><button class="btn btn-primary" data-action="save-crops">Salva colture</button></div>`;
}
function cropRow(r,i){
  return `<div class="data-row"><div class="data-row-head"><strong>Coltura ${i+1}</strong>${i>=1?`<button class="remove-row" data-action="remove-crop-row" data-index="${i}">Rimuovi</button>`:""}</div><div class="fields">
    ${input("Coltura",`rows.${i}.coltura`,r.coltura,"text","field third")}
    ${input("Superficie (ha)",`rows.${i}.superficie`,r.superficie,"number","field third")}
    ${input("Prodotto ottenuto",`rows.${i}.prodotto`,r.prodotto,"text","field third")}
    ${input("Resa",`rows.${i}.resa`,r.resa,"text","field third")}
    ${select("Irrigata",`rows.${i}.irrigata`,r.irrigata,["Sì","No"],"field third")}
    ${r.irrigata==="Sì"?input("Modalità di irrigazione",`rows.${i}.modalitaIrrigazione`,r.modalitaIrrigazione,"text","field third"):""}
    ${textarea("Note",`rows.${i}.note`,r.note,"field full")}
  </div></div>`;
}
function renderBiogas(){
  const fromCompany=state.screen==="companyBiogas";
  const c=fromCompany?state.draft:activeCompany();
  if(!c){main.innerHTML=header("Razione biogas","Seleziona o crea prima un’azienda")+`<div class="empty-state">Nessuna azienda disponibile.</div>`;return}
  if(!state.biogasDraft)state.biogasDraft=newBiogasDraft();
  const x=state.biogasDraft;
  while(x.rows.length<3)x.rows.push(emptyBiogasRow());
  main.innerHTML=header("Razione biogas",`Azienda: ${esc(c.general.ragioneSociale)}`,"Modulo Razioni Biogas")+
    `<div class="context-bar"><div class="context-copy"><strong>Azienda</strong><span>Intestazione della razione biogas</span></div>${fromCompany?`<strong>${esc(c.general.ragioneSociale)}</strong>`:activeSelect()}</div>`+
    card("Data rilievo","Dato comune alle materie prime inserite",`<div class="fields">${input("Data rilievo","dataRilievo",x.dataRilievo,"date","field third")}</div>`)+
    card("Materie prime","Sono disponibili 4 righe iniziali; puoi aggiungerne altre.",`<div class="rows">${x.rows.map((r,i)=>biogasRow(r,i)).join("")}</div><button class="btn btn-soft" data-action="add-biogas-row" style="margin-top:11px">＋ Aggiungi materia prima</button>`)+
    card("Note","",`<div class="fields">${textarea("Note","note",x.note||"")}</div>`)+
    `<div class="form-actions"><button class="btn btn-secondary" ${fromCompany?'data-action="company-biogas-back"':'data-nav="home"'}>${fromCompany?"← Torna al Management":"Annulla"}</button><button class="btn btn-primary" data-action="save-biogas">${fromCompany?"Salva razione e torna al Management":"Salva razione biogas"}</button></div>`;
}
function biogasRow(r,i){
  return `<div class="data-row"><div class="data-row-head"><strong>Materia prima ${i+1}</strong>${i>=3?`<button class="remove-row" data-action="remove-biogas-row" data-index="${i}">Rimuovi</button>`:""}</div><div class="fields">
    ${input("Materia prima",`rows.${i}.materiaPrima`,r.materiaPrima,"text","field third")}
    ${input("kg al giorno",`rows.${i}.kgGiorno`,r.kgGiorno,"number","field third")}
    ${yesno("Autoprodotto",`rows.${i}.autoprodotto`,r.autoprodotto,"field third")}
    ${input("Origine (se non autoprodotto)",`rows.${i}.origine`,r.origine,"text","field full")}
  </div></div>`;
}


function parseNumeric(v){
  if(v===null||v===undefined||String(v).trim()==="")return null;
  const n=Number(String(v).replace(",","."));
  return Number.isFinite(n)?n:null;
}
function isBlankValue(v){return v===null||v===undefined||String(v).trim()==="";}
function normalizeLoose(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function boxArea(b){const t=b.caratteristiche||{},l=parseNumeric(t.lunghezza),w=parseNumeric(t.larghezza);return l>0&&w>0?l*w:dimensionArea(t.dimensioni);}
function dimensionArea(v){
  const m=String(v||"").replace(/,/g,".").match(/(\d+(?:\.\d+)?)\s*(?:x|×|\*)\s*(\d+(?:\.\d+)?)/i);
  if(!m)return null;const a=Number(m[1]),b=Number(m[2]);return Number.isFinite(a)&&Number.isFinite(b)?a*b:null;
}
function yesValue(v){return /^(si|sì|yes|presente)$/i.test(String(v||"").trim());}
function noValue(v){return /^(no|assente)$/i.test(String(v||"").trim());}
function rationDmSilageShare(c,r){
  const analyses=c.feedAnalyses||[];let total=0,silage=0,known=0,needed=0;
  for(const row of (r.rows||[])){
    const kg=parseNumeric(row.kgCapoGiorno);if(!(kg>0)||!row.materiaPrima)continue;needed++;
    const n=normalizeLoose(row.materiaPrima);
    const a=analyses.slice().reverse().find(x=>{const an=normalizeLoose(x.alimento);return an&&(an===n||an.includes(n)||n.includes(an));});
    const dm=parseNumeric(a?.sostanzaSecca);if(!(dm>0))continue;known++;
    const dmk=kg*dm/100;total+=dmk;if(/insilat|silomais|silage|silato/.test(n))silage+=dmk;
  }
  if(!needed||known!==needed||!(total>0))return null;return 100*silage/total;
}
function calcChecklistIndicators(c){
  const stables=c.stables||[],boxes=c.boxes||[];
  const stableAreas=stables.map(s=>{const a=parseNumeric(s.struttura?.lunghezza),b=parseNumeric(s.struttura?.larghezza);return a>0&&b>0?a*b:dimensionArea(s.struttura?.dimensioni);}).filter(x=>x!==null);
  const stableSurface=stableAreas.length===stables.length&&stables.length?stableAreas.reduce((a,b)=>a+b,0):null;
  const boxRows=boxes.map(b=>{const area=boxArea(b),heads=parseNumeric(b.caratteristiche?.capiPerBox),drink=b.caratteristiche?.nAbbeveratoi==="2 condivisi"?null:parseNumeric(b.caratteristiche?.nAbbeveratoi),nbox=parseNumeric(b.caratteristiche?.nBox);return {name:b.nome||"Gruppo box",stable:linkedStableName(c,b.stableId),m2Capo:area!==null&&heads>0?area/heads:null,capiAbbeveratoio:heads>0&&drink>0?heads/drink:null,capiStimati:heads>0?(heads*(nbox>0?nbox:1)):null,pavimento:b.caratteristiche?.pavimento||"",lettiera:b.caratteristiche?.lettiera||""};});
  const totalEstimatedHeads=boxRows.some(x=>x.capiStimati!==null)?boxRows.reduce((a,x)=>a+(x.capiStimati||0),0):null;
  const stableHeadMap={};for(const b of boxes){const h=parseNumeric(b.caratteristiche?.capiPerBox),nb=parseNumeric(b.caratteristiche?.nBox);if(h>0)stableHeadMap[b.stableId]=(stableHeadMap[b.stableId]||0)+h*(nb>0?nb:1);}
  const stableHeadVals=Object.values(stableHeadMap);const avgHeadsStable=stableHeadVals.length?stableHeadVals.reduce((a,b)=>a+b,0)/stableHeadVals.length:null;
  const litterStable=new Set(),slatStable=new Set();boxes.forEach(b=>{const p=normalizeLoose(`${b.caratteristiche?.pavimento||""} ${b.caratteristiche?.lettiera||""}`);if(/lettier/.test(p))litterStable.add(b.stableId);if(/grigliat/.test(p))slatStable.add(b.stableId);});
  const rationShares=(c.rations||[]).map(r=>({name:r.titolo||"Razione",share:rationDmSilageShare(c,r)}));
  let dietLe35=null;if(rationShares.length&&rationShares.every(x=>x.share!==null))dietLe35=rationShares.every(x=>x.share<=35)?"Sì":"No";
  return {stableSurface,totalEstimatedHeads,avgHeadsStable,nStalleLettiera:litterStable.size,nStalleGrigliato:slatStable.size,nStalleQuarantena:yesValue(c.strutture?.stallaCondizionamento)?1:0,boxRows,rationShares,dietLe35};
}
function checklistFieldSpecs(c){
  const ind=calcChecklistIndicators(c),hasR=(c.rations||[]).length>0,hasCrop=(c.crops||[]).length>0||parseNumeric(c.general?.sauHa)>0;
  const yn=["Sì","No","N.A. / non disponibile"];
  return [
    {g:"Anagrafica",p:"general.cuaa",l:"CUAA / codice fiscale",t:"text"},{g:"Anagrafica",p:"general.sauHa",l:"SAU totale (ha)",t:"number"},{g:"Anagrafica",p:"general.satHa",l:"SAT totale (ha)",t:"number"},{g:"Anagrafica",p:"general.consistenzaCapi",l:"Consistenza bovini (capi)",t:"number"},
    {g:"Anagrafica",p:"general.indirizzo",l:"Indirizzo azienda",t:"text"},{g:"Anagrafica",p:"general.cap",l:"CAP",t:"text"},{g:"Anagrafica",p:"general.telefono",l:"Telefono",t:"text"},{g:"Anagrafica",p:"general.email",l:"E-mail",t:"email"},{g:"Anagrafica",p:"general.sito",l:"Sito web",t:"text"},
    {g:"Stalla e gestione",p:"checklistExtra.ventilazioneNaturale",l:"Ventilazione naturale presente",o:yn},{g:"Stalla e gestione",p:"checklistExtra.monitoraggioAutomaticoTU",l:"Monitoraggio automatico temperatura/umidità presente",o:yn},{g:"Stalla e gestione",p:"checklistExtra.raffrescamento",l:"Sistemi di raffrescamento (indicare 'No' oppure descrivere)",t:"text"},
    {g:"Stalla e gestione",p:"checklistExtra.proceduraPuliziaDisinfezione",l:"Procedura formalizzata di pulizia/disinfezione",o:yn},{g:"Stalla e gestione",p:"checklistExtra.sistemaPuliziaBox",l:"Sistema / modalità di pulizia dei box",t:"text"},
    {g:"Stalla e gestione",p:"checklistExtra.igieneMagazzino",l:"Condizioni igieniche magazzino alimenti",o:["Buono","Intermedio","Scarso","N.A. / non disponibile"]},{g:"Stalla e gestione",p:"checklistExtra.registroPulizieMagazzino",l:"Registro/procedura pulizie magazzino alimenti",o:yn},
    {g:"Alimentazione",p:"checklistExtra.somministrazioneRazione",l:"Modalità di somministrazione prevalente",o:["Ad libitum","Frazionata","Altro","N.A. / non disponibile"],a:hasR},{g:"Alimentazione",p:"checklistExtra.controlloCarroMiscelatore",l:"Controllo/taratura della distribuzione del carro miscelatore",o:yn,a:hasR},
    {g:"Alimentazione",p:"checklistExtra.campioneUnifeed",l:"Campionamento unifeed effettuato",o:yn,a:hasR},{g:"Alimentazione",p:"checklistExtra.campioneInsilato",l:"Campionamento insilato effettuato",o:yn,a:hasR},{g:"Alimentazione",p:"checklistExtra.campioneFieno",l:"Campionamento fieno effettuato",o:yn,a:hasR},{g:"Alimentazione",p:"checklistExtra.campionePastone",l:"Campionamento pastone effettuato",o:yn,a:hasR},{g:"Alimentazione",p:"checklistExtra.analisiQualitative",l:"Analisi qualitative degli alimenti (es. micotossine)",o:yn,a:hasR},
    {g:"Alimentazione",p:"checklistExtra.dietaInsilatiLe35",l:"Dieta con ≤35% della SS da insilati",o:yn,a:hasR&&ind.dietLe35===null},{g:"Alimentazione",p:"checklistExtra.additiviEfficacia",l:"Uso di additivi/integratori con efficacia documentata",o:yn,a:hasR},{g:"Alimentazione",p:"checklistExtra.additiviRiduzioneEmissioni",l:"Uso di additivi finalizzati alla riduzione di NH₃/CH₄",o:yn,a:hasR},
    {g:"Pratiche agronomiche",p:"checklistExtra.minimaLavorazione",l:"Minima lavorazione / lavorazioni conservative",o:yn,a:hasCrop},{g:"Pratiche agronomiche",p:"checklistExtra.coverCrops",l:"Cover crops / colture di copertura",o:yn,a:hasCrop},{g:"Pratiche agronomiche",p:"checklistExtra.ecoschema4",l:"Adesione Eco-schema 4",o:yn,a:hasCrop},{g:"Pratiche agronomiche",p:"checklistExtra.acaPsrAltri",l:"ACA / PSR / altri Eco-schemi o impegni",t:"text",a:hasCrop},{g:"Pratiche agronomiche",p:"checklistExtra.precisionFarming40",l:"Macchine di precisione / attrezzature 4.0",o:yn,a:hasCrop},{g:"Pratiche agronomiche",p:"checklistExtra.stabilizzatoriAzoto",l:"Uso di stabilizzatori dell'azoto",o:yn,a:hasCrop},
    {g:"ClassyFarm",p:"checklistExtra.classyDDDA",l:"Valore DDDA antibiotico",t:"number"},{g:"ClassyFarm",p:"checklistExtra.classyBenessere",l:"Valore Benessere animale",t:"number"},{g:"ClassyFarm",p:"checklistExtra.classyBiosicurezza",l:"Valore Biosicurezza",t:"number"}
  ].filter(x=>x.a!==false);
}
function checklistMissingSpecs(c){return checklistFieldSpecs(c).filter(x=>isBlankValue(deepGet(c,x.p)));}
function prepareChecklistCompletionDraft(c){if(!c)return null;return {general:{...(c.general||{})},checklistExtra:checklistExtra(c)};}
function completionField(spec,draft){const v=deepGet(draft,spec.p)||"";return spec.o?select(spec.l,spec.p,v,spec.o,"field"):input(spec.l,spec.p,v,spec.t||"text","field");}
function checklistIndicatorRows(c){
  const i=calcChecklistIndicators(c),rows=[];const add=(k,v,u="")=>{if(v!==null&&v!==undefined&&v!=="")rows.push([k,typeof v==="number"?Number(v.toFixed(3)):v,u]);};
  add("Superficie totale stalle calcolata",i.stableSurface,"m²");add("Capi complessivi stimati dai box",i.totalEstimatedHeads,"capi");add("Capi medi per stalla stimati dai box",i.avgHeadsStable,"capi/stalla");add("Stalle con lettiera",i.nStalleLettiera,"n.");add("Stalle con grigliato",i.nStalleGrigliato,"n.");add("Stalle di condizionamento/quarantena",i.nStalleQuarantena,"n.");add("Dieta ≤35% SS da insilati (ricavata)",i.dietLe35);
  i.boxRows.forEach(x=>{add(`${x.name} · superficie per capo`,x.m2Capo,"m²/capo");add(`${x.name} · capi per abbeveratoio`,x.capiAbbeveratoio,"capi/abbeveratoio");});
  i.rationShares.forEach(x=>add(`${x.name} · SS da insilati`,x.share,"% SS"));return rows;
}
function renderChecklistCompletion(){
  const c=activeCompany();if(!c){main.innerHTML=header("Completamento checklist","Seleziona o crea prima un'azienda");return;}if(!state.completionDraft)state.completionDraft=prepareChecklistCompletionDraft(c);
  const missing=checklistMissingSpecs(c),groups=[...new Set(missing.map(x=>x.g))];const indicators=checklistIndicatorRows(c);
  const excluded="I parametri ambientali (temperature, NH₃ e CO₂) si compilano nel modulo Stalle, non qui. Non vengono richiesti qui: fronte mangiatoia, UR interna o esterna, kg paglia/capo/giorno, durata/fase della razione e data di semina.";
  main.innerHTML=header("Completamento Checklist UNICARVE",`Azienda: ${esc(c.general?.ragioneSociale||"")}`,`${missing.length} campi da verificare`)+
    `<div class="notice"><strong>Solo dati non già ricavabili.</strong> Questa schermata viene aperta quando esporti la Checklist UNICARVE, anche insieme all’Excel aziendale, e mostra esclusivamente i parametri che la webapp non può calcolare dai dati già inseriti. ${esc(excluded)}</div>`+
    (missing.length?groups.map(g=>card(g,"Compila solo ciò che è disponibile",`<div class="fields">${missing.filter(x=>x.g===g).map(x=>completionField(x,state.completionDraft)).join("")}</div>`)).join(""):
      `<div class="empty-state"><strong>Nessun parametro integrativo mancante.</strong><br>I dati richiesti dalla checklist risultano già presenti o calcolabili automaticamente.</div>`)+
    card("Indicatori calcolati automaticamente","Non devono essere reinseriti dal tecnico",reviewTable(["Indicatore","Valore","Unità"],indicators,"Nessun indicatore ancora calcolabile"))+
    `<div class="form-actions"><button class="btn btn-secondary" data-nav="review">← Torna ai dati inseriti</button><div class="actions-right"><button class="btn btn-primary" data-action="save-checklist-completion">${state.pendingExport==="both"?"Salva e scarica entrambi":"Salva integrazioni"}</button>${state.pendingExport?`<button class="btn btn-soft" data-action="export-xlsx-force">${state.pendingExport==="both"?"Scarica entrambi comunque":"Esporta comunque"}</button>`:""}</div></div>`;
}
function persistChecklistCompletion(){const c=activeCompany(),d=state.completionDraft;if(!c||!d)return false;updateCompany(c.id,x=>{x.general={...(x.general||{}),...(d.general||{})};x.checklistExtra={...defaultChecklistExtra(),...(x.checklistExtra||{}),...(d.checklistExtra||{})};});return true;}
function finishChecklistCompletion(force=false){
  if(!persistChecklistCompletion())return;
  const mode=state.pendingExport;state.pendingExport=false;state.completionDraft=null;
  state.screen=mode==="both"?"home":"review";render();
  if(mode==="both")exportAllXlsx(true);
  else if(mode==="checklist"||force)exportChecklistXlsx(true);
  else toast("Dati integrativi salvati.");
}
function saveChecklistCompletion(){finishChecklistCompletion();}
function exportChecklistAnyway(){finishChecklistCompletion(true);}

function displayValue(v){
  if(v===null||v===undefined||v==="")return "—";
  if(v===true)return "Sì"; if(v===false)return "No";
  return String(v);
}
function reviewTable(headers,rows,empty="Nessun dato inserito"){
  if(!rows?.length)return `<div class="empty-state">${esc(empty)}</div>`;
  return `<div class="review-table-wrap"><table class="review-table"><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(displayValue(v))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function reviewKV(obj,labels){
  const rows=labels.map(([k,l])=>[l,deepGet(obj,k)]).filter(r=>r[1]!==""&&r[1]!==null&&r[1]!==undefined);
  return reviewTable(["Campo","Valore"],rows,"Nessun dato compilato in questa sezione");
}
function linkedStableName(c,id){const r=(c.stables||[]).find(x=>x.id===id);return r?r.nome||"Stalla":"";}
function reviewSection(title,count,body,open=false){
  return `<details class="review-section" ${open?"open":""}><summary><div><strong>${esc(title)}</strong><span>${count} ${count===1?"record":"record"}</span></div><span class="review-chevron">⌄</span></summary><div class="review-section-body">${body}</div></details>`;
}
const STABLE_DEFS=[["nome", "Nome stalla"], ["ristallo", "Stalla indipendente per ristallo/quarantena"], ["struttura.apertaChiusa", "Stalla aperta / chiusa"], ["struttura.lunghezza", "Lunghezza stalla (m)"], ["struttura.larghezza", "Larghezza stalla (m)"], ["struttura.altezza", "Altezza stalla (m)"], ["struttura.orientamento", "Orientamento stalla"], ["struttura.corsia", "Larghezza corsia centrale (m) se presente"], ["struttura.faldeTetto", "Falde tetto (n.)"], ["struttura.tipoCopertura", "Tipo di copertura"], ["struttura.isolamentoTermico", "Copertura con isolamento termico"], ["struttura.spessoreIsolante", "Spessore isolamento (cm)"], ["struttura.cupolino", "Presenza cupolino per ricircolo aria sul tetto"], ["struttura.ombreggiamento", "Ombreggiamento"], ["struttura.fonteIdrica", "Fonte idrica"], ["struttura.riscaldamentoAcqua", "Presenza impianto ricircolo e riscaldamento acqua"], ["struttura.trattamentiAcqua", "Trattamenti acqua"], ["struttura.correnteAriaFredda", "Presenza correnti d’aria fredda sugli animali"], ["struttura.ventilazioneForzata", "Ventilazione forzata"], ["struttura.modalitaControllo", "Modalità controllo ventilazione"], ["struttura.nVentilatori", "Numero ventilatori"], ["struttura.tipoVentilatori", "Tipo ventilatori"], ["struttura.illuminazioneArtificiale", "Presenza illuminazione artificiale"], ["struttura.tipoLuci", "Tipo di illuminazione"], ["struttura.nLuci", "Numero di lampade"], ["struttura.illuminazioneNotturna", "Illuminazione continua durante le ore notturne"], ["struttura.infermeria", "Presenza box infermeria"], ["struttura.nBoxInfermeria", "Numero box infermeria"], ["struttura.larghezzaBoxInfermeria", "Larghezza box infermeria (m)"], ["struttura.lunghezzaBoxInfermeria", "Lunghezza box infermeria (m)"], ["struttura.tipoStabulazioneInfermeria", "Tipo stabulazione infermeria"], ["struttura.paddock", "Presenza paddock"], ["struttura.lunghezzaPaddock", "Lunghezza paddock (m)"], ["struttura.larghezzaPaddock", "Larghezza paddock (m)"], ["struttura.coperturaPaddock", "% copertura paddock"], ["struttura.abbeveratoiPaddock", "Presenza abbeveratoi nel paddock"], ["struttura.boxAccessoPaddock", "Box con accesso al paddock (n.)"], ["struttura.note", "Note struttura"], ["ambientali.temperaturaInterna", "Temperatura rilevata internamente alla stalla (°C)"], ["ambientali.temperaturaEsterna", "Temperatura rilevata esternamente alla stalla (°C)"], ["ambientali.nh3Interna", "NH₃ misurata (ppm) internamente alla stalla"], ["ambientali.nh3Esterna", "NH₃ misurata (ppm) esternamente alla stalla"], ["ambientali.co2Interna", "CO₂ rilevata in stalla (ppm)"], ["ambientali.note", "Note parametri ambientali"], ["condizioni.pulizia", "Livello pulizia stalla"], ["condizioni.deterioramento", "Livello deterioramento stalla"], ["condizioni.attrezzature", "Condizione generale attrezzature"], ["condizioni.polveroso", "Ambiente polveroso"], ["condizioni.odori", "Cattivi odori"], ["struttura.dimensioni", "Dimensioni stalla (dato storico)"], ["struttura.dimensionamentoInfermeria", "Dimensionamento infermeria (dato storico)"]];
const BOX_DEFS=[["caratteristiche.nBox","N. box"],["caratteristiche.lunghezza","Lunghezza box (m)"],["caratteristiche.larghezza","Larghezza box (m)"],["caratteristiche.capiPerBox","Capi / box"],["caratteristiche.tipoGenetico","Tipo genetico"],["caratteristiche.sesso","Sesso"],["caratteristiche.corridoio","Corridoio"],["caratteristiche.pavimento","Pavimentazione"],["caratteristiche.lettiera","Lettiera"],["caratteristiche.mangiatoia","Mangiatoia"],["caratteristiche.lunghezzaMangiatoia","Lunghezza mangiatoia (m)"],["caratteristiche.irraggiamento","Irraggiamento diretto"],["caratteristiche.vieFuga","Vie di fuga"],["caratteristiche.autocatture","Autocatture"],["caratteristiche.nAbbeveratoi","Abbeveratoi per box"],["caratteristiche.tipoAbbeveratoi","Tipo abbeveratoi"],["condizioni.puliziaBox","Pulizia box"],["condizioni.scivolosita","Scivolosità"],["condizioni.puliziaMangiatoia","Pulizia mangiatoia"],["condizioni.puliziaAbbeveratoio","Pulizia abbeveratoio"],["condizioni.puliziaAnimali","Pulizia animali"],["condizioni.cancellate","Stato cancellate"],["note","Note gruppo box"],["caratteristiche.dimensioni","Dimensioni box (dato storico)"]];
function renderReview(){
  const c=activeCompany();
  if(!c){main.innerHTML=header("Dati inseriti","Seleziona o crea prima un’azienda")+`<div class="empty-state">Nessuna azienda disponibile.<br><br><button class="btn btn-primary" data-nav="company">Crea azienda</button></div>`;return;}
  const stables=(c.stables||[]);
  const boxes=c.boxes||[];
  const rations=[];(c.rations||[]).forEach(r=>(r.rows||[]).forEach((x,i)=>rations.push([r.dataRilievo,r.titolo,r.tipoGeneticoSesso,i+1,x.materiaPrima,x.kgCapoGiorno,rationAutoprodotto(x),rationProvenienza(x)])));
  const crops=[];(c.crops||[]).forEach(p=>(p.rows||[]).forEach((x,i)=>crops.push([p.anno,i+1,x.coltura,x.superficie,x.prodotto,x.resa,x.irrigata??"",cropIrrigationMode(x),x.note])));
  const biogas=[];(c.biogasRations||[]).forEach(r=>(r.rows||[]).forEach((x,i)=>biogas.push([r.dataRilievo,i+1,x.materiaPrima,x.kgGiorno,x.autoprodotto,x.origine,r.note])));
  const aziendaLabels=[
    ["general.dataRilievo","Data rilievo"],["general.ragioneSociale","Ragione sociale"],["general.cuaa","CUAA / codice fiscale"],["general.indirizzo","Indirizzo"],["general.comune","Comune"],["general.provincia","Provincia"],["general.cap","CAP"],["general.telefono","Telefono"],["general.email","E-mail"],["general.sito","Sito web"],["general.sauHa","SAU (ha)"],["general.satHa","SAT (ha)"],["general.consistenzaCapi","Consistenza bovini (capi)"],
    ["personale.addettiFamiliari","Addetti familiari"],["personale.ruoliFamiliari","Ruoli familiari"],["personale.istruzioneFamiliari","Istruzione familiari"],["personale.formazioneFamiliari","Formazione familiari"],["personale.argomentiFamiliari","Argomenti formazione familiari"],
    ["personale.addettiSalariati","Addetti salariati"],["personale.ruoliSalariati","Ruoli salariati"],["personale.istruzioneSalariati","Istruzione salariati"],["personale.formazioneSalariati","Formazione salariati"],["personale.argomentiSalariati","Argomenti formazione salariati"],
    ["personale.veterinario","Veterinario"],["personale.armadietto","Armadietto medicinali"],["personale.alimentarista","Alimentarista"],
    ["strutture.nStalle","Numero stalle"],["strutture.stallaCondizionamento","Stalla di condizionamento"],["strutture.concimaiaCoperta","Concimaia coperta"],["strutture.vascaCoperta","Vasca coperta"],["strutture.materialeLettiera","Materiale lettiera"],["strutture.qLettiera","Quantità lettiera (q/anno)"],["strutture.conformitaElettrico","Conformità impianto elettrico"],["strutture.approvvigionamentoIdrico","Approvvigionamento idrico"],["strutture.analisiAcqua","Analisi acqua"],["strutture.note","Note strutture aziendali"]
  ];
  const managementLabels=[
    ["carroModelloMarca","Carro miscelatore: modello/marca"],["carroSemoventeTrainato","Carro semovente/trainato"],["carroVerticaleOrizzontale","Carro verticale/orizzontale"],["controlloMoscheRoditori","Controllo mosche/roditori"],["freqAsportazioneDeiezioni","Frequenza asportazione completa lettiera (settimane)"],["rimozioneRefluoVasca","Rimozione refluo vasche sottostanti stalla in grigliato (settimane)"],["freqPuliziaMangiatoia","Frequenza pulizia mangiatoie (n/giorno)"],["ispezioneGiornaliera","Ispezione giornaliera"],["trinciapaglia","Trinciapaglia"],["biogas","Biogas"],["produzioneBiogasKW","Produzione biogas (kW)"],["usoTuttoLetame","Tutto il letame a biogas"],["usoTuttoLiquame","Tutto il liquame a biogas"],["fotovoltaico","Fotovoltaico"],["produzioneFotovoltaicoKW","Produzione fotovoltaico (kW)"],["consumiElettricita","Consumi elettricità"],["consumiGasolio","Consumi gasolio"],["consumiAcquaStalle","Consumi acqua per stalle (m³/anno)"],["note","Note management"]
  ];
  main.innerHTML=header("Dati inseriti",`Azienda: ${esc(c.general.ragioneSociale)}`,"Riepilogo azienda")+
    `<div class="context-bar"><div class="context-copy"><strong>Azienda visualizzata</strong><span>Il riepilogo riguarda una sola azienda alla volta</span></div>${activeSelect()}<span class="badge">ID: ${esc(companyExcelId(c))}</span><div class="actions-right"><button class="btn btn-primary" data-action="export-xlsx">Esporta Excel azienda</button><button class="btn btn-secondary" data-action="export-checklist-xlsx">Esporta Checklist UNICARVE${checklistMissingSpecs(c).length?` · ${checklistMissingSpecs(c).length} da verificare`:""}</button></div></div>`+
    `<div class="review-intro"><div><span>Ultimo aggiornamento</span><strong>${c.updatedAt?new Date(c.updatedAt).toLocaleString("it-IT"):"—"}</strong></div><div><span>Stalle</span><strong>${stables.length}</strong></div><div><span>Gruppi box</span><strong>${boxes.length}</strong></div><div><span>Razioni</span><strong>${(c.rations||[]).length}</strong></div></div>`+
    reviewSection("Azienda e personale",1,reviewKV(c,aziendaLabels),true)+
    reviewSection("Management",1,reviewKV(c.management||{},managementLabels),true)+
    reviewSection("Stalle",stables.length,stables.length?stables.map(x=>`<h4>${esc(x.nome||"Stalla")}</h4><button class="btn btn-secondary" data-action="open-existing-stable" data-id="${esc(x.id)}">Apri stalla / aggiungi gruppi</button>${reviewKV(x,STABLE_DEFS)}`).join(""):reviewTable([],[]))+
    reviewSection("Gruppi di box",boxes.length,boxes.length?boxes.map(x=>`<h4>${esc(x.nome)} · ${esc(linkedStableName(c,x.stableId))}</h4>${reviewKV(x,BOX_DEFS)}`).join(""):reviewTable([],[]))+
    reviewSection("Razioni animali",rations.length,reviewTable(["Data","Razione","Tipo genetico/sesso","Riga","Materia prima","kg/capo/giorno","Autoprodotto","Provenienza se prodotto acquistato"],rations))+
    reviewSection("Piano colturale",crops.length,reviewTable(["Anno","Riga","Coltura","ha","Prodotto","Resa","Irrigata","Modalità di irrigazione","Note"],crops))+
    reviewSection("Razione biogas",biogas.length,reviewTable(["Data","Riga","Materia prima","kg/giorno","Autoprodotto","Origine","Note razione"],biogas));
}

function currentDraft(){
  if(state.screen==="company"||state.screen==="companyManagement")return state.draft;
  if(state.screen==="stable")return state.stableDraft;
  if(state.screen==="ration")return state.rationDraft;
  if(state.screen==="crops")return state.cropsDraft;
  if(state.screen==="biogas"||state.screen==="companyBiogas")return state.biogasDraft;
  if(state.screen==="completion")return state.completionDraft;
  return null;
}
function bindChange(el){
  const path=el.dataset.bind;if(!path)return;
  if(el.type==="radio"&&!el.checked)return;
  if(state.screen==="stable"&&path.startsWith("box.")){
    const b=state.stableDraft?._boxDraft;if(b)deepSet(b,path.slice(4),el.value);return;
  }
  const draft=currentDraft();if(!draft)return;
  deepSet(draft,path,el.value);
  if(state.screen==="stable"&&path==="nome"){
    const label=$("#groupStableName");if(label)label.textContent=stableGroupLabel(el.value);
  }
}
function saveCompany(){
  const c=state.draft;
  if(!c.general.ragioneSociale.trim()){toast("Inserisci la Ragione sociale prima di salvare.");return}
  if(c.management.biogas==="Sì"&&!c.biogasRations?.length){toast("Compila prima la razione biogas.");return;}
  if(c.management.biogas!=="Sì")c.biogasRations=[];
  upsertCompany(c); toast("Azienda salvata.");
  state.draft=null; state.screen="stable"; state.stableDraft=newStableDraft(); render();
}
function markRequired(html){return html.replace(/<input /g,"<input required ").replace(/<select /g,"<select required ");}
function validateStable(s){
  const t=s.struttura||{};
  const positive=v=>parseNumeric(v)>0;
  const integer=(v,min)=>{const n=parseNumeric(v);return n!==null&&Number.isInteger(n)&&n>=min;};
  if(t.infermeria==="Sì"){
    if(!integer(t.nBoxInfermeria,1))return "Infermeria: indica il numero di box (intero maggiore di zero).";
    if(!positive(t.larghezzaBoxInfermeria)||!positive(t.lunghezzaBoxInfermeria))return "Infermeria: indica larghezza e lunghezza dei box (m, maggiori di zero).";
    if(isBlankValue(t.tipoStabulazioneInfermeria))return "Infermeria: indica il tipo di stabulazione.";
  }
  if(t.paddock==="Sì"){
    if(!positive(t.lunghezzaPaddock)||!positive(t.larghezzaPaddock))return "Paddock: indica lunghezza e larghezza (m, maggiori di zero).";
    const pct=parseNumeric(t.coperturaPaddock);
    if(pct===null||pct<0||pct>100)return "Paddock: indica la percentuale di copertura (0–100).";
    if(!["Sì","No"].includes(t.abbeveratoiPaddock))return "Paddock: indica se sono presenti abbeveratoi.";
    if(!integer(t.boxAccessoPaddock,1))return "Paddock: indica il numero di box con accesso (intero maggiore di zero).";
  }
  return "";
}
function cleanStableConditional(s){
  const t=s.struttura;
  const groups={isolamentoTermico:["spessoreIsolante"],illuminazioneArtificiale:["tipoLuci","nLuci","illuminazioneNotturna"],infermeria:["nBoxInfermeria","larghezzaBoxInfermeria","lunghezzaBoxInfermeria","tipoStabulazioneInfermeria"],paddock:["lunghezzaPaddock","larghezzaPaddock","coperturaPaddock","abbeveratoiPaddock","boxAccessoPaddock"]};
  for(const [flag,keys] of Object.entries(groups))if(t[flag]!=="Sì")for(const k of keys)delete t[k];
}
function toggleStableGroup(){
  const s=state.stableDraft;if(!s)return;
  if(!s._boxOpen&&!s._boxDraft){s._boxDraft=newBoxDraft();s._boxDraft.stableId=s.id;}
  s._boxOpen=!s._boxOpen;render();
}
function stageStableGroup(refresh=true){
  const s=state.stableDraft,b=s?._boxDraft;if(!b)return true;
  if(!b.nome.trim()){toast("Inserisci l’ID / nome del gruppo box.");s._boxOpen=true;render();return false;}
  if(b.caratteristiche.pavimento!=="Lettiera")delete b.caratteristiche.lettiera;
  b.stableId=s.id;b.companyId=s.companyId;
  s._groups ||= [];
  const i=s._groups.findIndex(x=>x.id===b.id), copy=JSON.parse(JSON.stringify(b));
  if(i>=0)s._groups[i]=copy;else s._groups.push(copy);
  s._boxDraft=null;s._boxOpen=false;
  if(refresh){render();toast("Gruppo confermato. Sarà salvato insieme alla stalla.");}
  return true;
}
function openExistingStable(id){
  const c=activeCompany(),old=(c?.stables||[]).find(x=>x.id===id);if(!old)return;
  state.stableDraft={...JSON.parse(JSON.stringify(old)),companyId:c.id,_groups:[],_boxDraft:null,_boxOpen:false};
  state.screen="stable";render();window.scrollTo({top:0,behavior:"smooth"});
}
function confirmSingleGroup(){
  const old=$("#stableConfirmDialog");if(old)old.remove();
  const d=document.createElement("dialog");d.id="stableConfirmDialog";d.setAttribute("aria-labelledby","stableConfirmTitle");
  d.style.cssText="max-width:480px;width:calc(100% - 32px);border:1px solid var(--line);border-radius:16px;padding:24px;color:var(--ink);background:var(--card);box-shadow:var(--shadow)";
  d.innerHTML=`<h3 id="stableConfirmTitle" style="font-size:20px;margin-top:0">Conferma salvataggio</h3><p>Sei sicuro di aver inserito tutte le informazioni relative a stalla e box di stabulazione?</p><p class="hint">Hai inserito un solo gruppo di box.</p><div class="form-actions"><button class="btn btn-secondary" data-action="stable-confirm-no" autofocus>No, torna alla compilazione</button><button class="btn btn-primary" data-action="stable-confirm-yes">Sì, salva e continua</button></div>`;
  d.addEventListener("close",()=>d.remove());main.appendChild(d);d.showModal();
}
function renderStableNext(){
  const c=activeCompany();if(!c){state.requiredRation=false;goto("home");return;}
  main.innerHTML=header("Stalla e gruppi di box salvati",`Azienda: ${esc(c.general.ragioneSociale)}`,"Prosegui la compilazione")+
    card("Come vuoi continuare?","Se hai terminato l’inserimento delle stalle, passa alle razioni animali.",`<div class="fields"><div class="field"><button class="btn btn-secondary" data-action="stable-next-new" style="width:100%;font-size:18px">＋ Inserisci nuova stalla</button></div><div class="field"><button class="btn btn-primary" data-action="stable-next-ration" style="width:100%;font-size:18px">Vai alle razioni animali →</button><div class="hint">${(c.rations||[]).length?"Razioni già presenti: puoi inserirne altre.":"È obbligatorio salvare almeno una razione animale."}</div></div></div>`);
}
function saveStable(confirmed=false){
  const c=activeCompany(),s=state.stableDraft;if(!c||!s)return;
  if(!s.nome.trim()){toast("Inserisci il nome della stalla.");return;}
  const error=validateStable(s);if(error){toast(error);return;}
  if(!stageStableGroup(false))return;
  const count=stableGroupCount(s,c);
  if(count===0){toast("Inserisci almeno un gruppo di box prima di salvare la stalla.");$(".stable-groups")?.scrollIntoView({behavior:"smooth",block:"start"});return;}
  if(count===1&&!confirmed){render();confirmSingleGroup();return;}
  cleanStableConditional(s);
  const {_groups,_boxDraft,_boxOpen,...stable}=s;
  stable.companyId=c.id;
  updateCompany(c.id,x=>{
    x.stables ||= [];x.boxes ||= [];
    const i=x.stables.findIndex(z=>z.id===stable.id);
    const copy=JSON.parse(JSON.stringify(stable));
    if(i>=0)x.stables[i]=copy;else x.stables.push(copy);
    for(const b of _groups||[]){const g={...b,companyId:c.id,stableId:stable.id};const j=x.boxes.findIndex(z=>z.id===g.id);if(j>=0)x.boxes[j]=g;else x.boxes.push(g);}
  });
  toast("Stalla e gruppi di box salvati.");state.stableDraft=null;state.screen="stableNext";state.requiredRation=!(activeCompany()?.rations||[]).length;render();window.scrollTo({top:0,behavior:"smooth"});
}
function saveRation(){
  const c=activeCompany(), r=state.rationDraft;if(!c)return;
  if(!r.dataRilievo||!r.titolo.trim()||!r.tipoGeneticoSesso.trim()){toast("Compila Data rilievo, Nome/tipo razione e Tipo genetico/sesso.");return}
  const clean={...r,companyId:c.id,rows:r.rows.filter(x=>x.materiaPrima.trim()).map(x=>({...x,origine:x.autoprodotto==="No"?x.origine:""}))};
  if(!clean.rows.length){toast("Inserisci almeno una materia prima.");return}
  updateCompany(c.id,x=>{x.rations=x.rations||[];x.rations.push(JSON.parse(JSON.stringify(clean)))});
  toast("Razione salvata."); state.requiredRation=false; state.rationDraft=newRationDraft(); render();
}
function saveCrops(){
  const c=activeCompany(), x=state.cropsDraft;if(!c)return;
  const rows=x.rows.filter(r=>r.coltura.trim()).map(r=>({...r,modalitaIrrigazione:cropIrrigationMode(r)}));
  if(!x.anno||!rows.length){toast("Compila Anno campagna e almeno una coltura.");return}
  updateCompany(c.id,cx=>{cx.crops=cx.crops||[];cx.crops.push({...JSON.parse(JSON.stringify(x)),rows})});
  toast("Piano colturale salvato."); state.cropsDraft=newCropsDraft(); render();
}
function openCompanyBiogas(){
  const c=state.draft;if(!c||c.management.biogas!=="Sì")return;
  const existing=c.biogasRations?.[0];
  state.biogasDraft=existing?JSON.parse(JSON.stringify(existing)):newBiogasDraft();
  state.biogasDraft.companyId=c.id;
  state.screen="companyBiogas";render();window.scrollTo({top:0,behavior:"smooth"});
}
function saveBiogas(){
  const fromCompany=state.screen==="companyBiogas";
  const c=fromCompany?state.draft:activeCompany(), x=state.biogasDraft;if(!c||!x)return;
  const rows=x.rows.filter(r=>r.materiaPrima.trim());
  if(!x.dataRilievo||!rows.length){toast("Compila Data rilievo e almeno una materia prima.");return}
  if(fromCompany){
    c.biogasRations=[{...JSON.parse(JSON.stringify(x)),companyId:c.id,rows}];
    state.biogasDraft=null;state.screen="companyManagement";render();
    toast("Razione biogas compilata. Ora puoi salvare l’azienda.");window.scrollTo({top:0,behavior:"smooth"});return;
  }
  updateCompany(c.id,cx=>{cx.biogasRations=cx.biogasRations||[];cx.biogasRations.push({...JSON.parse(JSON.stringify(x)),rows})});
  toast("Razione biogas salvata."); state.biogasDraft=newBiogasDraft(); render();
}



async function compressImage(file){
  const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)});
  const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=data});
  const max=1280, scale=Math.min(1,max/Math.max(img.width,img.height));
  const canvas=document.createElement("canvas"); canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
  canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
  return canvas.toDataURL("image/jpeg",.76);
}
function download(name,content,type){
  const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement("a");
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),500);
}
function exportJSON(){download("backup_raccolta_LCA.json",JSON.stringify(db(),null,2),"application/json");}
function flatten(o,p="",rows=[]){
  if(Array.isArray(o)){o.forEach((v,i)=>flatten(v,p?`${p}.${i}`:String(i),rows));return rows}
  if(o&&typeof o==="object"){Object.entries(o).forEach(([k,v])=>flatten(v,p?`${p}.${k}`:k,rows));return rows}
  rows.push([p,o??""]);return rows;
}

function excelNum(v){
  if(v===null||v===undefined||v==="")return "";
  const n=Number(String(v).replace(",","."));return Number.isFinite(n)?n:v;
}
function excelScalar(v){
  if(v===null||v===undefined)return "";
  if(typeof v==="number")return Number.isFinite(v)?v:"";
  if(typeof v==="boolean")return v?"Sì":"No";
  return excelNum(v);
}
function excelIdToken(v){
  return String(v||"AZIENDA")
    .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toUpperCase().replace(/[^A-Z0-9]+/g,"_")
    .replace(/^_+|_+$/g,"").slice(0,48)||"AZIENDA";
}
function companyExcelId(c){
  return excelIdToken(c?.general?.ragioneSociale||"AZIENDA");
}
function recordExcelId(prefix,index,subIndex=null){
  const n=String(index+1).padStart(3,"0");
  if(subIndex===null||subIndex===undefined)return `${prefix}-${n}`;
  return `${prefix}-${n}-${String(subIndex+1).padStart(2,"0")}`;
}
function sheetSingleRecord(companyName, companyId, defs, obj, recordId){
  const headers=["ID azienda","Azienda","ID record",...defs.map(d=>d[1])];
  const values=[companyId,companyName,recordId,...defs.map(d=>{
    const getter=typeof d[2]==="function"?d[2]:(x=>deepGet(x,d[0]));
    return excelScalar(getter(obj));
  })];
  return [headers,values];
}
function sheetRecords(companyName,companyId,defs,records,idFn){
  const headers=["ID azienda","Azienda","ID record",...defs.map(d=>d[1])];
  const rows=[headers];
  (records||[]).forEach((r,i)=>{
    const rid=typeof idFn==="function"?idFn(r,i):recordExcelId("REC",i);
    const vals=defs.map(d=>{
      const getter=typeof d[2]==="function"?d[2]:(x=>deepGet(x,d[0]));
      return excelScalar(getter(r));
    });
    rows.push([companyId,companyName,rid,...vals]);
  });
  return rows;
}
function companyExcelSheets(c){
  const companyName=c.general?.ragioneSociale||"Azienda senza nome", companyId=companyExcelId(c);
  const stableName=id=>linkedStableName(c,id);
  const sheets=[];

  sheets.push({name:"Riepilogo",rows:[[
    "ID azienda","Azienda","ID record","Comune","Provincia","Data rilievo","Ultimo aggiornamento","N. stalle","N. gruppi box","N. razioni animali","N. piani colturali","N. razioni biogas"
  ],[
    companyId,companyName,"RIE-001",c.general?.comune||"",c.general?.provincia||"",c.general?.dataRilievo||"",c.updatedAt||"",
    (c.stables||[]).length,(c.boxes||[]).length,(c.rations||[]).length,(c.crops||[]).length,(c.biogasRations||[]).length
  ]]});

  const aziendaDefs=[
    ["general.dataRilievo","Data rilievo"],["general.ragioneSociale","Ragione sociale"],["general.cuaa","CUAA / codice fiscale"],["general.indirizzo","Indirizzo"],["general.comune","Comune"],["general.provincia","Provincia"],["general.cap","CAP"],["general.telefono","Telefono"],["general.email","E-mail"],["general.sito","Sito web"],["general.sauHa","SAU (ha)"],["general.satHa","SAT (ha)"],["general.consistenzaCapi","Consistenza bovini (capi)"],
    ["personale.addettiFamiliari","Addetti familiari"],["personale.ruoliFamiliari","Ruoli familiari"],["personale.istruzioneFamiliari","Istruzione familiari"],["personale.formazioneFamiliari","Formazione familiari"],["personale.argomentiFamiliari","Argomenti formazione familiari"],
    ["personale.addettiSalariati","Addetti salariati"],["personale.ruoliSalariati","Ruoli salariati"],["personale.istruzioneSalariati","Istruzione salariati"],["personale.formazioneSalariati","Formazione salariati"],["personale.argomentiSalariati","Argomenti formazione salariati"],["personale.veterinario","Veterinario"],["personale.armadietto","Armadietto medicinali"],["personale.alimentarista","Alimentarista"],
    ["strutture.nStalle","Numero stalle"],["strutture.stallaCondizionamento","Stalla di condizionamento"],["strutture.concimaiaCoperta","Concimaia coperta"],["strutture.vascaCoperta","Vasca coperta"],["strutture.materialeLettiera","Materiale lettiera"],["strutture.qLettiera","Quantità lettiera (q/anno)"],["strutture.conformitaElettrico","Conformità impianto elettrico"],["strutture.approvvigionamentoIdrico","Approvvigionamento idrico"],["strutture.analisiAcqua","Analisi acqua"],["strutture.note","Note strutture aziendali"]
  ];
  sheets.push({name:"Azienda",rows:sheetSingleRecord(companyName,companyId,aziendaDefs,c,"AZI-001")});

  const managementDefs=[["carroModelloMarca","Carro miscelatore: modello/marca"],["carroSemoventeTrainato","Carro semovente/trainato"],["carroVerticaleOrizzontale","Carro verticale/orizzontale"],["controlloMoscheRoditori","Controllo mosche e roditori"],["freqAsportazioneDeiezioni","Frequenza asportazione completa lettiera (settimane)"],["rimozioneRefluoVasca","Rimozione refluo vasche sottostanti stalla in grigliato (settimane)"],["freqPuliziaMangiatoia","Frequenza pulizia mangiatoie (n/giorno)"],["ispezioneGiornaliera","Ispezione giornaliera"],["trinciapaglia","Trinciapaglia"],["biogas","Biogas"],["produzioneBiogasKW","Produzione biogas (kW)"],["usoTuttoLetame","Uso tutto letame nel biogas"],["usoTuttoLiquame","Uso tutto liquame nel biogas"],["fotovoltaico","Fotovoltaico"],["produzioneFotovoltaicoKW","Produzione fotovoltaico (kW)"],["consumiElettricita","Consumi elettricità (kWh/anno)"],["consumiGasolio","Consumi gasolio (L/anno)"],["consumiAcquaStalle","Consumi acqua per stalle (m³/anno)"],["note","Note management"]];
  sheets.push({name:"Management",rows:sheetSingleRecord(companyName,companyId,managementDefs,c.management||{},"MGT-001")});


  const stableDefs=STABLE_DEFS;
  sheets.push({name:"Stalle",rows:sheetRecords(companyName,companyId,stableDefs,c.stables||[],(x,i)=>recordExcelId("STA",i))});

  const boxDefs=[["nome","Gruppo box"],["_stable","Stalla",x=>stableName(x.stableId)],["_stableId","ID stalla",x=>{const i=(c.stables||[]).findIndex(s=>s.id===x.stableId);return i>=0?recordExcelId("STA",i):""}],...BOX_DEFS];
  sheets.push({name:"Gruppi box",rows:sheetRecords(companyName,companyId,boxDefs,c.boxes||[],(x,i)=>recordExcelId("BOX",i))});

  const rationItems=[];(c.rations||[]).forEach((r,ri)=>(r.rows||[]).forEach((x,i)=>rationItems.push({...x,parent:r,rationIndex:ri,ingredientIndex:i})));
  const rationDefs=[["_date","Data rilievo",x=>x.parent.dataRilievo],["_ration","Razione",x=>x.parent.titolo],["_gen","Tipo genetico / sesso",x=>x.parent.tipoGeneticoSesso],["_n","Ingrediente n.",x=>x.ingredientIndex+1],["materiaPrima","Materia prima"],["kgCapoGiorno","kg/capo/giorno"],["autoprodotto","Autoprodotto",rationAutoprodotto],["origine","Provenienza se prodotto acquistato",rationProvenienza],["_cm","Cartellino mangime",x=>""],["_ci","Cartellino integratore",x=>""]];
  const rationSheet={name:"Razioni animali",rows:sheetRecords(companyName,companyId,rationDefs,rationItems,(x,i)=>recordExcelId("RAZ",x.rationIndex,x.ingredientIndex)),images:[]};
  rationItems.forEach((x,i)=>{if(x.ingredientIndex===0)addRationPhotos(rationSheet,x.parent,i+1,11,12);});
  sheets.push(rationSheet);


  const cropItems=[];(c.crops||[]).forEach((p,pi)=>(p.rows||[]).forEach((x,i)=>cropItems.push({...x,parent:p,planIndex:pi,cropIndex:i})));
  const cropDefs=[["_year","Anno campagna",x=>x.parent.anno],["_n","Riga",x=>x.cropIndex+1],["coltura","Coltura"],["superficie","Superficie (ha)"],["prodotto","Prodotto ottenuto"],["resa","Resa"],["irrigata","Irrigata"],["modalitaIrrigazione","Modalità di irrigazione",cropIrrigationMode],["note","Note"]];
  sheets.push({name:"Piano colturale",rows:sheetRecords(companyName,companyId,cropDefs,cropItems,(x,i)=>recordExcelId("COL",x.planIndex,x.cropIndex))});



  const bioItems=[];(c.biogasRations||[]).forEach((r,ri)=>(r.rows||[]).forEach((x,i)=>bioItems.push({...x,parent:r,rationIndex:ri,rowIndex:i})));
  const bioDefs=[["_date","Data rilievo",x=>x.parent.dataRilievo],["_n","Riga",x=>x.rowIndex+1],["materiaPrima","Materia prima"],["kgGiorno","kg/giorno"],["autoprodotto","Autoprodotto"],["origine","Origine"],["_note","Note razione biogas",x=>x.parent.note]];
  sheets.push({name:"Razione biogas",rows:sheetRecords(companyName,companyId,bioDefs,bioItems,(x,i)=>recordExcelId("BIO",x.rationIndex,x.rowIndex))});

  return sheets;
}
function xmlSafe(v){return String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function excelCol(n){let s="";for(let x=n;x>0;x=Math.floor((x-1)/26))s=String.fromCharCode(65+(x-1)%26)+s;return s;}
function cellXml(v,r,c,style=0){const ref=excelCol(c)+r;if(typeof v==="number"&&Number.isFinite(v))return `<c r="${ref}"${style?` s="${style}"`:""}><v>${v}</v></c>`;const t=xmlSafe(v);return `<c r="${ref}" t="inlineStr"${style?` s="${style}"`:""}><is><t xml:space="preserve">${t}</t></is></c>`;}
// Images use ordinary OOXML worksheet drawings, compatible with desktop Excel.
function decodeRationPhoto(data){
  const match=/^data:image\/(jpeg|jpg|png);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(data||""));
  if(!match)return null;
  try{
    const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
    let width=0,height=0,ext=match[1].toLowerCase()==="png"?"png":"jpeg";
    if(ext==="png"&&bytes.length>=24&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71){const v=new DataView(bytes.buffer);width=v.getUint32(16);height=v.getUint32(20);}
    else if(ext==="jpeg"&&bytes[0]===255&&bytes[1]===216){
      for(let i=2;i+8<bytes.length;){if(bytes[i++]!==255)break;while(bytes[i]===255)i++;const m=bytes[i++];if(m===0xda||m===0xd9)break;if(m===0x01||(m>=0xd0&&m<=0xd7))continue;const n=bytes[i]*256+bytes[i+1];if(n<2||i+n>bytes.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(m)&&n>=7){height=bytes[i+3]*256+bytes[i+4];width=bytes[i+5]*256+bytes[i+6];break;}i+=n;}
    }
    if(!width||!height)return null;
    const scale=Math.min(240/width,300/height,1);
    return {bytes,ext,width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
  }catch{return null;}
}
function addRationPhotos(sheet,r,row,mangimeCol,integratoreCol){
  [[r.cartellinoMangime,mangimeCol,"Cartellino mangime"],[r.cartellinoIntegratore,integratoreCol,"Cartellino integratore"]].forEach(([data,col,label])=>{
    if(!data)return;
    const photo=decodeRationPhoto(data);
    if(!photo){sheet.rows[row][col]="Foto presente, formato non esportabile";return;}
    sheet.images.push({...photo,row,col,label});
  });
}
function photoDrawingFiles(files,images,sheetNo){
  const prefix="http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
  const rels=entries=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries}</Relationships>`;
  const anchors=[],imageRels=[];
  images.forEach((im,i)=>{
    const id=i+1,name=`photo_${sheetNo}_${id}.${im.ext}`,cx=im.width*9525,cy=im.height*9525;
    files.push({name:`xl/media/${name}`,data:im.bytes});
    imageRels.push(`<Relationship Id="rId${id}" Type="${prefix}image" Target="../media/${name}"/>`);
    anchors.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${im.col}</xdr:col><xdr:colOff>57150</xdr:colOff><xdr:row>${im.row}</xdr:row><xdr:rowOff>57150</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="${xmlSafe(im.label+' '+id)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`);
  });
  files.push({name:`xl/drawings/drawing${sheetNo}.xml`,data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchors.join("")}</xdr:wsDr>`});
  files.push({name:`xl/drawings/_rels/drawing${sheetNo}.xml.rels`,data:rels(imageRels.join(""))});
  files.push({name:`xl/worksheets/_rels/sheet${sheetNo}.xml.rels`,data:rels(`<Relationship Id="rId1" Type="${prefix}drawing" Target="../drawings/drawing${sheetNo}.xml"/>`)});
}
function sheetXml(rows,images=[]){
  const photoCols=new Set(images.map(im=>im.col)),photoHeights=new Map();
  images.forEach(im=>photoHeights.set(im.row,Math.max(photoHeights.get(im.row)||0,(im.height+12)*0.75)));
  const cols=Math.max(1,...rows.map(r=>r.length));
  const widths=Array.from({length:cols},(_,i)=>{let m=i===0?18:12;for(const row of rows){m=Math.max(m,Math.min(i===0?38:30,String(row[i]??"").length+2));}return photoCols.has(i)?Math.max(m,36):m;});
  const colXml=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("");
  const rowXml=rows.map((row,ri)=>`<row r="${ri+1}"${photoHeights.has(ri)?` ht="${photoHeights.get(ri)}" customHeight="1"`:""}>${row.map((v,ci)=>cellXml(v,ri+1,ci+1,ri===0?1:0)).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols>${colXml}</cols><sheetData>${rowXml}</sheetData>${images.length?'<drawing r:id="rId1"/>':""}</worksheet>`;
}
function sanitizeSheetName(name,used){let n=String(name).replace(/[\\\/?*\[\]:]/g," ").trim().slice(0,31)||"Foglio";let base=n,i=2;while(used.has(n)){const suf=` ${i++}`;n=(base.slice(0,31-suf.length)+suf);}used.add(n);return n;}
let crcTable=null;function crc32(bytes){if(!crcTable){crcTable=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?0xEDB88320^(c>>>1):c>>>1;crcTable[n]=c>>>0;}}let c=0xFFFFFFFF;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zipHeader(size,crc,nameLen,offset,central=false){const len=central?46:30,b=new Uint8Array(len),v=new DataView(b.buffer);let o=0;const u16=x=>{v.setUint16(o,x,true);o+=2},u32=x=>{v.setUint32(o,x>>>0,true);o+=4};u32(central?0x02014b50:0x04034b50);if(central)u16(20);u16(20);u16(0);u16(0);u16(0);u16(0);u32(crc);u32(size);u32(size);u16(nameLen);u16(0);if(central){u16(0);u16(0);u16(0);u32(0);u32(offset);}return b;}
function concatBytes(parts){const n=parts.reduce((a,b)=>a+b.length,0),out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length;}return out;}
function zipStore(files){const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;for(const f of files){const name=enc.encode(f.name),data=typeof f.data==="string"?enc.encode(f.data):f.data,crc=crc32(data),lh=zipHeader(data.length,crc,name.length,offset,false);locals.push(lh,name,data);const ch=zipHeader(data.length,crc,name.length,offset,true);centrals.push(ch,name);offset+=lh.length+name.length+data.length;}const centralOffset=offset,central=concatBytes(centrals),e=new Uint8Array(22),v=new DataView(e.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(4,0,true);v.setUint16(6,0,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,central.length,true);v.setUint32(16,centralOffset,true);v.setUint16(20,0,true);return new Blob([...locals,central,e],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});}
function makeXlsxBlob(sheets){
  const used=new Set(),safe=sheets.map(s=>({...s,name:sanitizeSheetName(s.name,used)}));
  const files=[];
  const drawingOverrides=safe.map((s,i)=>s.images?.length?`<Override PartName="/xl/drawings/drawing${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`:"").join("");
  const overrides=safe.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  files.push({name:"[Content_Types].xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides}${drawingOverrides}</Types>`});
  files.push({name:"_rels/.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`});
  files.push({name:"xl/workbook.xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${safe.map((s,i)=>`<sheet name="${xmlSafe(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets></workbook>`});
  files.push({name:"xl/_rels/workbook.xml.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${safe.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}<Relationship Id="rId${safe.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`});
  files.push({name:"xl/styles.xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Cambria"/><family val="2"/></font><font><b/><sz val="11"/><name val="Cambria"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`});
  safe.forEach((s,i)=>{const images=s.images||[];files.push({name:`xl/worksheets/sheet${i+1}.xml`,data:sheetXml(s.rows,images)});if(images.length)photoDrawingFiles(files,images,i+1);});
  return zipStore(files);
}
function safeFileName(s){return String(s||"azienda").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"_").replace(/^_+|_+$/g,"").slice(0,70)||"azienda";}
function exportCompanyXlsx(){const c=activeCompany();if(!c){toast("Seleziona un’azienda da esportare.");return}try{const blob=makeXlsxBlob(companyExcelSheets(c));const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`GrInnZoVe_${safeFileName(c.general?.ragioneSociale)}_dati_azienda.xlsx`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),800);toast("Excel aziendale generato.");}catch(e){console.error(e);toast("Errore durante la generazione del file Excel.");}}

function checklistExcelSheets(c){
  const companyName=c.general?.ragioneSociale||"Azienda senza nome", companyId=companyExcelId(c), ce=checklistExtra(c), ind=calcChecklistIndicators(c);
  const main=[["REVCheckList UNICARVE – compilazione da GrInnZoVe"],["ID azienda",companyId],["Azienda",companyName],["Data rilievo",c.general?.dataRilievo||""],[],["Sezione","Parametro","Valore","Unità / note","Origine"]];
  const add=(sec,label,value,unit="",origin="Dichiarato / rilevato")=>main.push([sec,label,excelScalar(value),unit,origin]);
  add("Anagrafica","Ragione sociale",companyName); add("Anagrafica","CUAA / codice fiscale",c.general?.cuaa||""); add("Anagrafica","Indirizzo",c.general?.indirizzo||""); add("Anagrafica","Comune",c.general?.comune||""); add("Anagrafica","Provincia",c.general?.provincia||""); add("Anagrafica","CAP",c.general?.cap||""); add("Anagrafica","Telefono",c.general?.telefono||""); add("Anagrafica","E-mail",c.general?.email||""); add("Anagrafica","Sito web",c.general?.sito||""); add("Anagrafica","SAU totale",c.general?.sauHa||"","ha"); add("Anagrafica","SAT totale",c.general?.satHa||"","ha"); add("Anagrafica","Consistenza bovini",c.general?.consistenzaCapi||ind.totalEstimatedHeads||"","capi",c.general?.consistenzaCapi?"Dichiarato / rilevato":"Calcolato dai box");
  add("Personale","Istruzione familiari",c.personale?.istruzioneFamiliari||""); add("Personale","Formazione familiari",c.personale?.formazioneFamiliari||""); add("Personale","Istruzione salariati",c.personale?.istruzioneSalariati||""); add("Personale","Formazione salariati",c.personale?.formazioneSalariati||"");
  add("Strutture e gestione","Numero stalle",c.strutture?.nStalle||((c.stables||[]).length||""),"n.",c.strutture?.nStalle?"Dichiarato / rilevato":"Calcolato"); add("Strutture e gestione","Superficie totale stalle",ind.stableSurface,"m²","Calcolato"); add("Strutture e gestione","Capi medi per stalla",ind.avgHeadsStable,"capi/stalla","Calcolato"); add("Strutture e gestione","Stalle con lettiera",ind.nStalleLettiera,"n.","Calcolato"); add("Strutture e gestione","Stalle con grigliato",ind.nStalleGrigliato,"n.","Calcolato"); add("Strutture e gestione","Stalla di condizionamento / quarantena",c.strutture?.stallaCondizionamento||""); add("Strutture e gestione","Veterinario aziendale",c.personale?.veterinario||""); add("Strutture e gestione","Alimentarista",c.personale?.alimentarista||""); add("Strutture e gestione","Approvvigionamento idrico",c.strutture?.approvvigionamentoIdrico||""); add("Strutture e gestione","Analisi acqua",c.strutture?.analisiAcqua||""); add("Strutture e gestione","Materiale lettiera",c.strutture?.materialeLettiera||""); add("Strutture e gestione","Note strutture aziendali",c.strutture?.note||""); add("Strutture e gestione","Concimaia coperta",c.strutture?.concimaiaCoperta||""); add("Strutture e gestione","Vasca coperta",c.strutture?.vascaCoperta||""); add("Strutture e gestione","Ventilazione naturale",ce.ventilazioneNaturale||""); add("Strutture e gestione","Monitoraggio automatico temperatura/umidità",ce.monitoraggioAutomaticoTU||""); add("Strutture e gestione","Sistemi di raffrescamento",ce.raffrescamento||""); add("Strutture e gestione","Procedura formalizzata pulizia/disinfezione",ce.proceduraPuliziaDisinfezione||""); add("Strutture e gestione","Sistema / modalità pulizia box",ce.sistemaPuliziaBox||""); add("Strutture e gestione","Condizioni igieniche magazzino alimenti",ce.igieneMagazzino||""); add("Strutture e gestione","Registro/procedura pulizie magazzino alimenti",ce.registroPulizieMagazzino||""); 
  add("Strutture e gestione","Controllo mosche e roditori",c.management?.controlloMoscheRoditori||"");
  add("Strutture e gestione","Frequenza asportazione completa lettiera",c.management?.freqAsportazioneDeiezioni||"","settimane");
  add("Strutture e gestione","Rimozione refluo vasche sottostanti stalla in grigliato",c.management?.rimozioneRefluoVasca||"","settimane");
  add("Strutture e gestione","Frequenza pulizia mangiatoie",c.management?.freqPuliziaMangiatoia||"","n/giorno");
  add("Strutture e gestione","Note management",c.management?.note||"");
  add("Energia","Impianto biogas",c.management?.biogas||"");
  add("Energia","Produzione biogas",c.management?.produzioneBiogasKW||"","kW");
  add("Energia","Fotovoltaico",c.management?.fotovoltaico||"");
  add("Energia","Produzione fotovoltaico",c.management?.produzioneFotovoltaicoKW||"","kW");
  add("Strutture e gestione","Consumi acqua per stalle",c.management?.consumiAcquaStalle??"","m³/anno");
  add("Alimentazione","Carro miscelatore – modello/marca",c.management?.carroModelloMarca||""); add("Alimentazione","Carro semovente/trainato",c.management?.carroSemoventeTrainato||""); add("Alimentazione","Carro verticale/orizzontale",c.management?.carroVerticaleOrizzontale||""); add("Alimentazione","Modalità di somministrazione prevalente",ce.somministrazioneRazione||""); add("Alimentazione","Controllo/taratura carro miscelatore",ce.controlloCarroMiscelatore||""); add("Alimentazione","Campionamento unifeed",ce.campioneUnifeed||""); add("Alimentazione","Campionamento insilato",ce.campioneInsilato||""); add("Alimentazione","Campionamento fieno",ce.campioneFieno||""); add("Alimentazione","Campionamento pastone",ce.campionePastone||""); add("Alimentazione","Analisi qualitative alimenti",ce.analisiQualitative||""); add("Alimentazione","Dieta ≤35% SS da insilati",ind.dietLe35 ?? (ce.dietaInsilatiLe35||""),"",ind.dietLe35!==null?"Calcolato":"Dichiarato / rilevato"); add("Alimentazione","Additivi/integratori con efficacia documentata",ce.additiviEfficacia||""); add("Alimentazione","Additivi finalizzati alla riduzione NH3/CH4",ce.additiviRiduzioneEmissioni||"");
  add("Pratiche agronomiche","Minima lavorazione / lavorazioni conservative",ce.minimaLavorazione||""); add("Pratiche agronomiche","Cover crops / colture di copertura",ce.coverCrops||""); add("Pratiche agronomiche","Adesione Eco-schema 4",ce.ecoschema4||""); add("Pratiche agronomiche","ACA / PSR / altri Eco-schemi",ce.acaPsrAltri||""); add("Pratiche agronomiche","Macchine di precisione / attrezzature 4.0",ce.precisionFarming40||""); add("Pratiche agronomiche","Uso stabilizzatori dell'azoto",ce.stabilizzatoriAzoto||"");    
   add("ClassyFarm","DDDA antibiotico",ce.classyDDDA||""); add("ClassyFarm","Benessere animale",ce.classyBenessere||""); add("ClassyFarm","Biosicurezza",ce.classyBiosicurezza||"");

  const boxes=[["ID azienda","Azienda","Stalla","Gruppo box",...BOX_DEFS.map(x=>x[1]),"m²/capo","Capi/abbeveratoio","Origine indicatori"]];
  (c.boxes||[]).forEach((b,i)=>{const ci=ind.boxRows[i]||{};boxes.push([companyId,companyName,linkedStableName(c,b.stableId),b.nome||"",...BOX_DEFS.map(([k])=>deepGet(b,k)??""),ci.m2Capo??"",ci.capiAbbeveratoio??"",b.caratteristiche?.nAbbeveratoi==="2 condivisi"?"m²/capo calcolati; rapporto abbeveratoi condivisi non determinabile senza numero di capi serviti":"m²/capo e capi/abbeveratoio calcolati"]);});
  const rations=[["ID azienda","Azienda","Razione","Data rilievo","Tipo genetico/sesso","Materia prima","kg/capo/giorno","Autoprodotto","Provenienza se prodotto acquistato","Quota SS da insilati della razione (%)","Cartellino mangime","Cartellino integratore"]];
  const rationSheet={name:"Razioni",rows:rations,images:[]};
  (c.rations||[]).forEach(r=>{const share=rationDmSilageShare(c,r);(r.rows||[]).filter(x=>x.materiaPrima||x.kgCapoGiorno).forEach((x,i)=>{rations.push([companyId,companyName,r.titolo||"",r.dataRilievo||"",r.tipoGeneticoSesso||"",x.materiaPrima||"",x.kgCapoGiorno||"",rationAutoprodotto(x),rationProvenienza(x),share!==null?Number(share.toFixed(3)):"","",""]);if(i===0)addRationPhotos(rationSheet,r,rations.length-1,10,11);});});
  const missing=checklistMissingSpecs(c);
  const missingRows=[["ID azienda","Azienda","Sezione","Parametro","Stato"],...missing.map(x=>[companyId,companyName,x.g,x.l,"Non disponibile / non compilato"])];
  const companySheets=companyExcelSheets(c);
  return [{name:"Checklist UNICARVE",rows:main},{name:"Stalle e box",rows:boxes},rationSheet,...companySheets.filter(x=>["Stalle","Razione biogas","Piano colturale"].includes(x.name)),...(missing.length?[{name:"Campi mancanti",rows:missingRows}]:[])];
}

function downloadXlsxBlob(blob,filename){
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function exportAllXlsx(force=false){
  const c=activeCompany();if(!c){toast("Seleziona un’azienda da esportare.");return;}
  if(!force){const missing=checklistMissingSpecs(c);if(missing.length){
    state.pendingExport="both";state.completionDraft=prepareChecklistCompletionDraft(c);
    state.screen="completion";render();window.scrollTo({top:0,behavior:"smooth"});
    toast(`${missing.length} dati della checklist da verificare prima di scaricare entrambi gli Excel.`);return;
  }}
  try{
    const name=safeFileName(c.general?.ragioneSociale);
    const company=makeXlsxBlob(companyExcelSheets(c));
    const checklist=makeXlsxBlob(checklistExcelSheets(c));
    downloadXlsxBlob(company,`GrInnZoVe_${name}_dati_azienda.xlsx`);
    downloadXlsxBlob(checklist,`REVCheckList_UNICARVE_${name}.xlsx`);
    toast("Entrambi gli Excel generati. Se richiesto, consenti i download multipli.");
  }catch(e){console.error(e);toast("Errore durante la generazione dei file Excel.");}
}

function exportChecklistXlsx(force=false){const c=activeCompany();if(!c){toast("Seleziona un’azienda da esportare.");return}if(!force){const missing=checklistMissingSpecs(c);if(missing.length){state.pendingExport="checklist";state.completionDraft=prepareChecklistCompletionDraft(c);state.screen="completion";render();window.scrollTo({top:0,behavior:"smooth"});toast(`${missing.length} dati della checklist da verificare prima dell’esportazione.`);return;}}try{const blob=makeXlsxBlob(checklistExcelSheets(c));const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`REVCheckList_UNICARVE_${safeFileName(c.general?.ragioneSociale)}.xlsx`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),800);toast("Checklist UNICARVE generata.");}catch(e){console.error(e);toast("Errore durante la generazione della Checklist UNICARVE.");}}

function importJSON(file){
  const reader=new FileReader();reader.onload=()=>{try{const x=JSON.parse(reader.result);if(!x||!Array.isArray(x.companies))throw 0;saveDB(x);ensureActive();toast("Backup importato.");render()}catch{toast("File di backup non valido.")}};reader.readAsText(file);
}

document.addEventListener("input",e=>bindChange(e.target));
document.addEventListener("change",async e=>{
  bindChange(e.target);
  if((state.screen==="ration"&&/^rows\.\d+\.autoprodotto$/.test(e.target.dataset.bind||""))||(state.screen==="crops"&&/^rows\.\d+\.irrigata$/.test(e.target.dataset.bind||""))){render();return;}
  if(state.screen==="companyManagement"&&e.target.dataset.bind==="management.biogas"){render();return;}
  if(state.screen==="stable"&&e.target.dataset.bind==="box.caratteristiche.pavimento"){render();return;}
  if(state.screen==="stable"&&["struttura.isolamentoTermico","struttura.illuminazioneArtificiale","struttura.infermeria","struttura.paddock"].includes(e.target.dataset.bind)){render();return;}
  if(e.target.id==="activeCompanySelect"){
    setActiveId(e.target.value);
    if(state.screen==="stable")state.stableDraft=newStableDraft();
    if(state.screen==="ration")state.rationDraft=newRationDraft();
    if(state.screen==="crops")state.cropsDraft=newCropsDraft();
    if(state.screen==="biogas")state.biogasDraft=newBiogasDraft();
    if(state.screen==="completion")state.completionDraft=prepareChecklistCompletionDraft(activeCompany());
    render();return;
  }
  if(e.target.dataset.photo&&e.target.files?.[0]){
    try{
      const img=await compressImage(e.target.files[0]);
      state.rationDraft[e.target.dataset.photo]=img; render();
      toast("Immagine acquisita.");
    }catch{toast("Impossibile leggere l’immagine.");}
  }
});
document.addEventListener("click",e=>{
  const nav=e.target.closest("[data-nav]");if(nav){goto(nav.dataset.nav);$("#sidebar").classList.remove("open");return}
  const b=e.target.closest("[data-action]");if(!b)return;
  const a=b.dataset.action;
  if(a==="new-company")goto("company");
  if(a==="company-next"){if(!state.draft.general.ragioneSociale.trim()){toast("Inserisci almeno la Ragione sociale.");return}state.screen="companyManagement";render()}
  if(a==="company-back"){state.screen="company";render()}
  if(a==="save-company")saveCompany();
  if(a==="company-biogas")openCompanyBiogas();
  if(a==="company-biogas-back"){state.biogasDraft=null;state.screen="companyManagement";render();window.scrollTo({top:0,behavior:"smooth"});}
  if(a==="save-stable")saveStable();
  if(a==="stable-confirm-no")$("#stableConfirmDialog")?.close();
  if(a==="stable-confirm-yes"){$("#stableConfirmDialog")?.close();saveStable(true);}
  if(a==="stable-next-new")goto("stable");
  if(a==="stable-back-to-choice"){state.stableDraft=null;state.screen="stableNext";render();window.scrollTo({top:0,behavior:"smooth"});}
  if(a==="stable-next-ration"){state.requiredRation=!(activeCompany()?.rations||[]).length;goto("ration");}
  if(a==="ration-back-to-stables"){state.screen="stableNext";render();window.scrollTo({top:0,behavior:"smooth"});}
  if(a==="toggle-stable-group")toggleStableGroup();
  if(a==="stage-stable-group")stageStableGroup();
  if(a==="cancel-stable-group"){state.stableDraft._boxDraft=null;state.stableDraft._boxOpen=false;render();}
  if(a==="edit-staged-group"){const s=state.stableDraft;if(s._boxDraft){toast("Conferma o annulla il gruppo in compilazione prima di modificarne un altro.");return;}s._boxDraft=JSON.parse(JSON.stringify(s._groups[Number(b.dataset.index)]));s._boxOpen=true;render();}
  if(a==="remove-staged-group"){const s=state.stableDraft,i=Number(b.dataset.index);if(s._boxDraft?.id===s._groups[i]?.id){s._boxDraft=null;s._boxOpen=false;}s._groups.splice(i,1);render();}
  if(a==="open-existing-stable")openExistingStable(b.dataset.id);
  if(a==="save-ration")saveRation();
  if(a==="save-crops")saveCrops();
  if(a==="save-biogas")saveBiogas();
  if(a==="open-checklist-completion"){state.pendingExport=false;goto("completion");}
  if(a==="save-checklist-completion")saveChecklistCompletion();
  if(a==="export-xlsx-force")exportChecklistAnyway();
  if(a==="add-ration-row"){state.rationDraft.rows.push(emptyRationRow());render()}
  if(a==="remove-ration-row"){state.rationDraft.rows.splice(Number(b.dataset.index),1);render()}
  if(a==="add-crop-row"){state.cropsDraft.rows.push(emptyCropRow());render()}
  if(a==="remove-crop-row"){state.cropsDraft.rows.splice(Number(b.dataset.index),1);render()}
  if(a==="add-biogas-row"){state.biogasDraft.rows.push(emptyBiogasRow());render()}
  if(a==="remove-biogas-row"){state.biogasDraft.rows.splice(Number(b.dataset.index),1);render()}
  if(a==="remove-photo"){state.rationDraft[b.dataset.key]="";render()}
  if(a==="export-json")exportJSON();
  if(a==="export-all-xlsx")exportAllXlsx();
  if(a==="export-xlsx")exportCompanyXlsx();
  if(a==="export-checklist-xlsx")exportChecklistXlsx();
  if(a==="import-json")$("#backupImport").click();
});
$("#homeBtn").addEventListener("click",()=>goto("home"));
$("#menuBtn").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
$("#backupImport").addEventListener("change",e=>{if(e.target.files?.[0])importJSON(e.target.files[0]);e.target.value=""});
document.addEventListener("click",e=>{if(innerWidth<=800&&!e.target.closest("#sidebar")&&!e.target.closest("#menuBtn"))$("#sidebar").classList.remove("open")});

if("serviceWorker" in navigator && (location.protocol==="https:"||location.hostname==="localhost"||location.hostname==="127.0.0.1")){
  navigator.serviceWorker.register("sw.js").catch(()=>{});
}
ensureActive();updateStorageChip();render();
