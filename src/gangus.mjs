// GANGUS RADZI: ready-made lines picked only from known league facts. No AI, no network.
// House rule: he mocks gangs, never a named player, and says nothing the data does not show.
import {korony,odmiana,dataPl} from "./liga.mjs";
import {shiftDay} from "./calendarEvents.mjs";
const pick=(lista,ziarno)=>lista[Math.abs(ziarno)%lista.length];
const ziarnoDnia=d=>[...String(d)].reduce((a,c)=>(a*31+c.charCodeAt(0))|0,7);
const dzielnice=n=>n+" "+odmiana(n,"dzielnicę","dzielnice","dzielnic");
const kor4=n=>n+" "+odmiana(n,"koronę","korony","koron");

// Closing words for a season; an unfinished one is described as unfinished.
export function epitafium(p){
 const z=Number(p.numer)||0,poz=p.my.poz,gora=poz<=3,dol=poz>p.ile*0.7;
 if(!p.zakonczony)return pick(gora?["Na razie na podium. Trumny dla reszty zamówione, ale jeszcze nie opłacone.","Stoimy wysoko. Nekrologi rywali w druku, daty wpiszemy na końcu."]
  :dol?["Na razie leżymy w dole. Dobra wiadomość: nikt jeszcze nie zasypał.","Sezon trwa, puls słaby. Defibrylator podłączyć do magazynka."]
  :["Sezon jeszcze dycha. My też, a to już więcej niż część rywali.","Akt zgonu sezonu czeka na podpis. Zostało trochę miejsca na nazwiska."],z);
 return pick(poz===1?["Tu leży cała liga. Położyliśmy ją osobiście.","Pierwsi. Na pogrzeb rywali przyszliśmy w bieli, bo czerń brudziła się od krwi."]
  :gora?["Podium. Po trupach, ale za to po cudzych.","Skończyliśmy na podium. Kwiaty prosimy składać rywalom, my bierzemy skrzynki."]
  :dol?["Tu spoczywa nasz sezon. Zginął szybko, świadkowie mówią, że nawet nie krzyczał.","Sezon pochowany w zamkniętej trumnie. Tak było lepiej dla rodziny."]
  :["Nie podium, ale i nie kostnica. Następny sezon kopie dół, my przynosimy łopaty.","Sezon zmarł śmiercią naturalną: skończyły się naboje. Pogrzeb skromny, stypa huczna."],z);
}
export function gangusRadzi({sytuacja:s,mecz,rywal,historia=[],ostatni=null,ostatniRywal="",dzis,koniec=null,zwiad=null}){
 const z=ziarnoDnia(dzis),out=[],dodaj=(id,zrodlo,lista)=>out.push({id,zrodlo,tekst:pick(lista,z+out.length)});
 // Last known result.
 if(ostatni?.wynik){
  const [my,oni]=ostatni.wynik,kto=ostatniRywal||"rywalami",w=my+":"+oni;
  if(oni===0&&my>0)dodaj("pogrom","Ostatni wynik "+w,[
   w+" z "+kto+". Zwłok nie znaleziono, bo nie zostało czego szukać.",
   w+" z "+kto+". Zakład pogrzebowy pyta, czy mamy kartę stałego klienta.",
   w+" z "+kto+". Policja szuka świadków. Świadków też już nie ma."]);
  else if(my===0&&oni>0)dodaj("kleska","Ostatni wynik "+w,[
   w+" z "+kto+". To nie była walka, to była identyfikacja zwłok. Naszych.",
   w+" z "+kto+". Ksiądz pyta, czy trumna ma być zbiorowa, bo wyjdzie taniej.",
   w+" z "+kto+". Kula w łeb byłaby szybsza, ale im się nie spieszyło."]);
  else if(my>oni&&oni<=3)dodaj("wygrana","Ostatni wynik "+w,[
   w+" z "+kto+". Zostawiliśmy im "+dzielnice(oni)+". Akurat starczy na cmentarz.",
   w+" z "+kto+". Resztę dobijemy, jak wystygnie kawa.",
   w+" z "+kto+". "+dzielnice(oni)+" dostali z litości. Grabarz też musi mieć gdzie zaparkować."]);
  else if(my>oni)dodaj("styk","Ostatni wynik "+w,[
   w+" z "+kto+". Wygrana, ale krew na koszuli jest nasza.",
   w+" z "+kto+". Przeżyliśmy. Płaszcz do wyrzucenia, dziury po kulach do zaszycia."]);
  else if(my<oni)dodaj("porazka","Ostatni wynik "+w,[
   w+" z "+kto+". Leżymy, ale jeszcze ciepli. Grabarzowi mówić, że to pomyłka.",
   w+" z "+kto+". Nie płakać, tylko kopać. Tym razem dół dla nich.",
   w+" z "+kto+". Wieniec od nich przyszedł. Odeślemy, z głową w środku."]);
 }
 // Next opponent.
 if(mecz&&rywal){
  const kiedy=mecz.dzien===dzis?"Dzisiaj":mecz.dzien===shiftDay(dzis,1)?"Jutro":null,n=rywal.nazwa;
  if(s?.my&&rywal.kor!=null){
   const r=s.my.kor-rywal.kor,skad="Korony z tabeli";
   if(r>=6)dodaj("slabszy",skad,[
    n+": "+korony(rywal.kor)+" w sezonie. Wieniec już zamówiony, składka po dyszce.",
    n+" ma "+kor4(rywal.kor)+". Przegrać z nimi to jak dać się okraść gołębiowi.",
    n+" na rozkładzie. Wykopcie płytki dół, na głęboki szkoda łopaty."]);
   else if(r<=-6)dodaj("mocniejszy",skad,[
    n+" ma "+kor4(rywal.kor)+". Testamenty na stół, magazynki do pełna.",
    n+": "+korony(rywal.kor)+". Oni przychodzą po trupy. Niech wracają z własnymi.",
    n+" to nie gang, to pluton egzekucyjny. Dobrze, że my mamy tani pogrzeb."]);
   else dodaj("rowny",skad,[
    n+": "+korony(rywal.kor)+", u nas "+s.my.kor+". Jeden gang wyjdzie stąd na nogach, drugi nogami do przodu.",
    n+" stoi blisko nas w tabeli. W jednej trumnie się nie zmieścimy, więc ktoś musi zostać na górze."]);
  }
  // Scouting: the gang is mocked, no player is ever named.
  if(zwiad?.dmg>0&&zwiad.gracze.length>=8){
   const skad="Zwiad z "+dataPl(zwiad.dzien)+(zwiad.sezon?", sezon "+zwiad.sezon:"")+", jedna walka",ile=zwiad.gracze.length,pierwszy=zwiad.gracze[0].dmg/zwiad.dmg,widzowie=zwiad.gracze.filter(g=>g.dmg<zwiad.dmg/1000).length;
   if(pierwszy>=0.5)dodaj("zwiad_jeden",skad,[
    n+": jeden człowiek robi "+Math.round(pierwszy*100)+"% obrażeń. Reszta niesie trumnę, jeszcze nie wie czyją.",
    n+" stoi na jednej lufie. Zdjąć ją i zostaje stypa z cateringiem."]);
   else if(zwiad.top3<=0.35)dodaj("zwiad_rowno",skad,[
    n+": strzelają wszyscy po równo. Jedna trumna nie wystarczy, brać hurt.",
    n+" nie ma jednej gwiazdy, ma pluton. Kłaść po kolei, grabarz liczy od sztuki."]);
   if(widzowie>=5)dodaj("zwiad_widzowie",skad,[
    n+": "+widzowie+" z "+ile+" ledwo dotknęło spustu. Nie przyszli walczyć, przyszli wybrać sobie trumny.",
    n+": "+widzowie+" z "+ile+" strzelało tak, że nawet gołębie nie odleciały."]);
  }
  const wczesniej=historia.at(-1);
  if(wczesniej?.wygrana===false)dodaj("rewanz","Poprzedni mecz",[
   n+" już raz nas pochowali. Źle przysypali.",
   "Rewanż z "+n+". Ostatnio to my liczyliśmy zęby na chodniku. Pora na wymianę."]);
  else if(wczesniej?.wygrana===true)dodaj("powtorka","Poprzedni mecz",[
   n+" już raz od nas dostali. Grób mają opłacony, wystarczy odkopać.",
   n+" wracają po dokładkę. Szanuję ludzi, którzy sami przynoszą sobie worek."]);
  if(kiedy&&mecz.godz&&mecz.godz<"10:00")dodaj("rano","Godzina z terminarza",[
   kiedy+" bijemy się o "+mecz.godz+". Kto zaśpi, tego budzimy łopatą.",
   kiedy+" o "+mecz.godz+". Budzik albo nekrolog, wybór należy do was."]);
 }
 // Neighbours in the table.
 if(s){
  if(s.my.poz===1)dodaj("lider","Tabela",["Pierwsze miejsce. Teraz każdy chce naszej głowy, więc trzymajcie ją nisko, a lufę wysoko.","Siedzimy na szczycie, a pod spodem same świeże groby. Ładny widok, nie psuć."]);
  if(s.nizej&&s.przewaga<=2)dodaj("ogon","Tabela",s.przewaga===0?[
   s.nizej.nazwa+" ma tyle koron co my. Czują krew, i to naszą.",
   s.nizej.nazwa+" dyszy nam w kark. Odwrócić się i strzelić, w tej kolejności."]:[
   s.nizej.nazwa+" "+kor4(s.przewaga)+" za nami. Kopią dół i mierzą nas wzrokiem.",
   s.nizej.nazwa+" "+kor4(s.przewaga)+" za nami. Zostawcie im na drodze coś, na czym się potkną. Najlepiej minę."]);
  if(s.wyzej&&s.strata<=3){
   const gra=mecz?.rywal===s.wyzej.id;
   dodaj("poscig",gra?"Tabela i terminarz":"Tabela",s.strata===0?[
    s.wyzej.nazwa+" ma tyle samo koron. Dzielą nas punkty i jeden dobrze wykopany dół."]:[
    "Do "+s.wyzej.nazwa+" "+(s.strata===1?"brakuje":odmiana(s.strata,"brakuje","brakują","brakuje"))+" "+korony(s.strata)+(gra?", a teraz stają naprzeciwko nas. Sami przyszli na własny pogrzeb.":". Szykujcie ammo, nie wymówki."),
    s.wyzej.nazwa+" jest "+kor4(s.strata)+" przed nami. Wystarczy celować w plecy."]);
  }
  const dni=koniec?(Date.parse(koniec)-Date.parse(dzis))/86400000:-1;
  if(dni>=0&&dni<=4)dodaj("koniec","Koniec sezonu z gry",[
   (dni===0?"Ostatni dzień sezonu":"Do końca sezonu "+dni+" "+odmiana(dni,"dzień","dni","dni"))+". Ammo do grobu nie zabierzecie, a rywali owszem.",
   (dni===0?"Sezon kończy się dzisiaj":"Sezon kończy się za "+dni+" "+odmiana(dni,"dzień","dni","dni"))+". Kto oszczędza naboje, temu starczy ich na salwę honorową."]);
 }
 if(!out.length)out.push({id:"pusto",zrodlo:"Brak danych",tekst:pick(["Nie mam tabeli, nie mam rywala. Strzelać w ciemno umiem, ale potem jest dużo sprzątania.","Wrzućcie screeny, bo na razie wróżę z łusek."],z)});
 return out;
}
