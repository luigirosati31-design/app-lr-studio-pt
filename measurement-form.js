import {el,field,toast} from './ui.js?v=20261115.1';
import {isDemo,saveMeasurements} from './data.js?v=20261207.1';
export function measurementForm(id,onSaved){
 const form=el('form',{},el('h3',{},'Aggiungi una misurazione'));const inputs={};const fields=el('div',{class:'grid2'});
 for(const key of ['peso','petto','spalle','braccio','vita','fianchi','quadricipiti','polpacci']){
  inputs[key]=el('input',{type:'number',step:'0.1',min:'0.1',max:key==='peso'?'500':'300',inputmode:'decimal'});
  fields.append(field(key.charAt(0).toUpperCase()+key.slice(1)+(key==='peso'?' (kg)':' (cm)'),inputs[key]));
 }
 const status=el('p',{role:'alert'});form.append(status);const submit=el('button',{type:'submit',class:'primary',style:'margin-top:20px'},'Salva misurazione');form.append(fields,submit);
 form.onsubmit=async event=>{event.preventDefault();const values=Object.fromEntries(Object.entries(inputs).filter(([,node])=>node.value).map(([key,node])=>[key,node.value]));if(!Object.keys(values).length){toast('Inserisci almeno una misura.');return;}if(!form.reportValidity())return;submit.disabled=true;try{await saveMeasurements(id,values);toast(isDemo?'Misurazione salvata nella demo.':'Misurazione salvata.');await onSaved();}catch(err){status.textContent=err.message;}finally{submit.disabled=false;}};
 return el('details',{class:'measure-form'},el('summary',{},'+ Aggiungi una misurazione'),form);
}
