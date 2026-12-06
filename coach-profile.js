import {activities, weeklyTraining} from './insights.js?v=coach-revision';
import {measurements} from './data.js?v=20261115.1';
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

function progress(log) {
  const names = [...new Set(log.map(item=>item.exercise))].sort((a,b)=>a.localeCompare(b,'it'));
  if (!names.length) return list('Progressi per esercizio',[]);
  const select = el('select',{},names.map(name=>el('option',{value:name},name)));
  const output = el('div',{class:'coach-profile-grid'});
  function draw() {
    const records = log.filter(item=>item.exercise===select.value).slice(0,12).reverse();
    const points = records.flatMap(item=>{
      const sets = item.series.map(set=>({kg:numeric(set.kg),reps:numeric(set.rip)})).filter(set=>Number.isFinite(set.kg));
      if (!sets.length) return [];
      const kg = Math.max(...sets.map(set=>set.kg));
      const reps = sets.filter(set=>set.kg===kg && Number.isInteger(set.reps)).map(set=>set.reps);
      return [{label:item.date,kg,reps:reps.length?Math.max(...reps):null}];
    });
    output.replaceChildren(
      chart('Carico massimo',points.map(p=>({label:p.label,value:p.kg})),'kg'),
      chart('Ripetizioni al carico massimo',points.filter(p=>p.reps!==null).map(p=>({label:p.label,value:p.reps})),'rip'),
      list('Serie registrate',records.slice().reverse().map(detail))
    );
  }
  select.onchange=draw;
  draw();
  return el('div',{},field('Esercizio',select),output);
}

export function mountCoachProfile(plan,id,onEdit) {
  const log = activities(plan);
  const tabs = el('nav',{class:'coach-profile-tabs','aria-label':'Profilo atleta'});
  const panel = el('div',{'aria-live':'polite'});
  const sections = {
    'Attività atleta':()=>list('Ultime serie',log.slice(0,4).map(detail)),
    'Registro':()=>register(log),
    'Progressi':()=>progress(log),
    'Continuità':()=>el('div',{},
      el('p',{class:'muted'},'Giorni con attività nelle ultime 6 settimane. Per calcolare l’aderenza servono le sedute previste.'),
      chart('Giorni registrati',weeklyTraining(plan).map(item=>({label:item.label,value:item.count})),'')),
    'Misure':async()=>{
      const rows = await measurements(id);
      return list('Misure corporee',rows.map(row=>el('div',{class:'coach-activity-row'},
        el('strong',{},new Date(row.created_at).toLocaleDateString('it-IT')),
        el('p',{},[['peso','Peso','kg'],['vita','Vita','cm'],['fianchi','Fianchi','cm'],['petto','Petto','cm'],['coscia','Coscia','cm'],['braccio','Braccio','cm']]
          .filter(([key])=>row[key]!==null && row[key]!==undefined && row[key]!=='')
          .map(([key,label,unit])=>label+' '+row[key]+' '+unit).join(' · ') || 'Nessun valore'))));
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
