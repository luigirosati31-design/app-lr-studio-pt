// LR Studio PT - Storico esercizi, solo lettura.
import {activities} from './insights.js?v=20261115.1';

export const exerciseKey = value => String(value || 'Esercizio').normalize('NFKC').trim().toLocaleLowerCase('it-IT').replace(/\s+/g,' ');
export const numeric = value => {
  const string = String(value ?? '').trim();
  return /^\d+(?:[.,]\d+)?$/.test(string) ? Number(string.replace(',','.')) : null;
};
function dateNumber(value) {
  const match=String(value||'').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? Number(match[3])*10000+Number(match[2])*100+Number(match[1]) : 0;
}
export function historyByExercise(program) {
  const result = new Map();
  for(const entry of activities(program)) {
    const key=exerciseKey(entry.exercise);
    if(!result.has(key))result.set(key,{name:entry.exercise,entries:[]});
    const records=result.get(key).entries;
    const signature=JSON.stringify([entry.sessionId,entry.date,entry.exercise,entry.series,entry.note]);
    if(!entry.sessionId || !records.some(x=>x.signature===signature))records.push({...entry,signature});
  }
  for(const group of result.values())group.entries.sort((a,b)=>dateNumber(a.date)-dateNumber(b.date)||a.savedAt.localeCompare(b.savedAt));
  return result;
}
export function sessionStats(entry) {
  const components=[];
  for(const set of entry.series||[]) {
    if(Array.isArray(set.components) && set.components.length)continue;
    const kg=numeric(set.kg),reps=numeric(set.rip);
    if(kg!==null)components.push({kg,reps});
  }
  const maxLoad=components.length ? Math.max(...components.map(s=>s.kg)) : null;
  const repsAtMax=maxLoad===null ? null : Math.max(0,...components.filter(s=>s.kg===maxLoad && s.reps!==null).map(s=>s.reps));
  const volume=components.reduce((total,s)=>total+(s.reps!==null ? s.kg*s.reps:0),0);
  return {maxLoad, repsAtMax:repsAtMax||null, volume, count:(entry.series||[]).length};
}
export function exerciseSeries(group) {
  return group.entries.map(entry=>({...entry,...sessionStats(entry)}));
}
export function historyCsv(group){
  const lines=[['Esercizio','Data','Sessione','Serie','Kg','Ripetizioni','Note']];
  for(const entry of group.entries)for(const [i,set] of (entry.series||[]).entries()){
    const kg=set.components?.length?set.components.map(c=>c.kg??'').join(' / '):set.kg??'';
    const reps=set.components?.length?set.components.map(c=>c.rip??'').join(' / '):set.rip??'';
    lines.push([entry.exercise,entry.date,entry.sessionId,i+1,kg,reps,entry.note]);
  }
  const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
  return '\ufeff'+lines.map(row=>row.map(quote).join(';')).join('\r\n');
}
