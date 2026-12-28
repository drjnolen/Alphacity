'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../asunder/world.js');
require('../asunder/engine.js');
const {Game,enemies}=Defense;

function rifle(level,branch=0){
  const kills=[];
  const g=new Game(WORLD.path,WORLD.slots,event=>{
    if(event.kind==='kill')kills.push(event);
  });
  g.credits=1000;
  assert.ok(g.build(0,'glitch'));
  const t=g.at(0);
  while(t.level<level)assert.ok(g.upgrade(0,branch));
  assert.ok(g.start());
  assert.equal(t.executes,0);
  return {g,t,kills};
}

// First volley against an unmodified, 72 HP audit drone.
{
  const {g,t,kills}=rifle(1);
  g.update(1/30);
  assert.equal(g.stats(t).interval,1.15);
  assert.equal(kills.length,1);
  assert.equal(kills[0].enemy.type,'drone');
  assert.equal(kills[0].executed,false);
  assert.equal(t.executes,0);
}
for(const [level,threshold] of [[2,100],[3,180]]){
  const {g,t,kills}=rifle(level);
  const stats=g.stats(t);
  assert.equal(stats.interval,1.08);
  for(const [type,after,expected] of [
    ['tank',threshold+1,'survive'],
    ['tank',threshold,'survive'],
    ['tank',threshold-1,'execute'],
    ['tank',1,'execute'],
    ['tank',0,'kill'],
    ['tank',-30,'kill'],
    ['boss',1,'survive'],
  ]){
    const e=g._spawn(type);
    // Armor on tanks and bosses makes these checks cover piercing too.
    e.maxHp=1000;e.hp=stats.damage+after;e.shield=0;
    const credits=g.credits,prev=t.kills,count=t.executes;
    g._fire(t);
    if(expected==='survive'){
      assert.equal(e.hp,after);
      assert.equal(g.credits,credits);
      assert.equal(t.kills,prev);
    }else{
      assert.equal(e.hp,0);
      assert.equal(g.credits,credits+enemies[type].reward);
      assert.equal(t.kills,prev+1);
      assert.equal(kills.at(-1).executed,expected==='execute');
    }
    assert.equal(t.executes,count+Number(expected==='execute'));
    assert.equal(kills.length,t.kills);
    g.enemies.length=0;
  }
  // Compute the threshold after resolving shield absorption.
  const ward=g._spawn('warden');
  ward.maxHp=1000;ward.hp=stats.damage+threshold-1;ward.shield=50;
  g._fire(t);
  assert.equal(ward.hp,threshold+49);
  assert.equal(ward.shield,0);
  const snap=g.save();
  const load=()=>new Game(WORLD.path,WORLD.slots,null,'normal',snap);
  assert.equal(load().at(0).executes,2);
  delete snap.towers[0].executes;
  const old=load();
  assert.equal(old.at(0).executes,0);
  old.enemies[0].hp=stats.damage+1;
  old._fire(old.at(0));
  assert.equal(old.at(0).executes,1);
}
for(const level of [2,3]){
  const {g,t}=rifle(level,1);
  const stats=g.stats(t);
  assert.equal(stats.interval,.5);
  assert.equal(stats.execute,undefined);
  const a=g._spawn('tank'),b=g._spawn('tank');
  a.hp=b.hp=500;a.slow=1;b.mark=1;
  g._fire(t);
  assert.equal(a.hp,500-stats.damage*1.35);
  assert.equal(b.hp,500-(level===3?stats.damage*1.35:0));
}
console.log('Passed Glitchborn base damage, execution, immunity, tracking, saves and dual fire.');
