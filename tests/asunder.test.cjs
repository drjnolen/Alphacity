'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../asunder/world.js');
require('../asunder/engine.js');
const {Game}=Defense;
const create=(mode='normal',saved=null,emit=null)=>new Game(
  MAPS.tangle.path,MAPS.tangle.slots,emit,mode,saved,'tangle'
);
const tick=1/30;

// Two overlapping Siege engines still deal full splash damage to each
// target. Both must wait 27 full ticks after the stun wears off.
{
  const g=create();
  g.start();
  g.spawned=g.waves[0].total;
  const a=g._spawn('tank'), b=g._spawn('tank');
  a.hp=b.hp=6000;
  const gun={type:'chain',level:3,branch:1,slot:0,x:a.x,y:a.y,target:'first',cd:0};
  const second={...gun,slot:1};
  g._fire(gun);
  for(const enemy of [a,b]){
    assert.equal(enemy.stun,.55);
    assert.equal(enemy.hp,5670);
  }
  g.update(10*tick);
  const left=a.stun;
  const fresh=g._spawn('tank');
  fresh.hp=6000;
  g._fire(second);
  assert.equal(fresh.stun,.55);
  for(const enemy of [a,b]){
    assert.equal(enemy.stun,left);
    assert.equal(enemy.hp,5340);
  }
  g.update(7*tick);
  assert.equal(a.stun,0);
  assert.equal(a.distance,0);
  assert.equal(a.staggerCD,27);
  g.update(26*tick);
  g._fire(gun);
  assert.equal(a.stun,0);
  assert.ok(a.distance>0);
  g.update(tick);
  g._fire(second);
  assert.equal(a.stun,.55);
  assert.equal(fresh.stun,0);
  assert.ok(g.pulse());
  assert.equal(a.stun,2);
  g._fire(gun);
  assert.equal(a.stun,2);
}

// Even with a hit every tick, enemies get all 27 recovery ticks after
// each actual stun. Check both tiers and the shorter boss stun at 3x.
for(const [type,level,frozen] of [['tank',2,11],['tank',3,17],['boss',2,4],['boss',3,6]]){
  let g=create();
  g.start();
  g.spawned=g.waves[0].total;
  const e=g._spawn(type);
  e.hp=e.maxHp=1000000;
  const gun={type:'chain',level,branch:1,slot:0};
  const stats=g.stats(gun);
  let moved=0;
  const period=frozen+27;
  for(let i=0;i<period*5;i++){
    const unit=g.enemies[0];
    const before=unit.distance;
    g._damage(gun,stats,unit);
    assert.equal(unit.stun>0,i%period<frozen);
    g.update(tick/3,3);
    if(unit.distance>before)moved++;
    if(i===3||i===frozen+7)g=create('normal',g.save());
  }
  assert.equal(moved,5*27);
}

// A single minion and a real upgraded artillery emplacement at wave 3.
function encounter(mode){
  const g=create(mode);
  assert.ok(g.build(0,'chain'));
  assert.ok(g.upgrade(0,1));
  g.wave=3;
  g.start();
  g.at(0).cd=10;
  g.spawned=g.waves[2].total;
  g._spawn('tank');
  return g;
}
for(const [mode,seconds] of [['normal',3],['hard',2]]){
  for(const speed of [1,2,3]){
    const g=encounter(mode);
    assert.equal(g.raidWave(1),false);
    assert.equal(g.raidWave(2),false);
    assert.equal(g.raidWave(12),false);
    g.update(tick/speed,speed);
    assert.deepEqual(g.charge,{slot:0,ticks:seconds*30});
    assert.equal(g.protect(1),false);
    assert.equal(g.sell(0),false);
    g.update(1,speed);
    const events=[];
    const missed=create(mode,g.save(),e=>events.push(e.kind));
    assert.deepEqual(missed.charge,g.charge);
    g.update(seconds-1-tick,speed);
    assert.equal(g.charge.ticks,1);
    assert.ok(g.protect(0));
    assert.equal(g.protect(0),false);
    assert.equal(g.deflected,1);
    const before=g.time;
    g.update(1,speed);
    assert.ok(Math.abs(g.time-before-speed)<1e-9);
    assert.equal(g.charge,null);
    assert.equal(g.lost,0);

    missed.update(seconds-1,speed);
    assert.equal(missed.charge,null);
    assert.equal(missed.lost,1);
    assert.equal(missed.protect(0),false);
    assert.ok(missed.at(0).disabled);
    assert.ok(create(mode,missed.save()).at(0).disabled);
    const legacy=missed.save();
    delete legacy.towers[0].disabled;
    legacy.towers[0].wrecked=true;
    assert.deepEqual(create(mode,legacy).save(),missed.save());
    assert.equal(missed.sell(0),false);
    missed.credits=500;
    assert.equal(missed.upgrade(0,1),false);
    const tower=missed.at(0);
    const target=missed.enemies[0];
    Object.assign(tower,{x:target.x,y:target.y,cd:0});
    missed.update(.5,speed);
    assert.deepEqual(events,['disable']);
    target.hp=0;
    missed._removeDead();
    assert.equal(missed.phase,'draft');
    assert.equal(tower.disabled,false);
    assert.equal(tower.level,2);
    assert.equal(tower.branch,1);
    assert.equal(missed.credits,570);
    assert.ok(missed.choose(missed.choices[0]));
    missed.start();
    missed._spawn('tank');
    missed.update(tick);
    assert.ok(events.includes('shot'));
  }
}
// A planted charge survives loss of its source but never crosses waves.
{
  const g=encounter('normal');
  g.update(tick);
  const next=g._spawn('drone');
  g.enemies[0].hp=0;
  g.update(tick);
  assert.ok(g.charge);
  next.hp=0;
  g.update(tick);
  assert.equal(g.charge,null);
  assert.equal(g.lost,0);
}
{
  const g=encounter('hard');
  g.update(tick);
  const saved=g.save();
  const valid=value=>Defense.validSave(value,'tangle',MAPS.tangle.slots.length);
  assert.ok(valid(saved));
  const legacy={...saved};
  delete legacy.sector;
  delete legacy.charge;
  assert.ok(valid(legacy));
  for(const invalid of [null,{}, {...saved,sector:'city'}, {...saved,wave:999}, {...saved,towers:[null]},
    {...saved,enemies:[{type:'unknown'}]}, {...saved,charge:{slot:500,ticks:3}}, {...saved,choices:['unknown']}]) {
    assert.equal(valid(invalid),false);
  }
}
console.log('Passed artillery cooldown, EMP, charge timing, saves, deflection and reactivation tests.');
