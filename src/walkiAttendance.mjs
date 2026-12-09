// Attendance-only patch contract; no schema migration, OCR or activity logic.
export const attendanceKey=(id,nick)=>JSON.stringify([id,nick]);
const validStatus=v=>v===null||v===true||v===false||v==="U";
export const attendanceStatus=v=>v===undefined?null:v;
export const nextAttendance=v=>v===true?false:v===false?"U":v==="U"?null:true;
const validId=id=>(typeof id==="string"&&id.length>0)||Number.isSafeInteger(id);
const battleDate=w=>typeof w.data==="string"||typeof w.data==="number"?w.data:null;

export function attendanceTarget(walki,id,nick){
  if(!Array.isArray(walki)||!validId(id)||typeof nick!=="string"||!nick)return null;
  const matches=walki.filter(w=>w?.id===id);
  if(matches.length!==1||!Array.isArray(matches[0].gracze))return null;
  const battle=matches[0],players=battle.gracze.filter(g=>g?.nazwa===nick);
  if(players.length!==1||!validStatus(attendanceStatus(players[0].bylNaWalce)))return null;
  return {dataWalki:battleDate(battle),value:attendanceStatus(players[0].bylNaWalce)};
}

// Validate the entire batch before applying any changes. Same desired value is idempotent.
export function applyAttendancePatches(walki,patches){
  if(!Array.isArray(patches)||patches.length<1||patches.length>100)return {status:"blad"};
  const changes=new Map();
  for(const p of patches){
    if(!p||!validStatus(p.expected)||!validStatus(p.value))return {status:"blad"};
    const key=attendanceKey(p.walkaId,p.graczNazwa);
    if(changes.has(key))return {status:"blad"};
    const target=attendanceTarget(walki,p.walkaId,p.graczNazwa);
    if(!target||target.dataWalki!==p.dataWalki)return {status:"konflikt"};
    if(target.value!==p.expected&&target.value!==p.value)return {status:"konflikt"};
    changes.set(key,{...p,changed:target.value!==p.value});
  }
  if(![...changes.values()].some(p=>p.changed))return {status:"ok",changed:false,walki};
  const touched=new Set(patches.map(p=>p.walkaId));
  return {status:"ok",changed:true,walki:walki.map(w=>!touched.has(w?.id)?w:{...w,gracze:w.gracze.map(g=>{
    const p=changes.get(attendanceKey(w.id,g.nazwa));
    return p?.changed?{...g,bylNaWalce:p.value}:g;
  })})};
}

// One in-flight batch, with exact expected/desired states; never re-toggle on retry.
// Confirmed overlays survive a delayed listener; errors retain unsaved intents until review.
export function createAttendanceQueue({save,onDirty=()=>{},batchDelay=180,syncDelay=15000,schedule=setTimeout,cancel=clearTimeout}){
  let base=[],pending=new Map(),flight=[],running=false,acked=new Map(),error=null,warning=null,timer=null,syncTimer=null;
  const listeners=new Set();
  let view={overlay:new Map(),busy:false,error:null,warning:null,count:0,running:false};
  const matches=p=>{const t=attendanceTarget(base,p.walkaId,p.graczNazwa);return !!t&&t.dataWalki===p.dataWalki&&t.value===p.value;};
  function publish(){
    const overlay=new Map(acked);
    for(const p of flight)overlay.set(attendanceKey(p.walkaId,p.graczNazwa),p);
    for(const [k,p] of pending)overlay.set(k,p);
    const busy=overlay.size>0||running;
    view={overlay,busy,error,warning,count:overlay.size,running:running||timer!==null};
    onDirty(busy);
    for(const fn of listeners)fn();
  }
  function reconcile(){
    let changed=false;
    for(const [k,p] of acked)if(matches(p)){acked.delete(k);changed=true;}
    if(!acked.size&&syncTimer!==null){cancel(syncTimer);syncTimer=null;}
    return changed;
  }
  function armSync(){
    if(syncTimer!==null){cancel(syncTimer);syncTimer=null;}
    if(acked.size)syncTimer=schedule(()=>{
      syncTimer=null;acked.clear();
      if(pending.size)error="konflikt";
      warning="Zapis potwierdzony przez serwer, ale widok nie potwierdził synchronizacji. Sprawdź dane po odświeżeniu.";
      publish();
    },syncDelay);
  }
  function enqueue(){
    if(running||error||acked.size||timer!==null||(!flight.length&&!pending.size))return;
    timer=schedule(()=>{timer=null;void flush();},batchDelay);
  }
  async function flush(){
    if(running||error||acked.size)return;
    if(!flight.length){
      flight=[...pending.values()].slice(0,100);
      for(const p of flight)pending.delete(attendanceKey(p.walkaId,p.graczNazwa));
    }
    if(!flight.length){publish();return;}
    running=true;publish();
    let result;
    try{result=await save(flight.map(p=>({...p})));}catch(e){result="blad";}
    running=false;
    if(result==="ok"){
      for(const p of flight)acked.set(attendanceKey(p.walkaId,p.graczNazwa),p);
      flight=[];reconcile();armSync();enqueue();
    }else{
      error=result==="konflikt"?"konflikt":"blad";
    }
    publish();
  }
  return {
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
    snapshot:()=>view,
    isBusy:()=>view.busy,
    sync(walki){base=Array.isArray(walki)?walki:[];if(reconcile()){enqueue();publish();}},
    toggle(id,nick){
      if(error)return false;
      const key=attendanceKey(id,nick),target=attendanceTarget(base,id,nick);
      if(!target)return false;
      const previous=view.overlay.get(key);
      if(previous&&previous.dataWalki!==target.dataWalki)return false;
      const current=previous?previous.value:target.value;
      const old=pending.get(key);
      const p={walkaId:id,graczNazwa:nick,dataWalki:target.dataWalki,expected:old?old.expected:current,value:nextAttendance(current)};
      warning=null;
      if(p.expected===p.value)pending.delete(key);else pending.set(key,p);
      if(!pending.size&&!flight.length&&timer!==null){cancel(timer);timer=null;}
      enqueue();publish();return true;
    },
    retry(){if(error!=="blad"||running)return;error=null;enqueue();publish();},
    discard(){if(!error||running)return;flight=[];pending.clear();error=null;reconcile();publish();},
    dismissWarning(){warning=null;publish();}
  };
}
