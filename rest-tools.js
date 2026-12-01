export function recoverySeconds(value){
 const text=String(value??'').trim();
 if(!/^\d+$/.test(text))return null;
 const seconds=Number(text);
 return seconds<=3600?seconds:null;
}

// Schedule the signal on the audio clock instead of relying on a background
// JavaScript timeout. The operating system may still suspend browser audio.
export function createRestSound(){
 let context,revision=0;
 const alarm=new Set();
 function cancel(){revision++;for(const node of alarm){try{node.stop();}catch{}node.disconnect();}alarm.clear();}
 async function unlock(){
  try{
   const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(!Audio)return false;
   if(!context||context.state==='closed')context=new Audio();
   if(context.state!=='running')await context.resume();
   return context.state==='running';
  }catch{return false;}
 }
 function tones(at,tracked){
  for(const [index,frequency] of [880,660,1046].entries()){
   const oscillator=context.createOscillator(),gain=context.createGain(),start=at+index*.24;
   oscillator.type='sine';oscillator.frequency.value=frequency;
   gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.22,start+.015);gain.gain.exponentialRampToValueAtTime(.001,start+.18);
   oscillator.connect(gain);gain.connect(context.destination);
   if(tracked)alarm.add(oscillator);
   oscillator.onended=()=>{alarm.delete(oscillator);oscillator.disconnect();gain.disconnect();};
   oscillator.start(start);oscillator.stop(start+.2);
  }
 }
 async function schedule(deadline){
  cancel();const ticket=revision;
  const ready=await unlock();
  if(ticket!==revision)return true;
  if(!ready)return false;
  tones(context.currentTime+Math.max(0,(deadline-Date.now())/1000),true);return true;
 }
 async function preview(){if(!await unlock())return false;tones(context.currentTime,false);return true;}
 return {schedule,cancel,preview,unlock};
}
