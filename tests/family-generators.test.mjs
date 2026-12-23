import test from "node:test";
import assert from "node:assert/strict";
import {GENERATORS,GENERATORS_HOME,canUseGenerators,generatorDestination,generatorNavTab,generatorLabel} from "../src/familyGenerators.mjs";
test("generator menu is administrative only, including existing deputy permissions",()=>{
 for(const rola of ["admin","zastepca"])assert.equal(canUseGenerators({rola}),true);
 for(const user of [null,{}, {rola:"czlonek"}, {rola:"guest"},{rola:"ADMIN"}]){
  assert.equal(canUseGenerators(user),false);
  for(const g of GENERATORS)assert.equal(generatorDestination(user,g.id,"event"),null);
 }
});
test("four tiles retain existing routes and exchange types",()=>{
 const user={rola:"admin"};
 assert.equal(GENERATORS.length,4);
 for(const type of ["złote","diamentowe","event"]){
  assert.deepEqual(generatorDestination(user,"v1",type),{tab:"wynik",type});
  assert.deepEqual(generatorDestination(user,"v3",type),{tab:"wynikV3",type});
  assert.deepEqual(generatorDestination(user,"v4",type),{tab:"wynikV4",type:type==="event"?"złote":type});
  assert.deepEqual(generatorDestination(user,"event-v4",type),{tab:"wynikV4",type:"event"});
 }
 assert.equal(generatorDestination(user,"invalid","event"),null);
});
test("active navigation and labels do not affect active exchange or other tabs",()=>{
 for(const g of GENERATORS)assert.equal(generatorNavTab(g.tab),GENERATORS_HOME);
 for(const tab of ["aktywna","command","walki","testy","generatory"])assert.equal(generatorNavTab(tab),tab);
 assert.equal(generatorLabel("wynikV4","event"),"EVENT V4");
 assert.equal(generatorLabel("wynikV4","złote"),"V4");
});
