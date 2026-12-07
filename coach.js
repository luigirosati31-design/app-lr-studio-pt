import {archivedDays} from './program-archive.js?v=20261207.2';
import {parseProgramText} from './program-import.js?v=20261115.2';
import {mountCoachPortal} from './portal.js?v=20261115.1';
import {mediaThumb} from './media.js?v=20261115.1';
import {identity,isDemo,listAthletes,loadRows,saveProgram,coachAccount,logout,validateId} from './data.js?v=20261207.1';
import {historyByName,setSummary,normalize,clone,safeURL,renameExercise,validTarget,preserveHistory,validCircuits,targetInfo} from './core.js?v=20261207.1';
import {mountCoachProfile} from './coach-profile.js?v=20261207.1';
import {exerciseOptions,findExercise} from './exercise-library.js?v=20261115.1';
import {$,el,button,toast,error,field} from './ui.js?v=20261115.1';
import {readDraft,writeDraft,removeDraft,downloadDraft,prescription} from './drafts.js?v=20261115.1';
import {acquireDraftLock} from './draft-lock.js?v=20261115.1';
let workspaceLock,saving=false,editRevision=0;
let rows=[],program=[],day=0,id='',dirty=false,athletes=[],media=[],coachUser;
let previousDrafts=[];
const expandedCards=new WeakMap();
const draftKey=()=>`lr-coach-${isDemo?'demo':coachUser?.id||'none'}-${id}`;
$('#demoNotice').hidden=!isDemo;$('#logout').onclick=()=>{if(!dirty||confirm('La bozza resta su questo dispositivo. Vuoi uscire?'))logout();};
function persistCoachDraft(){if(!workspaceLock?.check())return;try{if(!writeDraft(draftKey(),{program,source:rows.map(r=>r.dati_scheda),dirty,previousDrafts}))toast('Bozza disponibile solo in questa scheda. Esportala prima di chiudere.');}catch{toast('Impossibile conservare la bozza locale. Esportala prima di uscire.');}}
function changed(){editRevision++;dirty=true;persistCoachDraft();const status=$('#saveStatus');if(status)status.textContent='Modifiche da salvare';}
function showLockedWorkspace(){
 $('#content').className='';$('#content').replaceChildren(el('section',{class:'panel'},el('h2',{},'Studio coach già aperto'),el('p',{},'Modifica le schede da una sola finestra. Chiudi l’altra scheda e premi Riprova.'),button('Riprova',()=>location.reload(),'primary'),...(id?[button('Esporta questa bozza',exportDraft)]:[])));
}
function setSaving(value){saving=value;document.querySelectorAll('#content input,#content textarea,#content select,#content button,#logout').forEach(node=>node.disabled=value);const b=$('#saveProgram');if(b)b.textContent=value?'Salvataggio…':'Salva programma';}
async function init(){try{coachUser=await identity(true);workspaceLock=await acquireDraftLock(isDemo?'coach-demo':'coach-'+coachUser.id,showLockedWorkspace);if(!workspaceLock.held){showLockedWorkspace();return;}athletes=await listAthletes();try{media=await(await fetch('esercizi.json')).json();}catch{}render();}catch(e){$('#content').replaceChildren();error(e);}}
async function open(clientId){if(dirty&&!confirm('Cambiare atleta? La bozza corrente resta su questo dispositivo.'))return;try{
 const loaded=await loadRows(clientId);if(!workspaceLock?.check()){showLockedWorkspace();return;}rows=loaded;program=normalize(rows);id=clientId;day=0;dirty=false;previousDrafts=[];
 const c=readDraft(draftKey());if(c){
  previousDrafts=Array.isArray(c.previousDrafts)?c.previousDrafts:[];
  previousDrafts.push(...(c.damagedCopies||[]).map(damagedRaw=>({damagedRaw})));
  if(c.damagedRaw)previousDrafts.push({damagedRaw:c.damagedRaw});
  else if(c.dirty!==false){
   const compatible=c.source?.length===rows.length&&prescription(normalize(rows.map((r,i)=>({...r,dati_scheda:c.source[i]}))))===prescription(program);
   if(compatible&&confirm('Riprendere le modifiche non salvate?')){program=preserveHistory(c.program,program);dirty=true;}
   else{previousDrafts.push({program:c.program,source:c.source});toast('Caricata la scheda attuale. La bozza precedente è conservata e scaricabile.');}
  }
  persistCoachDraft();
 }render();
 }catch(e){error(e);}}
function newProgramDialog(){
 if(dirty&&!confirm('Conservare la bozza e iniziare un nuovo programma?'))return;
 const dialog=el('dialog',{class:'new-program-dialog','aria-label':'Nuovo programma'});
 const form=el('form',{},el('h2',{},'Nuovo programma'),el('p',{},'Inserisci l’identificativo assegnato all’atleta. Per l’accesso reale, associa poi questo ID al suo account.'),field('ID atleta',el('input',{name:'clientId',required:'',maxlength:160,placeholder:'es. mario-rossi',autocomplete:'off'})),el('div',{class:'actions'},button('Annulla',()=>dialog.close(),'quiet',{type:'button'}),el('button',{type:'submit',class:'primary'},'Continua')));
 form.addEventListener('submit',event=>{event.preventDefault();const value=form.elements.clientId.value.trim();try{validateId(value);dialog.close();if(athletes.some(a=>(a.client_id||a.email_cliente)===value)){open(value);return;}id=value;previousDrafts=[];rows=[];program=[{titolo:'Giorno A',esercizi:[]}];day=0;changed();render();}catch(e){error(e);}});
 dialog.addEventListener('close',()=>dialog.remove());dialog.append(form);document.body.append(dialog);dialog.showModal();form.elements.clientId.focus();
}
function accountDialog(action){
 const creating=action==='create';
 const dialog=el('dialog',{class:'new-program-dialog','aria-label':creating?'Registra atleta':'Reimposta PIN atleta'});
 const name=el('input',{name:'fullName',required:'',maxlength:100,autocomplete:'name',placeholder:'Nome e cognome'});
 const username=el('input',{name:'username',required:'',maxlength:32,autocomplete:'off',placeholder:'es. mariorossi',pattern:'[a-z][a-z0-9._-]{2,31}'});
 const password=el('input',{name:'password',type:'password',required:'',minlength:6,maxlength:128,autocomplete:'new-password',placeholder:'PIN di 6–8 cifre o password di 12+ caratteri',pattern:'(?:[0-9]{6,8}|.{12,128})'});
 let changedByCoach=false;
 name.oninput=()=>{if(!changedByCoach)username.value=name.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');};
 username.oninput=()=>{changedByCoach=true;username.value=username.value.toLowerCase().replace(/[^a-z0-9._-]/g,'');};
 const submit=el('button',{type:'submit',class:'primary'},creating?'Registra atleta':'Aggiorna PIN');
 const form=el('form',{},el('h2',{},creating?'Registra atleta':'Reimposta PIN'),el('p',{},creating?'Crea nome utente e PIN per l’atleta. Dopo potrai preparare la sua scheda.':'Assegna un nuovo PIN o una nuova password all’atleta.'),...(creating?[field('Nome e cognome',name)]:[]),field('Nome utente',username),field('PIN o password',password),el('div',{class:'actions'},button('Annulla',()=>dialog.close(),'quiet',{type:'button'}),submit));
 form.addEventListener('submit',async event=>{event.preventDefault();submit.disabled=true;submit.textContent='Attendi…';try{const value=username.value.trim();await coachAccount(action,value,password.value,name.value.trim());password.value='';dialog.close();if(creating){id=value;previousDrafts=[];rows=[];program=[{titolo:'Giorno A',esercizi:[]}];day=0;dirty=false;changed();render();toast(isDemo?'Account simulato nella demo. Crea la scheda.':'Atleta registrato. Crea la sua scheda.');}else toast('Credenziale aggiornata. Comunicala all’atleta in privato.');}catch(e){error(e);}finally{submit.disabled=false;submit.textContent=creating?'Registra atleta':'Aggiorna PIN';}});
 dialog.addEventListener('close',()=>dialog.remove());dialog.append(form);document.body.append(dialog);dialog.showModal();(creating?name:username).focus();
}
function importProgramDialog(){
 if(!id){toast('Seleziona prima un atleta.');return;}
 const dialog=el('dialog',{class:'new-program-dialog import-program','aria-label':'Incolla scheda'}),input=el('textarea',{rows:10,'aria-label':'Testo della scheda',placeholder:'Giorno A\nPanca piana | 3x8 rest P | 90 | 8 ripetizioni, pausa 5 s, poi 3–6\nLaterali / Frontali | 3x10 | 60\n\nGiorno B\nSquat 3x10 recupero 90'}),preview=el('div',{'aria-live':'polite'});let parsed;
 const add=button('Aggiungi alla scheda',()=>{
  if(!parsed||parsed.errors.length||!workspaceLock?.check())return;
  const added=parsed.days.map(d=>({...d,esercizi:d.esercizi.map(ex=>{const {importDefaultRest,...clean}=ex;const matches=exerciseOptions(media).filter(item=>item.name.toLocaleLowerCase('it')===ex.nome.toLocaleLowerCase('it'));if(matches.length===1)clean.gifs=matches[0].gif?[matches[0].gif]:[];return clean;})}));
  program=program.filter(d=>d.esercizi.length);day=program.length;program.push(...added);changed();dialog.close();render();toast('Scheda divisa in giorni ed esercizi. Controlla e premi Salva programma.');
 },'primary');add.disabled=true;
 input.oninput=()=>{parsed=null;add.disabled=true;preview.replaceChildren();};
 const split=button('Dividi in esercizi',()=>{parsed=parseProgramText(input.value);preview.replaceChildren();if(parsed.errors.length){preview.append(el('div',{class:'error'},...parsed.errors.map(message=>el('p',{},message))));add.disabled=true;return;}for(const d of parsed.days){preview.append(el('h3',{},d.titolo));for(const ex of d.esercizi)preview.append(el('p',{},ex.nome+' · '+ex.target+' · '+ex.recupero+' s'+(ex.importDefaultRest?' (recupero predefinito)':'')+(ex.note_coach?' · '+ex.note_coach:'')));}add.disabled=false;});
 dialog.append(el('h2',{},'Incolla scheda'),el('p',{},'Un esercizio per riga. Puoi usare Nome | Target | Recupero | Indicazioni oppure Panca piana 3x10 recupero 90. Se omesso, il recupero è 90 secondi e viene evidenziato nell’anteprima.'),input,split,preview,el('p',{class:'muted'},'I giorni compilati già presenti vengono conservati. Dopo l’inserimento puoi modificare ogni esercizio e salvare il programma.'),el('div',{class:'actions'},button('Annulla',()=>dialog.close()),add));dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();input.focus();
}

function render(){if(!workspaceLock?.check()){showLockedWorkspace();return;}const root=$('#content');root.className='';root.replaceChildren();const list=el('div',{class:'athlete-list'});const search=el('input',{placeholder:'Cerca atleta…','aria-label':'Cerca atleta'});function filter(){list.replaceChildren();[...new Set(athletes.map(a=>a.client_id||a.email_cliente))].filter(Boolean).filter(a=>a.toLowerCase().includes(search.value.toLowerCase())).forEach(a=>list.append(button(a,()=>open(a),a===id?'primary':'quiet')));}search.oninput=filter;filter();const aside=el('aside',{},el('div',{class:'eyebrow'},'I TUOI ATLETI'),search,list,el('div',{class:'coach-actions'},button('Registra atleta',()=>accountDialog('create'),'primary'),button('+ Nuovo programma',newProgramDialog),button('Reimposta PIN atleta',()=>accountDialog('reset'),'quiet'),button('Cambia il mio PIN o password',()=>location.href='reset.html','quiet')));const editor=el('section');renderCoachDraftNotice(editor);root.append(el('div',{class:'coach-layout'},aside,editor));if(!id){editor.append(el('div',{class:'panel empty'},el('h2',{},'Seleziona un atleta'),el('p',{},'Apri una scheda dalla lista o registra un atleta.')));return;}
editor.append(el('div',{class:'row spread'},el('h2',{},id),button('Incolla scheda',importProgramDialog,'primary'),button('Esporta bozza',exportDraft)));editor.append(mountCoachProfile(normalize(rows),id,()=>{editor.querySelector('.tabs [aria-selected=true]')?.focus();}));mountCoachPortal(editor,id,coachUser).catch(error);const archive=archivedDays(program,d=>{delete d.archived_at;day=program.indexOf(d);changed();render();});
if(archive)editor.append(archive);
if(!program[day]||program[day].archived_at)day=program.findIndex(d=>!d.archived_at);
const tabs=el('div',{class:'tabs',role:'tablist','aria-label':'Giorni della scheda'});program.forEach((d,i)=>!d.archived_at&&tabs.append(button(d.titolo,()=>{day=i;render();},'',{role:'tab','aria-selected':i===day})));tabs.append(button('+ Giorno',()=>{program.push({titolo:`Giorno ${program.length+1}`,esercizi:[]});day=program.length-1;changed();render();}));editor.append(tabs);if(day<0){editor.append(el('p',{},'Nessun giorno attivo.'));if(program.length)appendSave(editor);return;}const title=el('input',{value:program[day].titolo,maxlength:100});title.oninput=()=>{program[day].titolo=title.value;changed();};editor.append(field('Nome allenamento',title),el('div',{class:'actions',style:'margin-top:12px'},button('Duplica giorno',()=>{program.splice(day+1,0,clone(program[day]));day++;program[day].titolo+=' · copia';program[day].esercizi.forEach(ex=>{delete ex.storico;delete ex.ultimo_peso;});changed();render();}),button('Archivia giorno',()=>{program[day].archived_at=new Date().toISOString();changed();render();}),button('Elimina giorno',()=>{if(confirm('Rimuovere questo giorno dal programma attivo? Lo storico sarà conservato al salvataggio.')){program.splice(day,1);day=Math.max(0,day-1);changed();render();}},'danger')));program[day].esercizi.forEach((ex,i)=>editor.append(exCard(ex,i)));editor.append(button('+ Aggiungi esercizio',()=>{program[day].esercizi.push({nome:'',target:'3x10',recupero:90,note_coach:'',gifs:[],video:'',storico:[]});changed();render();}));appendSave(editor);}
function appendSave(editor){const saveButton=button('Salva programma',save,'primary',{id:'saveProgram'});editor.append(el('div',{class:'sticky-save',style:'margin-top:24px'},el('small',{id:'saveStatus'},dirty?'Modifiche da salvare':'Programma aggiornato'),saveButton));}
function inputField(label,value,fn,type='text'){const n=el('input',{type,value});n.oninput=()=>{fn(n.value);changed();};return field(label,n);}
function noteField(ex){const n=el('textarea',{rows:2,value:ex.note_coach||'','aria-label':'Indicazioni per l’atleta'});n.oninput=()=>{ex.note_coach=n.value;changed();};const wrapper=field('Indicazioni per l’atleta',n);wrapper.classList.add('coach-note-field');return wrapper;}
function resultButton(item,action,verb){const row=button('',()=>action(item),'exercise-result',{'aria-label':`${verb} ${item.name}`});const src=safeURL(item.gif,true);if(src)row.append(el('img',{src,alt:'',loading:'lazy'}));row.append(el('span',{},el('strong',{},item.name),el('small',{},item.note?'GIF e indicazioni pronte':'GIF disponibile')),el('span',{class:'result-action'},verb));return row;}
function exerciseNameField(ex,onNameChange=()=>{}){
 const initialName=ex.nome||'',initialNote=ex.note_coach||'',options=exerciseOptions(media),resultsId='ex-results-'+crypto.randomUUID();
 const input=el('input',{type:'search',value:initialName,autocomplete:'off','aria-label':'Nome esercizio','aria-controls':resultsId,'aria-expanded':'false',placeholder:'Cerca tra gli esercizi A–Z'});
 const results=el('div',{id:resultsId,class:'exercise-results',role:'group','aria-label':'Esercizi disponibili',hidden:''});
 const hint=el('small',{class:'exercise-search-hint','aria-live':'polite'},`${options.length} esercizi disponibili · cerca per nome`);
 function reveal(){requestAnimationFrame(()=>{const first=results.querySelector('button');if(!first)return;const bottom=window.innerHeight-110,rect=first.getBoundingClientRect();if(rect.bottom>bottom)window.scrollBy({top:rect.bottom-bottom+12,behavior:'auto'});});}
 function choose(item){const old=findExercise(initialName,media),changedExercise=item.name!==initialName;renameExercise(ex,item.name,initialName);if(changedExercise||!ex.gifs?.length&&!ex.gif){ex.gifs=item.gif?[item.gif]:[];delete ex.gif;}if(!initialNote.trim()||initialNote===old?.note)ex.note_coach=item.note||'';changed();const position=window.scrollY;render();requestAnimationFrame(()=>scrollTo(0,position));if(changedExercise&&initialNote.trim()&&initialNote!==old?.note)toast('Indicazioni personalizzate conservate: controllale.');}
 function update(){const query=input.value.trim().toLocaleLowerCase('it');const found=options.filter(item=>item.name.toLocaleLowerCase('it').includes(query));results.replaceChildren(...found.slice(0,8).map(item=>resultButton(item,choose,'Scegli')));if(!found.length)results.append(el('p',{class:'muted'},'Nessun esercizio trovato. Puoi scrivere un nome libero.'));hint.textContent=query?`${found.length} ${found.length===1?'risultato':'risultati'} · ${Math.min(found.length,8)} mostrati${query!==initialName.toLocaleLowerCase('it')&&(ex.gifs?.length||ex.gif)?' · verifica la GIF associata':''}`:`${options.length} esercizi disponibili · scrivi per filtrare`;}
 input.onfocus=()=>{update();results.hidden=false;input.setAttribute('aria-expanded','true');reveal();};
 input.oninput=()=>{renameExercise(ex,input.value,initialName);onNameChange(ex.nome);changed();update();results.hidden=false;input.setAttribute('aria-expanded','true');reveal();};
 input.onkeydown=event=>{if(event.key==='Escape'){results.hidden=true;input.setAttribute('aria-expanded','false');}if(event.key==='Enter'&&!results.hidden&&input.value.trim()){const first=options.find(item=>item.name.toLocaleLowerCase('it').includes(input.value.trim().toLocaleLowerCase('it')));if(first){event.preventDefault();choose(first);}}};
 const wrapper=field('Nome esercizio',input);wrapper.classList.add('exercise-name-field');wrapper.append(hint,results);wrapper.addEventListener('focusout',()=>setTimeout(()=>{if(!wrapper.contains(document.activeElement)){results.hidden=true;input.setAttribute('aria-expanded','false');}},100));return wrapper;
}
function mediaPicker(ex){
 const wrapper=el('div',{class:'media-picker'});
 const search=el('input',{type:'search',placeholder:'Cerca una GIF, es. rematore','aria-label':'Cerca una dimostrazione'});
 const list=el('div',{class:'media-results',role:'group','aria-label':'Risultati dimostrazioni'});
 const hint=el('small',{class:'muted'},'Dimostrazioni disponibili in ordine alfabetico.');
 function update(){
  const query=search.value.trim().toLocaleLowerCase('it');
  const found=exerciseOptions(media).filter(item=>`${item.name} ${item.gif}`.toLocaleLowerCase('it').includes(query));
  list.replaceChildren(...found.slice(0,6).map(item=>resultButton(item,chosen=>{ex.gifs=ex.gifs||(ex.gif?[ex.gif]:[]);if(ex.gifs.includes(chosen.gif)){toast('Questa GIF è già associata.');return;}ex.gifs.push(chosen.gif);changed();render();},'Aggiungi')));
  hint.textContent=found.length?`${found.length} ${found.length===1?'GIF disponibile':'GIF disponibili'} · ${Math.min(found.length,6)} mostrate`:'Nessuna GIF trovata.';
 }
 search.oninput=update;
 update();wrapper.append(search,hint,list);return wrapper;
}
function targetField(ex,refreshSummary){
 const input=el('textarea',{rows:2,value:ex.target||'3x10','aria-label':'Serie / target',placeholder:'Es. 3x8 rest P, 3x8/4 mezzo ROM, da 12 a 6'});
 const hint=el('small',{class:'exercise-search-hint','aria-live':'polite'});
 function explain(){const info=targetInfo(input.value);hint.textContent=info.circuit?info.count+' righe · '+info.rounds+' giri per '+info.blocks+' blocchi.':info.count+' '+(info.count===1?'riga':'righe')+' di registrazione. Il testo resta completo; recupero e tecnica seguono le indicazioni del coach.';}
 input.oninput=()=>{ex.target=input.value;changed();refreshSummary();explain();};
 const wrapper=field('Serie / target',input);wrapper.append(hint);explain();return wrapper;
}
function exCard(ex,i){
 const open=expandedCards.has(ex)?expandedCards.get(ex):window.innerWidth>760||i===0||!ex.nome?.trim();expandedCards.set(ex,open);
 const card=el('article',{class:'editor-card'+(open?'':' is-collapsed')});
 const content=el('div',{class:'editor-content',id:'editor-'+crypto.randomUUID()});content.hidden=!open;
 const summaryName=el('strong',{},ex.nome||'Nuovo esercizio'),summaryMeta=el('small',{},`${ex.target||'3x10'} · Recupero ${ex.recupero??90}s`);
 const comparison=el('section',{class:'recent-performance','aria-label':'Ultime prestazioni'});
 function refreshComparison(){
  const last=historyByName(program,ex.nome).slice(-2).reverse();
  comparison.hidden=!last.length;
  comparison.replaceChildren(...last.map((r,i)=>{
   const sets=r.serie;
   const same=sets.every(s=>s.kg===sets[0].kg && /^\d+(?:[.,]\d+)?$/.test(String(s.kg)) && /^\d+$/.test(String(s.rip)) && !s.components?.length);
   const values=same?sets[0].kg+' kg · '+sets.map(s=>s.rip).join(' / ')+' rip. · '+sets.reduce((n,s)=>n+Number(s.rip),0)+' totali':sets.map((s,j)=>'Serie '+(j+1)+' · '+setSummary(s)).join(' | ');
   return el('p',{},el('strong',{},(i?'Penultima':'Ultima')+' seduta · '+(r.data||'Data non disponibile')),el('br'),values);
  }));
 }
 refreshComparison();
 function refreshSummary(){refreshComparison();summaryName.textContent=ex.nome||'Nuovo esercizio';summaryMeta.textContent=`${ex.target||'3x10'} · Recupero ${ex.recupero??90}s`;}
 const toggle=button(open?'Riduci':'Modifica',()=>{const next=content.hidden;content.hidden=!next;expandedCards.set(ex,next);card.classList.toggle('is-collapsed',!next);refreshSummary();toggle.textContent=next?'Riduci':'Modifica';toggle.setAttribute('aria-expanded',String(next));},'editor-toggle',{'aria-expanded':String(open),'aria-controls':content.id});
 card.append(el('div',{class:'editor-head'},el('div',{class:'editor-heading'},el('div',{class:'eyebrow'},`ESERCIZIO ${i+1}`),summaryName,summaryMeta),el('div',{class:'actions'},toggle,button('↑',()=>{if(i){const a=program[day].esercizi;[a[i-1],a[i]]=[a[i],a[i-1]];changed();render();}},'quiet',{'aria-label':'Sposta esercizio su'}),button('↓',()=>{const a=program[day].esercizi;if(i<a.length-1){[a[i+1],a[i]]=[a[i],a[i+1]];changed();render();}},'quiet',{'aria-label':'Sposta esercizio giù'}),button('Duplica',()=>{const copy=clone(ex);delete copy.storico;delete copy.ultimo_peso;expandedCards.set(copy,true);program[day].esercizi.splice(i+1,0,copy);changed();render();}),button('Rimuovi',()=>{if(confirm('Rimuovere questo esercizio dal programma attivo? Lo storico sarà conservato al salvataggio.')){program[day].esercizi.splice(i,1);changed();render();}},'danger'))));
 content.append(comparison,inputField('Codice circuito (uguale per gli esercizi abbinati)',ex.circuit_id||'',v=>ex.circuit_id=v.trim()),exerciseNameField(ex,refreshSummary),el('div',{class:'grid2'},targetField(ex,refreshSummary),inputField('Recupero (secondi)',ex.recupero??90,v=>{ex.recupero=Number(v);refreshSummary();},'number')),noteField(ex));
 const details=el('details',{},el('summary',{},'Video e dimostrazioni'));if(ex.gifs?.length||ex.gif)details.append(mediaThumb(ex));details.append(inputField('Link video HTTPS',ex.video||'',v=>ex.video=v));details.append(mediaPicker(ex));(ex.gifs||(ex.gif?[ex.gif]:[])).forEach((src,j)=>details.append(el('div',{class:'row spread'},el('small',{},src),button('Rimuovi',()=>{ex.gifs=ex.gifs||(ex.gif?[ex.gif]:[]);ex.gifs.splice(j,1);delete ex.gif;changed();render();}))));content.append(details);card.append(content);return card;
}
function exportDraft(){const a=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify({client_id:id,programma:program},null,2)],{type:'application/json'})),download:`${id}-programma.json`});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function renderCoachDraftNotice(root){
 if(!previousDrafts.length)return;
 root.append(el('section',{class:'notice draft-notice','aria-label':'Bozze coach precedenti'},el('p',{},'La scheda è cambiata. La bozza precedente è conservata senza sostituire il programma attuale.'),el('div',{class:'actions'},button('Scarica bozza precedente',()=>downloadDraft({client_id:id,bozze:previousDrafts},'LR-Studio-bozze-coach.json')),button('Rimuovi bozza precedente',()=>{if(confirm('Rimuovere le bozze precedenti? Scaricale prima se vuoi conservarle.')){previousDrafts=[];persistCoachDraft();render();}},'quiet'))));
}
async function save(){
 if(saving||!workspaceLock?.check())return;
 if(!validCircuits(program)){toast('Gli esercizi con lo stesso codice circuito devono usare un target in set e lo stesso numero di blocchi.');return;}
 if(!program.length||program.some(d=>!d.titolo.trim()||!d.esercizi.length||d.esercizi.some(ex=>!ex.nome.trim()||!validTarget(ex.target)||!Number.isFinite(ex.recupero)||ex.recupero<0||ex.recupero>3600))){toast('Completa giorni, nomi e target. Il target accetta testo libero; controlla i recuperi (0–3600 s) e i limiti degli eventuali circuiti.');return;}
 if(program.some(d=>d.esercizi.some(ex=>ex.video&&!safeURL(ex.video)))){toast('Usa un link HTTPS valido per i video.');return;}
 const sentId=id,sentRows=clone(rows),sentProgram=clone(program),revision=editRevision;setSaving(true);
 try{
  await saveProgram(sentId,sentRows,sentProgram);
  if(revision!==editRevision){persistCoachDraft();toast('Salvata la copia inviata. Le modifiche successive sono ancora nella bozza. Esportala prima di riaprire.');return;}
  dirty=false;
  try{rows=await loadRows(sentId);program=normalize(rows);athletes=await listAthletes();if(previousDrafts.length)persistCoachDraft();else removeDraft(draftKey());render();toast(isDemo?'Programma salvato nella demo.':'Programma salvato.');}
  catch{const root=$('#content');root.replaceChildren(el('section',{class:'panel empty'},el('h2',{},'Programma salvato'),el('p',{},'Il salvataggio è riuscito, ma la verifica della scheda è stata interrotta. Riaprila prima di altre modifiche.'),el('div',{class:'actions'},button('Riprova verifica',()=>open(sentId),'primary'),button('Esporta copia',exportDraft))));}
 }catch(e){error(e);}
 finally{setSaving(false);}
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});init();




