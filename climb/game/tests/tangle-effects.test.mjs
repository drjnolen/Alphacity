import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,transition,planEnemies,same} from '../src/lib/game.ts';
import {combatFeedback} from '../src/lib/combat-feedback.ts';
import {paint,scene} from '../src/app/tangle/choreography.ts';

function setup(hero,id='bridge'){
  const run=transition(createRun(hero),{type:'begin'},()=>.5);
  run.depth=id==='guardian'?4:0;
  return transition(run,{type:'visit',id},()=>.5);
}
function render(run,action){
  const next=transition(run,action,()=>.5);
  const cue=combatFeedback(run,next,action);
  assert.ok(cue);
  const original=structuredClone({run,cue});
  const room=scene(run.combat,run.heroId);
  const sample=(ms,low)=>{
    const calls=[];
    const record=(...values)=>{assert.ok(values.every(Number.isFinite)); calls.push(values);};
    paint({quad:record,line:record},room,cue,ms,ms+2000,low);
    assert.ok(calls.length>0&&calls.length<1024);
    return calls;
  };
  for(const ms of [0,160,380,450,650,920,1100,1400]){
    sample(ms,true);
    assert.deepEqual(sample(ms,false),sample(ms,false));
  }
  assert.deepEqual({run,cue},original);
  return {cue,next};
}

test('Tangle casts use bounded, deterministic graphics without mutating the game or cue',()=>{
  for(const hero of ['glitchborn','chainbreaker','nodewalker','coinbroker']){
    const run=setup(hero);
    run.combat.hero={x:3,y:1};
    planEnemies(run.combat);
    const {cue}=render(run,{type:'attack',skill:true,id:run.combat.enemies[0].id});
    assert.equal(cue.kind,'signature');
    assert.equal(cue.tone,hero);
  }
});

test('Warrant Hound strikes from its original tile before closing, even in phase two',()=>{
  for(const phase of [1,2]){
    const run=setup('chainbreaker','guardian');
    const boss=run.combat.enemies.find(e=>e.type==='boss');
    if(phase===2)boss.hp=Math.floor(boss.maxHp/2);
    planEnemies(run.combat);
    const {cue,next}=render(run,{type:'end'});
    const hit=cue.attacks.find(a=>a.enemyId===boss.id);
    const pursuit=cue.movements.find(m=>m.enemyId===boss.id);
    assert.ok(same(hit.source,boss));
    assert.deepEqual(hit.tiles,next.combat.volleys.find(v=>v.enemyId===boss.id).tiles);
    assert.ok(pursuit.delay>hit.delay+160);
    assert.ok(pursuit.delay+500<=cue.duration);
  }
});

test('a jammed Hound cannot trigger attack or pursuit effects',()=>{
  const run=setup('coinbroker','guardian');
  const boss=run.combat.enemies.find(e=>e.type==='boss');
  boss.jammed=1;
  const {cue}=render(run,{type:'end'});
  assert.equal(cue.bossEffect,undefined);
  assert.ok(![...cue.attacks,...cue.movements].some(event=>event.enemyId===boss.id));
});
