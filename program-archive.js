import {el,button} from './ui.js?v=20261115.1';

export function archivedDays(program,onRestore){
  const archived=program.filter(day=>day.archived_at).sort((a,b)=>b.archived_at.localeCompare(a.archived_at));
  if(!archived.length)return null;
  const panel=el('details',{class:'p-card'},el('summary',{},'Storico schede ('+archived.length+')'));
  for(const day of archived){
    const date=new Date(day.archived_at).toLocaleDateString('it-IT');
    const entry=el('details',{},el('summary',{},day.titolo+' · '+date));
    for(const ex of day.esercizi){
      entry.append(el('p',{},el('strong',{},ex.nome), ' · '+ex.target+' · Recupero '+(ex.recupero??90)+' s',
        ex.circuit_id?' · Circuito '+ex.circuit_id:'',ex.note_coach?' · '+ex.note_coach:''));
    }
    if(onRestore)entry.append(button('Ripristina giorno',()=>onRestore(day)));
    panel.append(entry);
  }
  return panel;
}
