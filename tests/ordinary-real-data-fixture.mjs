export function syntheticBackup(){
 const talie=Array.from({length:15},(_,i)=>({id:'T'+(i+1),nazwa:'Talia '+(i+1),numer:i+1,nagroda_amunicja:1000+1000*i,nagroda_amunicja_k2:2000+2000*i,karty:Array.from({length:9},(_,j)=>({nazwa:'K'+(j+1),typ:j<2?'diamentowa':'złota'}))}));
 const czlonkowie=['D1','D2','D3','D4','A','B','C','E'].map((id,i)=>({id,nazwa:'Demo '+id,krag:i===5?2:1}));
 const posiadane={},duplikaty={};
 for(const p of czlonkowie)for(const t of talie)for(const k of t.karty)posiadane[p.id+'_'+t.id+'_'+k.nazwa]=true;
 const missing=(p,t,k)=>delete posiadane[p+'_T'+t+'_K'+k];
 const dup=(p,t,k)=>duplikaty[p+'_T'+t+'_K'+k]=true;
 for(const p of ['A','B','C','E']){for(let k=1;k<=4;k++)missing(p,1,k);}
 missing('A',15,1);missing('B',15,3);missing('B',14,3);missing('C',10,3);missing('E',12,2);
 for(const d of ['D1','D2','D3','D4']){for(const [t,k] of [[15,1],[15,3],[14,3],[1,1],[1,3],[1,2],[1,4],[12,2],[10,3]])dup(d,t,k);}
 return {wersja:'2.0',main:{talie,czlonkowie,posiadane,duplikaty}};
}
