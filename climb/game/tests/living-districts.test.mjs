import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRun, transition, skillDamage} from '../src/lib/game.ts';
import {boardCells, pathsFrom, cellIndex, neighbors, connected, route} from '../src/lib/battlefield.ts';
import {ENCOUNTERS} from '../src/lib/encounter-arenas.ts';
import {contractFor} from '../src/lib/district-plan.ts';
import {HYBRIDS} from '../src/lib/specializations.ts';
import {talentPoints, canLearn} from '../src/lib/expedition.ts';
import {emptyBook,migrateSave} from '../src/lib/progression.ts';

const step=(r,a)=>transition(r,a,()=>.5);
function fight(hero='glitchborn',chapter=1,id='bridge',seed=1){
 const r=step(createRun(hero,undefined,chapter),{type:'begin'});
 r.mapSeed=seed;
 r.depth=id==='guardian'?4:['gate','detour'].includes(id)?2:0;
 return step(r,{type:'visit',id});
}
test('seeded routes preserve reachable exits, drops, landmarks and free spawns across 720 rooms',()=>{
 const plans=new Map();
 for(let seed=0;seed<16;seed++)for(let ch=1;ch<=9;ch++)for(const id of ENCOUNTERS){
  const c=fight('glitchborn',ch,id,seed).combat;
  const details=JSON.stringify({seed,ch,id});
  const cells=boardCells(c),blocked=c.obstacles.map(cellIndex),actors=[c.hero,...c.enemies].map(cellIndex);
  assert.equal(new Set([...blocked,...actors]).size,blocked.length+actors.length,details);
  assert.ok(actors.every(k=>cells.some(p=>cellIndex(p)===k)),details);
  assert.ok(c.arena.props.length,details);
  assert.ok(c.arena.props.every(p=>!actors.includes(cellIndex(p))),details);
  if(id==='guardian'){
   const boss=c.enemies.find(e=>e.type==='boss');
   assert.ok(neighbors(boss).filter(p=>connected(c,boss,p)&&!blocked.includes(cellIndex(p))).length>=2,details);
  }
  if(c.arena.transit)assert.equal(c.arena.props.length,2,details);
  assert.equal(c.contract.kind,contractFor(seed,ch,id).kind,details);
  if(c.contract.kind==='drop')assert.ok(route(c,c.hero,c.contract.beacon,6).length>1,details);
  assert.ok(pathsFrom(c,c.hero,2).size>1,details);
  const empty={...c,enemies:[]};
  assert.equal(pathsFrom(empty,c.hero,54).size,cells.length-blocked.length,details);
  const key=ch+id;
  if(!plans.has(key))plans.set(key,new Set());
  plans.get(key).add(c.arena.rows.join(''));
 }
 for(const [room,layouts] of plans)assert.ok(layouts.size>=5,room);
});
test('preview and restored combat use the same floor plan and objective',()=>{
 const r=fight();
 assert.deepEqual(fight().combat,r.combat);
 const save=migrateSave({version:6,book:emptyBook(),run:structuredClone(r)}).run;
 assert.equal(save.mapSeed,r.mapSeed);
 assert.deepEqual(save.combat.arena,r.combat.arena);
 assert.deepEqual(save.combat.contract,r.combat.contract);
});
function finish(r){
 for(const e of r.combat.enemies){e.hp=1;e.poison=1;}
 return step(r,{type:'end'});
}
test('bonus eligibility ends at the announced deadline and requires victory',()=>{
 const r=fight(),c=r.combat;
 c.contract={kind:'drop',status:'open',beacon:{x:1,y:2}};
 c.round=3;
 const moved=step(r,{type:'move',position:c.contract.beacon});
 assert.equal(moved.combat.contract.status,'secured');
 assert.equal(moved.supplies,r.supplies);
 const missed=step(r,{type:'end'});
 assert.equal(missed.combat.contract.status,'failed');
 assert.equal(finish(moved).supplies,finish(missed).supplies+1);
 const timed=fight();
 timed.combat.contract={kind:'rush',status:'open'};
 timed.combat.round=5;
 const late=step(timed,{type:'end'});
 assert.equal(finish(timed).salvage,finish(late).salvage+45);
 const clean=fight();clean.combat.contract={kind:'clean',status:'open'};
 clean.combat.block=0;clean.combat.hazards=[clean.combat.hero];clean.combat.hazardDamage=1;
 const hurt=step(clean,{type:'end'});
 assert.equal(finish(clean).salvage,finish(hurt).salvage+60);
});
test('hybrids require both entry talents, consume two insight and exclude each other across reload',()=>{
 for(const t of HYBRIDS){
  let r=step(createRun(t.hero),{type:'begin'});r.insight=4;
  assert.equal(canLearn(r,t.id),false);
  for(const id of t.needs)r=step(r,{type:'learnTalent',id});
  assert.ok(canLearn(r,t.id));
  r=step(r,{type:'learnTalent',id:t.id});
  assert.equal(talentPoints(r),0);
  const other=HYBRIDS.find(h=>h.hero===t.hero&&h!==t);
  r.insight=9;
  assert.equal(canLearn(r,other.id),false);
  const saved=migrateSave({version:6,book:emptyBook(),run:r}).run;
  assert.deepEqual(saved.talents,r.talents);
  assert.equal(talentPoints(saved),5);
 }
});
function setup(id){
 const t=HYBRIDS.find(t=>t.id===id),r=fight(t.hero),c=r.combat;
 r.talents=[...t.needs,id];c.obstacles=[];delete c.arena;delete c.layout;delete c.terrain;
 c.enemies=c.enemies.slice(0,2);
 c.enemies.forEach((e,i)=>Object.assign(e,{x:4+i,y:2,hp:100,maxHp:100,assault:false,intent:[],advancing:false}));
 c.hero={x:3,y:2};c.firstStrike=false;c.memory={};return r;
}
test('Glitchborn chooses between action denial and spreading corruption',()=>{
 for(const id of ['afterimage','bloodtrail']){
  const r=setup(id);r.combat.memory.moved=1;r.combat.enemies[0].poison=2;
  const [a,b]=step(r,{type:'attack',id:1}).combat.enemies;
  assert.equal(a.jammed,id==='afterimage'?1:0);
  assert.equal(b.poison,id==='bloodtrail'?2:0);
 }
});
test('Chainbreaker refunds once or jams attackers after absorbing a hit',()=>{
 const r=setup('flywheel');r.combat.enemies[0].slow=1;
 const hit=step(step(r,{type:'guard'}),{type:'attack',id:1});
 assert.equal(hit.combat.ap,2);assert.equal(step(hit,{type:'attack',id:1}).combat.ap,1);
 const b=setup('rebound');b.combat.block=20;
 Object.assign(b.combat.enemies[0],{slow:1,intent:[b.combat.hero],intentDamage:8});
 assert.equal(step(b,{type:'end'}).combat.enemies[0].jammed,1);
});
test('Nodewalker discounts only an isolated suppressed target or interrupts a charge by moving away',()=>{
 const r=setup('backdoor');r.combat.hero.x=1;r.combat.ap=1;r.combat.enemies[0].weaken=25;
 assert.equal(step(r,{type:'attack',skill:true,id:2}),r);
 const hit=step(r,{type:'attack',skill:true,id:1});
 assert.equal(hit.combat.ap,0);assert.equal(hit.lastHits[0].damage,skillDamage(r)-4);
 const q=setup('quarantine'),e=q.combat.enemies[0];e.weaken=25;e.charge={origin:{x:e.x,y:e.y},required:10,startHp:100};
 const moved=step(q,{type:'move',position:{x:1,y:2}});
 assert.equal(moved.combat.enemies[0].interrupted,true);
});
test('Coinbroker can cash in an existing mark defensively or earn the kill payment',()=>{
 const r=setup('escrow');r.salvage=10;r.combat.enemies[0].marked=true;
 const brace=step(r,{type:'guard'});
 assert.equal(brace.salvage,0);assert.ok(brace.combat.enemies[0].jammed);assert.ok(!brace.combat.enemies[0].marked);
 const w=setup('writeoff');Object.assign(w.combat.enemies[0],{marked:true,hp:1});
 const hit=step(w,{type:'attack',id:1});assert.equal(hit.salvage,10);assert.equal(hit.combat.block,w.combat.block+5);
});
