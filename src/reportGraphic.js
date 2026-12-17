// Local, dependency-free graphic. The only data it receives is positive report content.
export const GRAPHIC_W = 1080;
export const GRAPHIC_H = 1350;
const fmt = n => Number.isFinite(n) ? Math.round(n).toLocaleString("pl-PL") : "—";
export const shortDamage = n => !Number.isFinite(n) ? "—" : n >= 1e9 ? (n/1e9).toLocaleString("pl-PL",{maximumFractionDigits:2})+" mld" : n >= 1e6 ? (n/1e6).toLocaleString("pl-PL",{maximumFractionDigits:2})+" mln" : n >= 1e3 ? (n/1e3).toLocaleString("pl-PL",{maximumFractionDigits:1})+" tys." : fmt(n);

export function drawReportGraphic(ctx, {mode, period, medalists, median, winner}) {
  const gold="#e4c487", muted="#c3b9a7", green="#73d39c";
  const bg=ctx.createLinearGradient(0,0,GRAPHIC_W,GRAPHIC_H);
  bg.addColorStop(0,"#2b2419");bg.addColorStop(.55,"#101013");bg.addColorStop(1,"#211b13");
  ctx.fillStyle=bg;ctx.fillRect(0,0,GRAPHIC_W,GRAPHIC_H);
  function txt(t,x,y,size,color=gold,weight="bold",family="system-ui",width=1000) {
    ctx.font=weight+" "+size+"px "+family;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color;
    ctx.fillText(String(t),x,y,width);
  }
  function nick(t,x,y,width,color) {
    const letters=Array.from(String(t)); const size=letters.length>24?24:36;
    ctx.font="bold "+size+"px system-ui";
    if(ctx.measureText(t).width<=width) {txt(t,x,y,size,color,"bold","system-ui",width);return;}
    const half=Math.ceil(letters.length/2);
    txt(letters.slice(0,half).join(""),x,y-16,size,color,"bold","system-ui",width);
    txt(letters.slice(half).join(""),x,y+16,size,color,"bold","system-ui",width);
  }
  function rect(x,y,w,h,stroke,fill) {ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);}
  function rule(y) {ctx.strokeStyle="#705b38";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(70,y);ctx.lineTo(1010,y);ctx.stroke();}
  ctx.strokeStyle="#b79860";ctx.lineWidth=4;ctx.strokeRect(25,25,1030,1300);
  ctx.strokeStyle="#54452c";ctx.lineWidth=1;ctx.strokeRect(40,40,1000,1270);
  ctx.strokeStyle=gold;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(500,120);ctx.lineTo(487,79);ctx.lineTo(521,101);ctx.lineTo(540,67);ctx.lineTo(559,101);ctx.lineTo(593,79);ctx.lineTo(580,120);ctx.closePath();ctx.stroke();
  txt("F A M I L Y",540,210,76,gold,"bold","Georgia");
  txt("RAPORT GANGU",540,290,38,"#f3eee5");
  const az=mode==="azja";
  txt((az?"AZJA · LVL":"EUROPA · LIGA")+"  |  "+period,540,350,27,muted,"normal");
  rule(400);txt("ELITA FAMILY",540,438,32,gold,"bold","Georgia");
  const top=(medalists||[]).slice(0,3);
  if(!top.length) txt("Brak wyróżnionych w tym okresie",540,620,31,muted,"normal");
  const order=top.length===3?[1,0,2]:top.map((_,i)=>i);
  order.forEach((i,j)=>{
    const item=top[i], x=top.length===3?220+j*320:top.length===2?365+j*350:540;
    const w=265,base=785,h=[175,135,105][i],metal=["#ecc674","#c3cdd5","#d39a72"][i];
    nick(item.nazwa,x,base-h-104,w,metal);
    txt(az?"+"+fmt(item.glowna)+" LVL":shortDamage(item.glowna),x,base-h-50,38,"#f6efe3","bold","system-ui",w);
    rect(x-w/2,base-h,w,h,metal,i===0?"#42331d":"#242127");
    txt(i+1,x,base-h/2,75,metal,"bold","Georgia");
  });
  if(!az)txt("Średnie obrażenia na walkę",540,817,22,muted,"normal");
  rect(65,854,450,224,"#705b38","#1c191a");rect(535,854,480,224,"#705b38","#1c211b");
  txt("MEDIANA GANGU",290,900,23,muted);txt(az?"+"+fmt(median):shortDamage(median),290,970,58,gold);txt(az?"LVL":"obr./walkę",290,1031,24,muted,"normal");
  txt("NAJWIĘKSZY PROGRES",775,900,23,green);txt(winner?"+"+fmt(winner.change)+"%":"—",775,965,58,green,"bold","system-ui",435);
  if(winner)nick(winner.name,775,1032,435,muted);else txt("Brak wyróżnienia",775,1032,28,muted);
  rule(1130);txt("Jedna rodzina. Jeden cel.",540,1190,38,gold,"italic","Georgia");
  txt("FAMILY GANG MANAGER · PROGRESS EDITION",540,1250,20,muted);
}
