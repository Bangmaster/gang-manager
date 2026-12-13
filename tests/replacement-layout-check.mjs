import assert from 'node:assert/strict';
// Inspect actual text geometry, not only document scrollWidth.
export async function assertReplacementLayout(panel,width){
 const options=panel.getByTestId('replacement-option');
 assert.ok(await options.count()>0,'Missing replacement options');
 const metrics=await options.evaluateAll(rows=>rows.map(row=>{
  const identity=row.querySelector('[data-testid="replacement-identity"]');
  const name=row.querySelector('[data-testid="replacement-card-name"]');
  const benefits=row.querySelector('[data-testid="replacement-benefits"]');
  const button=row.querySelector('button');
  const rect=e=>e.getBoundingClientRect();
  const r=rect(row),i=rect(identity),b=rect(button),v=rect(benefits);
  const range=document.createRange();range.selectNodeContents(name);
  return {identity:i.width,cardLines:range.getClientRects().length,cardLength:name.textContent.length,benefits:v.width,row:r.width,inside:[i,b,v].every(x=>x.left>=r.left-1&&x.right<=r.right+1),overlap:i.right>b.left+1&&i.left<b.right-1&&i.bottom>b.top+1&&i.top<b.bottom-1,buttonHeight:b.height};
 }));
 for(const m of metrics){
  assert.ok(m.identity>=112, width+' crushed identity '+JSON.stringify(m));
  if(m.cardLength<=18)assert.ok(m.cardLines<=2,width+' fragmented name '+JSON.stringify(m));
  assert.ok(m.benefits>=m.row-20&&m.inside&&!m.overlap&&m.buttonHeight>0,width+' broken layout '+JSON.stringify(m));
 }
}
