import {measurementForm} from './measurement-form.js?v=20261207.1';
import {activities, weeklyTraining} from './insights.js?v=coach-revision';
import {historyByExercise,exerciseSeries,historyCsv} from './coach-history.js?v=20261206.1';
import {measurements} from './data.js?v=20261207.1';
import {setSummary} from './core.js?v=20261115.1';
import {button, el, field} from './ui.js?v=20261115.1';

const format = new Intl.NumberFormat('it-IT', {maximumFractionDigits:2});
const numeric = value => {
  const text = String(value ?? '').trim();
  return /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',','.')) : NaN;
};

function list(title, rows) {
  return el('section', {class:'p-card'}, el('h3', {},title),
    rows.length ? rows : el('p',{class:'muted'},'Nessuna registrazione disponibile.'));
}

function detail(item) {
  return el('div',{class:'coach-activity-row'},
    el('strong',{},item.exercise),
    el('small',{},item.date+' · '+item.sets+' serie'),
    el('p',{},item.series.map(setSummary).join(' / ')),
    item.note ? el('p',{},item.note) : null);
}

function register(log) {
  const groups = new Map(), legacy = [];
  for (const item of log) {
    if (!item.sessionId) { legacy.push(item); continue; }
    if (!groups.has(item.sessionId)) groups.set(item.sessionId, []);
    groups.get(item.sessionId).push(item);
  }
  const rows = [...groups.values()].map(items => {
    const first = items[0], total = items.reduce((sum,item)=>sum+item.sets,0);
    return el('details',{},el('summary',{},first.date+' · '+total+' serie registrate'),items.map(detail));
  });
  if (legacy.length) rows.push(el('details',{},el('summary',{},'Registrazioni precedenti · sessione non identificabile'),legacy.map(detail)));
  return list('Registro sessioni',rows);
}

function chart(title, points, unit) {
  if (!points.length) return list(title, []);
  const max = Math.max(1,...points.map(point=>point.value));
  const rows = points.map(({label,value})=>el('div',{class:'coach-chart-point'},
    el('small',{},label),
    el('span',{class:'coach-chart-bar','aria-hidden':'true',style:'--fill:'+Math.round(value/max*100)+'%'}),
    el('strong',{},format.format(value)+(unit?' '+unit:''))));
  return list(title,rows);
}

function barChart(title,points,unit) {
  if(!points.length)return list(title,[]);
  const max=Math.max(1,...points.map(point=>point.value));
  return list(title,points.map(point=>el('div',{class:'coach-chart-point'},
    el('small',{},point.date),
    el('span',{class:'coach-chart-bar',style:'--fill:'+Math.round(point.value/max*100)+'%','aria-label':title+' '+point.date+' '+point.value+' '+unit}),
    el('strong',{},format.format(point.value)+(unit?' '+unit:'')))));
}
function exportCsv(name,content) {
  const blob=new Blob([content],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob);
  const a=el('a',{href:url,download:'LR-storico-'+name.toLocaleLowerCase('it-IT').replace(/[^a-z0-9]+/g,'-')+'.csv'});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function progress(plan) {
  const groups=historyByExercise(plan);
  const keys=[...groups.keys()].sort((a,b)=>groups.get(a).name.localeCompare(groups.get(b).name,'it'));
  if(!keys.length)return list('Progressi per esercizio',[]);
  const selector=el('select',{'aria-label':'Seleziona esercizio'},...keys.map(key=>el('option',{value:key},groups.get(key).name)));
  const period=el('select',{'aria-label':'Periodo dei progressi'},
    el('option',{value:'12'},'Ultime 12 sessioni'),
    el('option',{value:'24'},'Ultime 24 sessioni'),
    el('option',{value:'all'},'Tutte le sessioni'));
  const output=el('div',{class:'coach-profile-grid'});
  const exportButton=button('Esporta storico CSV',()=>exportCsv(groups.get(selector.value).name,historyCsv(groups.get(selector.value))));
  function draw() {
    const group=groups.get(selector.value),all=exerciseSeries(group),limit=period.value==='all'?all.length:Number(period.value),shown=all.slice(-limit);
    const loads=shown.filter(item=>item.maxLoad!==null).map(item=>({date:item.date,value:item.maxLoad}));
    const reps=shown.filter(item=>item.repsAtMax!==null).map(item=>({date:item.date,value:item.repsAtMax}));
    const volumes=shown.filter(item=>item.volume>0).map(item=>({date:item.date,value:item.volume}));
    const first=all.find(item=>item.maxLoad!==null),last=[...all].reverse().find(item=>item.maxLoad!==null);
    const summary=el('div',{class:'coach-history-summary'},
      el('div',{},el('small',{},'Sessioni'),el('strong',{},String(all.length))),
      el('div',{},el('small',{},'Carico iniziale'),el('strong',{},first?format.format(first.maxLoad)+' kg':'—')),
      el('div',{},el('small',{},'Ultimo carico'),el('strong',{},last?format.format(last.maxLoad)+' kg':'—')));
    const details=[...all].reverse().map(item=>el('details',{class:'coach-history-record'},
      el('summary',{},item.date+' · '+item.sets+' serie'+(item.maxLoad!==null?' · '+format.format(item.maxLoad)+' kg':'')),
      el('p',{class:'muted'},item.series.map((set,i)=>(i+1)+') '+setSummary(set)).join(' · ')),
      item.note?el('p',{},'Nota atleta: '+item.note):null));
    output.replaceChildren(summary,
      el('p',{class:'muted'},'I risultati precedenti restano consultabili anche dopo un cambio di scheda. I circuiti combinati non sono convertiti in un unico carico.'),
      barChart('Carico massimo',loads,'kg'),
      barChart('Ripetizioni al carico massimo',reps,'rip'),
      barChart('Volume (kg × rip.)',volumes,'kg'),
      list('Tutte le sessioni di '+group.name,details));
  }
  selector.onchange=draw;period.onchange=draw;draw();
  return el('div',{},el('div',{class:'coach-history-actions'},field('Esercizio',selector),field('Periodo grafico',period),exportButton),output);
}

export function mountCoachProfile(plan,id,onEdit) {
  const log = activities(plan);
  const tabs = el('nav',{class:'coach-profile-tabs','aria-label':'Profilo atleta'});
  const panel = el('div',{'aria-live':'polite'});
  const sections = {
    'Attività atleta':()=>list('Ultime serie',log.slice(0,4).map(detail)),
    'Registro':()=>register(log),
    'Progressi':()=>progress(plan),
    'Continuità':()=>el('div',{},
      el('p',{class:'muted'},'Giorni con attività nelle ultime 6 settimane. Per calcolare l’aderenza servono le sedute previste.'),
      chart('Giorni registrati',weeklyTraining(plan).map(item=>({label:item.label,value:item.count})),'')),
    'Misure':async()=>{
      const rows = await measurements(id);
      const history=list('Misure corporee',rows.map(row=>el('div',{class:'coach-activity-row'},
        el('strong',{},new Date(row.created_at).toLocaleDateString('it-IT')),
        el('p',{},[['peso','Peso','kg'],['vita','Vita','cm'],['fianchi','Fianchi','cm'],['petto','Petto','cm'],['coscia','Coscia','cm'],['quadricipiti','Quadricipiti','cm'],['spalle','Spalle','cm'],['polpacci','Polpacci','cm'],['braccio','Braccio','cm']]
          .filter(([key])=>row[key]!==null && row[key]!==undefined && row[key]!=='')
          .map(([key,label,unit])=>label+' '+row[key]+' '+unit).join(' · ') || 'Nessun valore'))));
      return el('div',{},measurementForm(id,()=>show('Misure')),history);
    }
  };
  let request=0;
  async function show(name) {
    const current=++request;
    tabs.querySelectorAll('button').forEach(node=>node.setAttribute('aria-pressed',String(node.textContent===name)));
    panel.replaceChildren(el('p',{class:'muted'},'Caricamento…'));
    try {
      const result=await sections[name]();
      if (current===request) panel.replaceChildren(result);
    } catch (error) {
      if (current===request) panel.replaceChildren(el('p',{role:'alert'},error.message),button('Riprova',()=>show(name)));
    }
  }
  for (const name of Object.keys(sections)) tabs.append(button(name,()=>show(name)));
  show('Attività atleta');
  return el('section',{class:'p-card coach-profile'},
    el('div',{class:'p-card-head'},el('h2',{},'Profilo atleta'),button('Modifica scheda',onEdit,'primary')),
    tabs,panel);
}
