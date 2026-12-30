// Shared by the league and its scouting: names, dates and Polish plurals. Pure, no app state.
const DZIEN=/^\d{4}-\d{2}-\d{2}$/;
export const dzienOk=v=>typeof v==="string"&&DZIEN.test(v)&&!Number.isNaN(Date.parse(v+"T12:00:00Z"))&&new Date(v+"T12:00:00Z").toISOString().slice(0,10)===v;
export const tekst=(v,max=80)=>typeof v==="string"?v.replace(/\s+/g," ").trim().slice(0,max):"";
export const odmiana=(n,jedna,kilka,wiele)=>n===1?jedna:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?kilka:wiele;
export function dataPl(d){return dzienOk(d)?Number(d.slice(8))+"."+d.slice(5,7):"—";}
// Letters and digits of any alphabet; decorations, emoji and accents do not count.
export function kluczGangu(v){
 const raw=String(v??"").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ł/gi,"l").toLowerCase();
 return raw.replace(/[^\p{L}\p{N}]/gu,"")||raw.replace(/\s+/g,"");
}
function odleglosc(a,b){
 const x=[...a],y=[...b];let p=Array.from({length:y.length+1},(_,i)=>i);
 for(let i=1;i<=x.length;i++){const n=[i];for(let j=1;j<=y.length;j++)n[j]=Math.min(p[j]+1,n[j-1]+1,p[j-1]+(x[i-1]===y[j-1]?0:1));p=n;}
 return p[y.length];
}
// 0..1. A short name fully contained in the long one ("13" in "13asianheroes") is only a hint.
export function podobienstwo(a,b){
 const x=kluczGangu(a),y=kluczGangu(b);
 if(!x||!y)return 0;
 if(x===y)return 1;
 const [k,d]=x.length<=y.length?[x,y]:[y,x];
 return Math.max(1-odleglosc(x,y)/Math.max(x.length,y.length),k.length>=2&&d.includes(k)?0.7:0);
}
