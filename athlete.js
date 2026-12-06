import {whatsappURL} from './portal-contact.js?v=20261115.1';
import {makePortal,glyph} from './portal.js?v=20261115.1';
import {mediaThumb} from './media.js?v=20261115.1';
import {identity,isDemo,loadRows,saveWorkout,logout,measurements,saveMeasurements,massage,config} from './data.js?v=20261115.1';
import {normalize,makeDraft,recordDay,workoutIsStored,clone,safeURL,targetInfo,exerciseHistory,validateSet,remainingDraft,targetLabel,shouldRest,groupNames,syncGroup,setSummary,prepareLog,setReady,autoSeries,confirmSet} from './core.js?v=revision-20261206';
import {activities,daysWithActivity,measurementTrend,weeklyTraining,strengthChanges} from './insights.js?v=20261115.1';
import {$,el,button,toast,error,field,hero} from './ui.js?v=20261115.1';
import {readDraft,writeDraft,cachedProgram,recoverDraft,recoveryTarget,prescription,hasLog,downloadDraft} from './drafts.js?v=20261115.1';
import {acquireDraftLock} from './draft-lock.js?v=20261115.1';
import {createRestSound,recoverySeconds} from './rest-tools.js?v=20261201.1';
const restSound=createRestSound();
let restPreferences={},soundEnabled=true,activeRestKey='',audioWarningShown=false;
const restKey=ex=>JSON.stringify([program[day]?.titolo,ex.nome,ex.target]);
const restDuration=ex=>restPreferences[restKey(ex)]??ex.recupero??90;
let workspaceLock;
let user,rows,program,draft,day=0,view='home',busy=false,restEnd=0,sessionStart=0,workoutOpen=false;
let recoveryItems=[],recoveryMessage='',storageWarning=false,refreshRequired=false;
const key=()=>`lr-v2-draft-${isDemo?'demo':user.id}`;
function snapshot(){return {version:3,source:rows.map(r=>r.dati_scheda),titles:rows.map(r=>r.titolo_sessione),program,draft,sessionStart,selectedDay:day,workoutOpen,recoveryItems,recoveryMessage,restPreferences,soundEnabled};}
function store(){if(!user||!program||!workspaceLock?.check())return;try{storageWarning=!writeDraft(key(),snapshot());}catch{storageWarning=true;}if(storageWarning){toast('La bozza non può essere conservata alla chiusura. Scaricala prima di uscire.');const report=$('#error');report.className='error';report.replaceChildren(el('p',{},'La memoria del dispositivo non è disponibile. Scarica la bozza prima di chiudere.'),button('Scarica bozza',()=>downloadDraft(snapshot())));}}
function applyUpdatedRows(nextRows){
 const next=normalize(nextRows),selectedTitle=program[day]?.titolo;
 const recovered=recoverDraft(program,draft,next);
 if(prescription(program)!==prescription(next))recoveryMessage=`Scheda aggiornata dal coach. ${recovered.recovered} esercizi recuperati; controlla la bozza prima di continuare.`;
 recoveryItems.push(...recovered.items);draft=recovered.draft;program=next;rows=nextRows;
 const selected=program.findIndex(value=>value.titolo===selectedTitle);day=selected>=0?selected:0;
 store();
}
$('#logout').onclick=()=>logout();
function showLockedWorkspace(){
 $('.bottom-nav').hidden=true;
 $('#content').className='';$('#content').replaceChildren(el('section',{class:'panel'},el('h2',{},'Allenamento già aperto'),el('p',{},'La tua bozza è aperta in un’altra scheda. Continua lì oppure chiudila e premi Riprova.'),button('Riprova',()=>location.reload(),'primary'),...(draft&&program?[button('Scarica questa bozza',()=>downloadDraft(snapshot()))]:[])));
}
$('#demoNotice').hidden=!isDemo;
function navigate(next){view=next;if(view==='training'){workoutOpen=false;store();}render().catch(error);window.scrollTo(0,0);}
const portal=makePortal({root:()=>$('#content'),user:()=>user,program:()=>program,draft:()=>draft,navigate,refresh:()=>render().catch(error),openDay:index=>{day=index;view='training';workoutOpen=true;store();renderTrainingOnly();window.scrollTo(0,0);}});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
async function init(){try{
 user=await identity();workspaceLock=await acquireDraftLock(isDemo?'athlete-demo':'athlete-'+user.id,showLockedWorkspace);if(!workspaceLock.held){showLockedWorkspace();return;}rows=await loadRows(user.app_metadata.client_id);program=normalize(rows);draft=makeDraft(program);
 const c=readDraft(key());if(c){
  soundEnabled=c.soundEnabled!==false;
  restPreferences=Object.fromEntries(Object.entries(c.restPreferences||{}).filter(([,v])=>recoverySeconds(v)!==null).map(([k,v])=>[k,recoverySeconds(v)]));
  recoveryItems=Array.isArray(c.recoveryItems)?c.recoveryItems:[];recoveryMessage=c.recoveryMessage||'';
  recoveryItems.push(...(c.damagedCopies||[]).map(damagedRaw=>({reason:'Copia precedente non leggibile',damagedRaw})));
  try{
   if(c.damagedRaw)throw Error();
   const previous=cachedProgram(c,program),recovered=recoverDraft(previous,c.draft,program);
   draft=recovered.draft;recoveryItems.push(...recovered.items);
   if(prescription(previous)!==prescription(program))recoveryMessage=`Scheda aggiornata dal coach. ${recovered.recovered} esercizi recuperati; controlla la bozza prima di continuare.`;
   const title=previous[c.selectedDay||0]?.titolo,selected=program.findIndex(value=>value.titolo===title);
   day=selected>=0?selected:0;sessionStart=c.sessionStart||0;workoutOpen=!!c.workoutOpen;
  }catch{recoveryItems.push({reason:'Bozza precedente non leggibile',damagedRaw:c.damagedRaw||JSON.stringify(c)});recoveryMessage='La bozza precedente è conservata e scaricabile. La scheda attuale è disponibile.';}
 }
 if(workoutOpen)view='training';store();$('.bottom-nav').hidden=false;await render();
 }catch(e){$('#content').replaceChildren();error(e);}}
function updateProgress(){draft[day]?.forEach((log,i)=>autoSeries(program[day].esercizi[i],log));document.querySelectorAll('#content input,#content textarea,#content select,#content button,.bottom-nav button').forEach(n=>n.disabled=busy);const all=draft[day]?.flatMap(e=>e.serie)||[],done=all.filter(s=>s.check).length;const p=$('#progress');if(p)p.value=all.length?done/all.length:0;const label=$('#progressLabel');if(label)label.textContent=`${done} di ${all.length} serie completate`;for(const id of ['#saveWorkout','#saveWorkoutDock']){const saveButton=$(id);if(saveButton){saveButton.disabled=busy||done===0;saveButton.textContent=busy?'Salvataggio…':'Concludi e salva';}}const dock=$('#workoutSaveDock');if(dock){dock.hidden=done===0;const count=$('#dockProgress');if(count)count.textContent=`${done}/${all.length} serie`;document.body.classList.toggle('workout-save-visible',done>0);}else document.body.classList.remove('workout-save-visible');const start=$('#startWorkout');if(start&&sessionStart){start.textContent='In corso';start.disabled=true;}}
function scheduleRestSound(){if(soundEnabled&&restEnd)restSound.schedule(restEnd).then(ok=>{if(!ok&&!audioWarningShown&&soundEnabled&&restEnd){audioWarningShown=true;toast('Audio non disponibile. Premi Prova suono nelle opzioni timer.');}});else restSound.cancel();}
function stopRest(){restSound.cancel();restEnd=0;activeRestKey='';$('#rest').hidden=true;}
function rest(seconds,owner=''){stopRest();const duration=recoverySeconds(seconds)??90;if(duration===0)return;activeRestKey=owner;restEnd=Date.now()+duration*1000;$('#rest').hidden=false;scheduleRestSound();tick();}
$('#stopRest').onclick=stopRest;
$('#editRest').onclick=()=>{
 const input=el('input',{type:'number',min:0,max:3600,step:1,inputmode:'numeric',value:Math.max(0,Math.ceil((restEnd-Date.now())/1000))});
 const dialog=el('dialog',{class:'new-program-dialog','aria-label':'Modifica recupero in corso'});
 const form=el('form',{},el('h2',{},'Modifica recupero'),field('Tempo rimanente (secondi)',input),el('p',{},'Il nuovo conto alla rovescia parte quando premi Applica.'),el('div',{class:'actions'},button('Annulla',()=>dialog.close()),el('button',{type:'submit',class:'primary'},'Applica')));
 form.onsubmit=event=>{event.preventDefault();const seconds=recoverySeconds(input.value);if(seconds===null){input.setCustomValidity('Inserisci secondi interi tra 0 e 3600.');input.reportValidity();return;}rest(seconds,activeRestKey);dialog.close();};input.oninput=()=>input.setCustomValidity('');
 dialog.append(form);dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();input.focus();
};
function timerOptions(){
 const toggle=button(soundEnabled?'Suono attivo':'Suono disattivato',()=>{soundEnabled=!soundEnabled;toggle.textContent=soundEnabled?'Suono attivo':'Suono disattivato';toggle.setAttribute('aria-pressed',String(soundEnabled));store();scheduleRestSound();},'quiet',{'aria-pressed':String(soundEnabled),'aria-label':'Suono fine recupero'});
 return el('details',{class:'timer-options'},el('summary',{},'Timer e suono'),el('div',{class:'actions'},toggle,button('Prova suono',async()=>{if(!await restSound.preview())toast('Il browser non consente l’audio. Riprova dopo aver toccato la pagina.');})),el('p',{class:'muted'},'Il segnale usa l’uscita audio del telefono, comprese le cuffie collegate. Controlla il volume con Prova suono. A schermo bloccato il telefono può sospendere l’audio del browser.'));
}
function personalRest(ex,card){
 const input=el('input',{type:'number',min:0,max:3600,step:1,inputmode:'numeric',value:restDuration(ex)});
 const updateLabel=()=>{card.querySelector('.prescription').textContent=`${ex.target||'3x10'} · Recupero ${restDuration(ex)} s${Object.hasOwn(restPreferences,restKey(ex))?' (personale)':''}`;};
 input.onchange=()=>{const seconds=recoverySeconds(input.value);if(seconds===null){toast('Usa secondi interi tra 0 e 3600.');input.value=restDuration(ex);return;}restPreferences[restKey(ex)]=seconds;store();updateLabel();};
 return el('details',{class:'personal-rest'},el('summary',{},'Modifica recupero'),field('Recupero personale per '+ex.nome+' (secondi)',input),el('p',{class:'muted'},`Coach: ${ex.recupero??90} s. Vale dai prossimi recuperi; la scheda del coach resta invariata.`),button('Usa recupero coach',()=>{delete restPreferences[restKey(ex)];input.value=restDuration(ex);store();updateLabel();}));
}
function tick(){if(restEnd){const left=Math.max(0,Math.ceil((restEnd-Date.now())/1000));$('#restTime').textContent=`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;if(!left){restEnd=0;$('#rest').hidden=true;toast('Recupero terminato. Pronto per la prossima serie.');}}const clock=$('#clock');if(clock){const sec=sessionStart?Math.floor((Date.now()-sessionStart)/1000):0;clock.textContent=`${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;}}
setInterval(tick,1000);
async function render(){if(!workspaceLock?.check()){showLockedWorkspace();return;}document.body.classList.remove('workout-save-visible');document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view===view?'page':'false'));$('#content').className='';$('#content').replaceChildren();document.body.dataset.portalView=view==='training'?(workoutOpen?'workout':'plan'):view;if(view==='home')await portal.home();if(view==='training')renderTraining();if(view==='progress')await portal.progress();if(view==='checkin')await portal.checkin();if(view==='messages')await portal.messages();if(view==='recovery')await renderRecovery();}
function renderTraining(){
 if(!workoutOpen){portal.plan();return;}
 const root=$('#content');
 renderDraftNotice(root);
 if(!program.length){root.append(el('div',{class:'panel empty'},'La tua scheda è in preparazione. Contatta il coach.'));return;}
 const title=String(program[day].titolo||'').replace(/^\s*[A-Z]\s*[·–-]\s*/i,'').trim();
 const switcher=el('select',{'aria-label':'Cambia giorno'},...program.map((session,index)=>el('option',{value:index},'Giorno '+dayLetter(index))));switcher.value=String(day);
 switcher.onchange=()=>{day=Number(switcher.value);store();renderTrainingOnly();};
 root.append(el('div',{class:'workout-intro'},
  el('div',{},button('← Tutti i giorni',()=>{workoutOpen=false;store();renderTrainingOnly();},'quiet workout-back'),el('h1',{},'Giorno '+dayLetter(day)),title?el('p',{class:'workout-subtitle'},title):null),
  program.length>1?field('Cambia giorno',switcher):null));
 const exercises=el('section',{'aria-label':'Esercizi'});program[day].esercizi.forEach((ex,i)=>exercises.append(exercise(ex,i)));
 const aside=el('aside',{class:'side','aria-label':'Controlli sessione'},el('div',{class:'session-strip'},el('div',{class:'session-time'},el('small',{},'Durata'),el('div',{class:'row'},el('span',{id:'clock',class:'stat'},'00:00'),button(sessionStart?'In corso':'Avvia',()=>{if(!sessionStart){sessionStart=Date.now();store();renderTrainingOnly();}},'',{id:'startWorkout'}),...(sessionStart?[button('Ferma timer',()=>{sessionStart=0;stopRest();$('#rest').hidden=true;store();renderTrainingOnly();toast('Timer fermato. Bozza conservata.');},'quiet',{id:'stopWorkoutTimer'})]:[]))),el('div',{class:'session-progress'},el('p',{id:'progressLabel',class:'muted'}),el('progress',{id:'progress',max:1,value:0,'aria-label':'Serie completate'})),button('Concludi e salva',save,'primary',{id:'saveWorkout',disabled:''})));
 root.append(timerOptions());
 root.append(el('p',{class:'p-session-quote'},'Concentrati sulla prossima serie. Il percorso si costruisce così.'));
 root.append(el('div',{class:'workout-layout'},exercises,aside),el('div',{id:'workoutSaveDock',class:'workout-save-dock',hidden:''},el('span',{id:'dockProgress'},'0 serie'),button('Concludi e salva',save,'primary',{id:'saveWorkoutDock'})));updateProgress();tick();
}
function renderTrainingOnly(){if(!workspaceLock?.check()){showLockedWorkspace();return;} document.body.classList.remove('workout-save-visible');document.body.dataset.portalView=workoutOpen?'workout':'plan';document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view==='training'?'page':'false'));$('#content').replaceChildren();renderTraining(); }
function exercise(ex,index){const log=draft[day][index],target=targetInfo(ex.target);if(target.circuit&&log.serie.length<target.count){while(log.serie.length<target.count)log.serie.push({kg:'',rip:'',check:false});store();toast('Circuito aggiornato: controlla i dati precedenti. Le righe mancanti sono state aggiunte senza cancellare la bozza.');}const card=el('article',{class:'exercise'});card.append(el('div',{class:'exercise-head'},mediaThumb(ex),el('div',{class:'exercise-heading'},el('div',{class:'exercise-number'},'ESERCIZIO '+String(index+1).padStart(2,'0')),el('h3',{},ex.nome||'Esercizio'),el('div',{class:'prescription'},`${String(ex.target||'3x10')} · Recupero ${restDuration(ex)} s${Object.hasOwn(restPreferences,restKey(ex))?' (personale)':''}`))));const body=el('div',{class:'exercise-body'});if(target.circuit){const members=program[day].esercizi.filter(e=>ex.circuit_id?e.circuit_id===ex.circuit_id:e===ex);body.append(el('p',{class:'coach-note'},(ex.circuit_id?'Circuito '+ex.circuit_id+' · ':'')+members.map(e=>e.nome).join(' → ')+'. Ripeti il giro senza pausa. Recupero solo tra i blocchi.'));}const last=exerciseHistory(ex).at(-1);if(last?.serie?.length)body.append(el('p',{class:'previous-sets'},'Ultima volta · '+last.serie.map(setSummary).join('  /  ')));else if(ex.ultimo_peso)body.append(el('p',{class:'previous-sets'},`Ultimo carico · ${ex.ultimo_peso} kg`));if(ex.note_coach)body.append(el('div',{class:'coach-note'},ex.note_coach));{
 prepareLog(ex,log);
 const names=groupNames(ex),parts=names.length?names:[ex.nome],weights=el('div',{class:'shared-weights'}),rounds=el('div',{class:'compact-rounds'}),slots=[];
 const update=()=>{log.serie.forEach((s,i)=>{slots[i]?.classList.toggle('done',!!s.check);const b=slots[i]?.querySelector('.set-confirm');if(b){b.textContent=s.check?'✓':'○';b.setAttribute('aria-pressed',String(!!s.check));}});store();updateProgress();};
 const values=log.serie.map(s=>String(s.kg??'')),unique=[...new Set(values)];
 const weight=el('input',{value:unique.length===1?unique[0]:'',inputmode:'text',placeholder:unique.length>1?'Vari':'Testo libero','aria-label':names.length?'Pesi: '+names.join(' / '):ex.nome+', peso per tutte le serie'});
 weight.oninput=()=>{log.groupWeightText=weight.value;log.serie.forEach(s=>{s.check=false;s.kg=weight.value;s.freeText=true;delete s.components;});update();};
 weights.append(field('Kg',weight));
 if(unique.length>1)weights.append(el('small',{class:'muted'},'I valori diversi della bozza sono conservati. Scrivi qui solo per uniformarli.'));
 const drawRound=(s,i)=>{
  const box=el('div',{class:'compact-round'+(s.check?' done':'')}),fields=el('div',{class:'compact-reps'});
  slots.push(box);
  const input=el('input',{value:s.rip??'',inputmode:'text',placeholder:'Testo libero','aria-label':(names.length?names.join(' / '):ex.nome)+', serie '+(i+1)+', ripetizioni'});
  input.oninput=()=>{s.check=false;s.rip=input.value;s.freeText=true;delete s.components;delete s.groupRepText;update();};fields.append(field(target.weightOnly?'Target':'Ripetizioni',input));
  const done=button(s.check?'✓':'○',()=>{const invalid=confirmSet(s,target);if(invalid){toast(invalid.message);return;}if(s.check&&!sessionStart)sessionStart=Date.now();update();if(s.check&&shouldRest(program,draft,day,index,i))rest(restDuration(ex),restKey(ex));},'set-confirm',{'aria-label':'Conferma serie '+(i+1)+' di '+ex.nome,'aria-pressed':String(!!s.check)});box.append(fields,done);rounds.append(box);
 };
 log.serie.forEach(drawRound);body.append(...(names.length?[el('small',{class:'paired-order'},names.join(' / '))]:[]),el('div',{class:'classic-entry'},weights,rounds));
 body.append(el('div',{class:'exercise-tools'},button('+ Aggiungi serie',()=>{const previous=log.serie.at(-1),s={kg:previous?.kg??'',rip:'',check:false,freeText:true};log.serie.push(s);drawRound(s,log.serie.length-1);update();}),button('Ripeti ultimi carichi',()=>{const previous=exerciseHistory(ex).at(-1)?.serie?.at(-1);if(!previous)return;delete log.groupWeightText;log.serie.forEach(s=>{s.check=false;s.kg=previous.kg??'';s.freeText=true;delete s.components;});update();renderTrainingOnly();}),button('Avvia recupero',()=>rest(restDuration(ex),restKey(ex)))));
}
body.append(personalRest(ex,card));const details=el('details',{},el('summary',{},'Storico e note'));const url=safeURL(ex.video);if(url)details.append(el('p',{},el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},'Apri video tecnica ↗')));if(exerciseHistory(ex).length){[...exerciseHistory(ex)].reverse().slice(0,5).forEach(r=>details.append(el('p',{class:'muted'},`${r.data} · ${r.serie.map(setSummary).join(' / ')}`)));}else details.append(el('p',{class:'muted'},'Il tuo storico inizierà qui.'));const notes=el('textarea',{rows:2,placeholder:'Come ti sei sentito?',value:log.note});notes.oninput=()=>{log.note=notes.value;store();};details.append(field('Note personali',notes));body.append(details);card.append(body);return card;}
function pendingSets(){
 return draft[day].flatMap((log,exercise)=>log.serie.flatMap((s,series)=>{
  const filled=String(s.rip??'').trim() || (targetInfo(program[day].esercizi[exercise].target).weightOnly && String(s.kg??'').trim());
  return !s.check && filled?[{exercise,series}]:[];
 }));
}
function reviewPartial(pending,completed){
 return new Promise(resolve=>{
  const dialog=el('dialog',{'aria-label':'Controlla le serie'});
  const first=pending[0];
  const count=pending.length;
  dialog.append(el('h2',{},'Controlla le serie'),el('p',{},completed+' pronte per il registro · '+count+' da confermare.'),el('p',{},'Le serie compilate senza conferma restano in bozza.'),button('Rivedi '+(count===1?'la serie':'le '+count+' serie'),()=>dialog.close('review'),'primary'),button('Salva solo le confermate',()=>dialog.close('save')));
  dialog.addEventListener('close',()=>{
   dialog.remove();
   if(dialog.returnValue==='review')document.querySelectorAll('article.exercise')[first.exercise]?.querySelectorAll('.set-confirm')[first.series]?.focus();
   resolve(dialog.returnValue==='save');
  },{once:true});
  document.body.append(dialog);dialog.showModal();
 });
}
async function save(){
 if(busy)return;
 const completed=draft[day].flatMap(ex=>ex.serie).filter(set=>set.check).length;
 if(!completed){toast('Conferma almeno una serie con il cerchietto prima di salvare.');return;}
 for(const [i,log] of draft[day].entries())for(const [j,set] of log.serie.entries())if(set.check){const invalid=validateSet(set,targetInfo(program[day].esercizi[i].target));if(invalid){toast(invalid.message);document.querySelectorAll('article.exercise')[i]?.querySelectorAll('.compact-round')[j]?.querySelectorAll('input')[invalid.field==='kg'?0:1]?.focus();return;}}
 const pending=pendingSets();
 if(pending.length && !await reviewPartial(pending,completed))return;
 if(busy||!workspaceLock?.check())return;
 busy=true;updateProgress();
 try{
  const latest=await loadRows(user.app_metadata.client_id);
  if(prescription(normalize(latest))!==prescription(program)){applyUpdatedRows(latest);renderTrainingOnly();toast('Il coach ha aggiornato la scheda. Controlla la bozza recuperata e salva di nuovo.');return;}
  rows=latest;program=normalize(rows);
  const savedDay=day;
  const updated=recordDay(program,draft,day,new Date().toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'}));
  store(); // Mantiene gli identificativi per riconoscere un invio gia acquisito.
  if(!workoutIsStored(program,draft[savedDay])){
   let requestError;
   try{await saveWorkout(rows,updated);}catch(e){requestError=e;}
   let verified;
   try{verified=await loadRows(user.app_metadata.client_id);}catch{
    if(requestError?.code==='program_changed')throw requestError;
    throw Error('Salvataggio da verificare. Riprova da questa scheda: le serie restano nella bozza.');
   }
   if(!workoutIsStored(normalize(verified),draft[savedDay])){
    if(requestError)throw requestError;
    throw Error('Le serie non risultano ancora nel registro. Riprova da questa scheda.');
   }
   rows=verified;
  }
  draft=remainingDraft(updated,draft,savedDay);program=updated;applyUpdatedRows(rows);sessionStart=0;stopRest();store();
  refreshRequired=false;$('#error').replaceChildren();
  renderTrainingOnly();
  showSuccess(completed);
 }catch(e){if(e.code==='program_changed'){refreshRequired=true;renderTrainingOnly();}error(e);}finally{busy=false;updateProgress();}
}
function renderDraftNotice(root){
 if(!recoveryMessage&&!recoveryItems.length&&!storageWarning&&!refreshRequired)return;
 const box=el('section',{class:'notice draft-notice','aria-label':'Bozza allenamento'},el('p',{},storageWarning?'La memoria del dispositivo non è disponibile: scarica la bozza prima di chiudere.':refreshRequired?'La scheda è cambiata durante il salvataggio. Le tue serie sono conservate.':recoveryMessage||'Hai serie precedenti da controllare.'),el('small',{},recoveryItems.length?`${recoveryItems.length} esercizi o bozze da controllare.`:'Bozza conservata su questo dispositivo.'));
 box.append(el('div',{class:'actions'},button('Scarica bozza',()=>downloadDraft(snapshot())),...(recoveryItems.length?[button('Controlla bozza',showDraftRecovery)]:[]),...(refreshRequired?[button('Aggiorna e recupera',async()=>{try{applyUpdatedRows(await loadRows(user.app_metadata.client_id));refreshRequired=false;$('#error').replaceChildren();renderTrainingOnly();}catch(e){error(e);}})]:[]),...(!recoveryItems.length&&!refreshRequired&&!storageWarning?[button('Ho controllato',()=>{recoveryMessage='';store();renderTrainingOnly();})]:[])));
 root.append(box);
}
function showDraftRecovery(){
 const dialog=el('dialog',{'aria-label':'Recupero bozza',class:'new-program-dialog'},el('h2',{},'Serie da controllare'),el('p',{},'Le serie compatibili sono già nella scheda. Queste richiedono un controllo: puoi scaricarle senza perderle.'));
 recoveryItems.forEach((item,index)=>{
  const panel=el('section',{class:'panel'},el('h3',{},item.exercise||'Bozza precedente'),el('p',{},[item.day,item.target,item.reason].filter(Boolean).join(' · ')));
  if(item.log){panel.append(el('p',{},item.log.serie.map(s=>`${s.kg||'—'} kg × ${s.rip||'—'}${s.check?' ✓':''}`).join(' / ')));if(item.log.note)panel.append(el('p',{},item.log.note));}
  const target=recoveryTarget(program,item);
  if(target&&!hasLog(draft[target.day][target.exercise]))panel.append(button('Recupera serie in questo esercizio',()=>{
   draft[target.day][target.exercise]={...clone(item.log),sessionId:item.log.sessionId||draft[target.day][target.exercise].sessionId};recoveryItems.splice(index,1);recoveryMessage='Serie recuperate. Controllale prima di salvare.';store();dialog.close();renderTrainingOnly();
  }));
  dialog.append(panel);
 });
 dialog.append(el('div',{class:'actions'},button('Scarica bozza completa',()=>downloadDraft(snapshot())),button('Chiudi',()=>dialog.close()),button('Rimuovi bozza precedente',()=>{if(confirm('Rimuovere le serie da controllare? Prima scaricale se vuoi conservarle.')){recoveryItems=[];recoveryMessage='';store();dialog.close();renderTrainingOnly();}},'danger')));
 dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}
function measureSparkline(rows,key,label,unit){
 const points=(rows||[]).map(row=>({date:row.created_at,value:Number(String(row[key]||'').replace(',','.'))})).filter(item=>Number.isFinite(item.value)&&item.value>0).slice(0,8).reverse();
 if(points.length<2)return el('span',{class:'sparkline-empty'},'Il grafico appare dopo due misure.');
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 200 72');svg.setAttribute('role','img');svg.setAttribute('aria-label',`${label}: da ${points[0].value} a ${points.at(-1).value} ${unit} in ${points.length} rilevazioni`);svg.classList.add('measure-sparkline');
 const low=Math.min(...points.map(item=>item.value)),high=Math.max(...points.map(item=>item.value)),span=Math.max(high-low,1);
 const coordinates=points.map((item,index)=>[8+184*index/(points.length-1),60-46*(item.value-low)/span]);
 const line=document.createElementNS(ns,'polyline');line.setAttribute('points',coordinates.map(([x,y])=>`${x},${y}`).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width','3');line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round');svg.append(line);
 for(const [x,y] of [coordinates[0],coordinates.at(-1)]){const circle=document.createElementNS(ns,'circle');circle.setAttribute('cx',x);circle.setAttribute('cy',y);circle.setAttribute('r','4');circle.setAttribute('fill','currentColor');svg.append(circle);}
 const dateLabel=value=>{const date=new Date(value);return Number.isNaN(date.getTime())?'—':date.toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'});};
 return el('div',{class:'sparkline-wrap'},svg,el('div',{class:'sparkline-dates'},el('span',{},dateLabel(points[0].date)),el('span',{},dateLabel(points.at(-1).date))));
}
async function renderProgress(){
 const root=$('#content');root.append(hero('IL TUO PERCORSO','Progressi','Allenamenti e misure registrate.'));
 const id=user.app_metadata.client_id;
 const data=await measurements(id);if(view!=='progress')return;
 const log=activities(program),days=daysWithActivity(program);
 root.append(el('div',{class:'progress-stats'},
  el('div',{class:'progress-stat'},el('small',{},'GIORNI REGISTRATI'),el('strong',{},String(days)),el('span',{},'nello storico disponibile')),
  el('div',{class:'progress-stat'},el('small',{},'ULTIMA ATTIVITÀ'),el('strong',{},log[0]?.date||'—'),el('span',{},log[0]?.exercise||'Nessuna serie registrata'))));
 const weeks=weeklyTraining(program),maxWeek=Math.max(1,...weeks.map(item=>item.count));
 const rhythm=el('section',{class:'panel rhythm-panel'},el('div',{class:'row spread'},el('h2',{},'Continuità'),el('small',{},'Ultime 6 settimane')));
 rhythm.append(el('div',{class:'week-chart'},...weeks.map(item=>el('div',{class:'week-column','aria-label':`Settimana del ${item.label}: ${item.count} ${item.count===1?'allenamento':'allenamenti'}`},el('strong',{},String(item.count)),el('div',{class:'week-track'},el('span',{style:`height:${Math.max(item.count?16:3,Math.round(item.count/maxWeek*100))}%`})),el('small',{},item.label)))));
 root.append(rhythm);
 const strength=strengthChanges(program).slice(0,3),strengthPanel=el('section',{class:'panel strength-panel'},el('h2',{},'Carichi nel tempo'));
 if(!strength.length)strengthPanel.append(el('p',{class:'muted'},'Dopo due allenamenti dello stesso esercizio vedrai qui come cambia il carico.'));
 for(const item of strength){const format=value=>new Intl.NumberFormat('it-IT',{maximumFractionDigits:1}).format(value);strengthPanel.append(el('div',{class:'strength-row'},el('div',{},el('strong',{},item.exercise),el('small',{},item.date+' · massimo per serie')),el('div',{class:'strength-values'},el('strong',{},format(item.current)+' kg'),el('small',{},`${item.difference>0?'+':''}${format(item.difference)} kg dal ${item.previousDate}`))));}
 root.append(strengthPanel);
 const recent=el('section',{class:'panel activity-panel'},el('h2',{},'Ultime serie'));
 if(!log.length)recent.append(el('p',{class:'muted'},'Il tuo storico apparirà qui dopo il primo allenamento salvato.'));
 for(const item of log.slice(0,5))recent.append(el('div',{class:'activity-row'},
  el('div',{},el('strong',{},item.exercise),el('small',{},item.date+' · '+item.sets+' '+(item.sets===1?'serie':'serie'))),
  el('span',{},item.series.map(setSummary).join(' / '))));
 const measures=el('section',{class:'panel'},el('h2',{},'Misure'));
 const grid=el('div',{class:'grid2'});
 for(const [key,unit] of [['peso','kg'],['vita','cm']]){
  const trend=measurementTrend(data,key);
  const current=data.find(row=>row[key])?.[key];
  const previousDate=trend?.previousDate?new Date(trend.previousDate).toLocaleDateString('it-IT'):'—';
  const detail=trend?((trend.difference>0?'+':'')+trend.difference.toFixed(1)+' '+unit+' dal '+previousDate):'Nessun confronto disponibile';
  grid.append(el('div',{class:'metric'},el('small',{},key==='peso'?'Peso':'Vita'),el('strong',{},current?current+' '+unit:'—'),el('span',{class:'metric-trend'},detail),measureSparkline(data,key,key==='peso'?'Peso':'Vita',unit)));
 }
 measures.append(grid);
 const history=el('details',{class:'measure-history'},el('summary',{},'Vedi le ultime misurazioni'));
 data.slice(0,8).forEach(m=>history.append(el('p',{class:'muted'},new Date(m.created_at).toLocaleDateString('it-IT')+' · Peso '+(m.peso||'—')+' kg · Vita '+(m.vita||'—')+' cm')));
 if(!data.length)history.append(el('p',{},'Nessuna misurazione registrata.'));
 measures.append(history);
 const form=el('form',{},el('h3',{},'Aggiungi una misurazione'));const inputs={};const fields=el('div',{class:'grid2'});
 for(const key of ['peso','petto','spalle','braccio','vita','fianchi','quadricipiti','polpacci']){
  inputs[key]=el('input',{type:'number',step:'0.1',min:'0.1',max:key==='peso'?'500':'300',inputmode:'decimal'});
  fields.append(field(key.charAt(0).toUpperCase()+key.slice(1)+(key==='peso'?' (kg)':' (cm)'),inputs[key]));
 }
 const submit=el('button',{type:'submit',class:'primary',style:'margin-top:20px'},'Salva misurazione');form.append(fields,submit);
 form.onsubmit=async event=>{event.preventDefault();const values=Object.fromEntries(Object.entries(inputs).filter(([,node])=>node.value).map(([key,node])=>[key,node.value]));if(!Object.keys(values).length){toast('Inserisci almeno una misura.');return;}if(!form.reportValidity())return;submit.disabled=true;try{await saveMeasurements(id,values);toast(isDemo?'Misurazione salvata nella demo.':'Misurazione salvata.');await render();}catch(err){error(err);}finally{submit.disabled=false;}};
 measures.append(el('details',{class:'measure-form'},el('summary',{},'+ Aggiungi una misurazione'),form));root.append(measures,recent,el('section',{class:'panel account-panel'},el('h2',{},'Accesso'),el('p',{class:'muted'},'Puoi aggiornare il tuo PIN o la password quando sei dentro lo studio.'),el('a',{href:'reset.html'},'Cambia PIN o password →')));
}
async function renderRecovery(){const root=$('#content');root.append(hero('STUDIO','Massaggi e recupero','Pacchetto attivo e prenotazioni.'));const data=await massage(user.app_metadata.client_id);if(view!=='recovery')return;root.append(el('div',{class:'panel'},el('div',{class:'eyebrow'},'MASSAGGIO SPORTIVO'),el('h2',{},data[0]?.nome_pacchetto||'Il tuo recupero'),el('p',{class:'stat'},data[0]?`${data[0].sedute_rimaste} sedute disponibili`:'Nessun pacchetto attivo'),el('p',{class:'muted'},'Per prenotare una seduta o scegliere un percorso, contatta Luigi.')));root.append(el('a',{href:whatsappURL('Ciao Luigi, vorrei prenotare una seduta di massaggio sportivo.'),target:'_blank',rel:'noopener noreferrer'},'Prenota una seduta su WhatsApp →'));}
$('#plates').onclick=()=>$('#platesDialog').showModal();$('#closePlates').onclick=()=>$('#platesDialog').close();$('#calculate').onclick=()=>{let remaining=(Number($('#total').value)-Number($('#bar').value))/2;if(!Number.isFinite(remaining)||remaining<0){$('#plateResult').textContent='Il totale deve essere almeno pari al peso del bilanciere.';return;}const result=[];for(const size of [25,20,15,10,5,2.5,1.25]){const count=Math.floor((remaining+0.00001)/size);if(count){result.push(`${count} × ${size} kg`);remaining-=count*size;}}$('#plateResult').textContent=(result.length?result.join(' + '):'Nessun disco')+(remaining>0.001?` · Restano ${remaining.toFixed(2)} kg per lato: servono dischi più piccoli.`:' per lato.');};
window.addEventListener('beforeunload',()=>{if(user&&draft)store();});init();

function dayLetter(index){return index<26?String.fromCharCode(65+index):String(index+1);}
function dayHasDraft(index){
  return draft[index]?.some(ex => ex.note?.trim() || ex.serie.some(set => set.check || set.kg?.trim() || set.rip?.trim())) || false;
}
function renderHome(){
  const root=$('#content');root.replaceChildren();
  const name=isDemo?'':String(user.user_metadata?.full_name||user.user_metadata?.name||'').trim().slice(0,60);
  root.append(el('section',{class:'welcome'},
    el('div',{class:'eyebrow'},'LR STUDIO · IL TUO PROGRAMMA'),
    el('h1',{},name?'Bentornato, '+name+'.':'Bentornato.',el('span',{},'Cosa alleniamo oggi?'))));
  renderDraftNotice(root);
  if(!program.length){root.append(el('div',{class:'panel empty'},'Il coach sta preparando il tuo programma.'));return;}
  const grid=el('div',{class:'day-grid','aria-label':'Giorni di allenamento'});
  program.forEach((session,index)=>{
    const letter=dayLetter(index),pending=dayHasDraft(index),count=session.esercizi.length;
    const preview=session.esercizi[0]?.nome||'';
    const coachTitle=String(session.titolo||'').replace(/^\s*[A-Z]\s*[·–-]\s*/i,'').trim();
    const description=[coachTitle && !/^giorno\s+[a-z0-9]+$/i.test(coachTitle)?coachTitle:'',`${count} ${count===1?'esercizio':'esercizi'}`].filter(Boolean).join(' · ');
    const card=button('',()=>{day=index;workoutOpen=true;store();renderTrainingOnly();},'day-card'+(pending?' day-card-pending':''),{'aria-label':`${pending?'Riprendi':'Apri'} Giorno ${letter}`});
    card.append(
      el('span',{class:'day-mark','aria-hidden':'true'},letter),
      el('span',{class:'day-copy'},
        el('span',{class:'day-overline'},pending?'SESSIONE IN CORSO':'ALLENAMENTO'),
        el('strong',{},'Giorno '+letter),
        el('small',{},description),
        preview?el('span',{class:'day-preview'},preview):null),
      el('span',{class:'day-action','aria-hidden':'true'},pending?'Riprendi ↗':'Apri ↗')
    );
    grid.append(card);
  });
  root.append(grid);
  const pending=program.map((_,index)=>index).filter(dayHasDraft);
  if(pending.length){
    const next=pending.includes(day)?day:pending[0],done=draft[next].flatMap(ex=>ex.serie).filter(set=>set.check).length;
    root.append(el('section',{class:'home-status'},el('div',{},el('small',{},'SESSIONE IN CORSO'),el('strong',{},'Giorno '+dayLetter(next)),el('span',{},done?`${done} ${done===1?'serie confermata':'serie confermate'} · bozza conservata`:'Hai una bozza da completare')),button('Continua →',()=>{day=next;workoutOpen=true;store();renderTrainingOnly();},'primary')));
  }else{
    const last=activities(program)[0];
    if(last)root.append(el('section',{class:'home-status home-status-history'},el('div',{},el('small',{},'ULTIMO ALLENAMENTO'),el('strong',{},'Giorno '+dayLetter(last.dayIndex)+' · '+last.date),el('span',{},last.exercise))));
  }
}
function showSuccess(done){const phrases=['La costanza si costruisce così: un allenamento alla volta.','Hai dedicato tempo a te. Continua a costruire il tuo percorso.','Un altro allenamento registrato. Il percorso continua.'];const dialog=el('dialog',{class:'success-dialog','aria-label':'Allenamento salvato'});dialog.append(el('div',{class:'success-mark','aria-hidden':'true'},'✓'),el('div',{class:'eyebrow'},'GIORNO '+dayLetter(day)),el('h2',{},'Allenamento registrato.'),el('p',{},done+' serie salvate.'+(isDemo?' Salvate nella demo.':' Salvate nel tuo registro.')+(draft[day].some(hasLog)?' I dati non confermati e le note restano in bozza.':'')),el('p',{class:'success-note'},phrases[Math.floor(Math.random()*phrases.length)]),el('div',{class:'actions'},button('Rivedi la scheda',()=>dialog.close()),button('Torna ai giorni',()=>{dialog.close();workoutOpen=false;store();renderTrainingOnly();},'primary')));dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();}


window.addEventListener('pagehide',()=>restSound.cancel());
