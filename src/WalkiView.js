// PREVIEW ONLY: the input image never leaves the browser. Always return a synthetic sample.
export function nastepnyKlucz(){}
export async function wolajGeminiObraz(){
 const gracze=Array.from({length:20},(_,i)=>({miejsce:i+1,nazwa:"Gracz DEMO "+(i+1),poziom:1000-i*10}));
 const gang={nazwa:"TEST OCR",dywizja:1,moc:gracze.reduce((a,b)=>a+b.poziom,0),czlonkow:20,max:20};
 return {ok:true,status:200,json:async()=>({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({gang,gracze})}]}}]})};
}
