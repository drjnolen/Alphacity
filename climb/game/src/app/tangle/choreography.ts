import type { Combat, Position } from '../../lib/game.ts';
import { projectCell, sceneBounds } from '../../lib/battlefield.ts';
import { combatArena } from '../../lib/district-arenas.ts';
import type { CombatCue } from '../../lib/combat-feedback.ts';
import type { Batch } from './light';

const amber=0xff9d47, gold=0xffdb62, mint=0x79ffab, ice=0x49dbff, white=0xfff6da;
const palette: Record<string,number> = {
  chainbreaker:0x429aff, glitchborn:0xff163e, nodewalker:ice, coinbroker:0xb754ff,
  gold, heal:mint, poison:mint, enemy:0xff5737,
};
const tau=Math.PI*2;
function noise(i:number) {
  const x=Math.sin(78.233*i+12.9898)*43758.5453;
  return x-Math.floor(x);
}
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const center=({x,y}:Position)=>({x,y:y-58});
const spot=(p:Position,q:Position,t:number)=>({x:mix(p.x,q.x,t),y:mix(p.y,q.y,t)});

// Cache projection and room dressing once per game state. All clocks are
// presentation time. Neither cosmetic randomness nor frame rate affects a roll.
export function scene(c:Combat,hero:string) {
  const bounds=sceneBounds(c);
  const project=(p:Position)=>projectCell(c,p);
  const units=c.enemies.map(e=>({
    id:e.id, pos:project(e), boss:e.type==='boss', jammed:!!e.jammed,
    color:e.faction==='Neuralifes'?0xff4c1c:e.faction==='Overlords'?gold:mint,
  }));
  const boss=units.find(u=>u.boss);
  const opening=c.round===1&&c.ap===3;
  const phase=c.enemies.find(e=>e.type==='boss')?.phase??1;
  const player=project(c.hero);
  const vents=(combatArena(c)?.props??[]).map(project);
  return {bounds,project,units,boss,phase,opening,player,vents,hero};
}

function burst(b:Batch,p:Position,t:number,color:number,count:number,spread=1) {
  if (t<0||t>=1) return;
  const power=1-t;
  b.quad(p.x,p.y,151*spread,128*spread,color,power**4*.7);
  b.quad(p.x,p.y,113*spread,9,white,power**5);
  for (let i=0;i<count;i++) {
    const a=noise(i)*tau, r=(12+(1-power**3)*(32+noise(i+22)*85))*spread;
    const x=p.x+Math.cos(a)*r, y=p.y+Math.sin(a)*r*.8+t*t*59;
    b.quad(x,y,1+11*power*noise(i+51),1.6,i%3?color:white,power,-1,a+t*t);
    if (i%4===0) b.quad(x,y,17,17,color,power*.8);
  }
}

function arc(b:Batch,p:Position,q:Position,t:number,color:number,seed:number) {
  let x=p.x,y=p.y;
  for(let i=1;i<=14;i++) {
    const a=i/14, w=22*Math.sin(a*Math.PI);
    const X=mix(p.x,q.x,a)+(noise(i+seed)-.5)*w;
    const Y=mix(p.y,q.y,a)+(noise(i+seed+65)-.5)*w*1.7-w*.55;
    b.line(x,y,X,Y,12,color,t*.26);
    b.line(x,y,X,Y,4,color,t*.78);
    b.line(x,y,X,Y,1.45,white,t);
    x=X;y=Y;
  }
}

function cast(b:Batch,s:ReturnType<typeof scene>,cue:CombatCue,ms:number,low:boolean) {
  const {project}=s, color=palette[cue.tone]??gold;
  const signature=cue.kind==='signature', release=signature?380:190;
  const p=center(project(cue.source)), floor=project(cue.target), q=center(floor);
  const wind=clamp(ms/release), t=clamp((ms-release)/(signature?690:510)), power=1-t;
  const hand={x:p.x+(p.x<q.x?26:-26),y:p.y-9};
  const charge=Math.sin(Math.PI*wind*.74)*power**5*.8;
  b.quad(hand.x,hand.y,125,110,color,charge);
  b.quad(hand.x,hand.y,32,32,white,charge);
  for(let i=0;i<(signature?16:6);i++) {
    const a=i*2.4+wind*1.8, r=12+80*((noise(i)+1-wind)%1);
    b.quad(hand.x+Math.cos(a)*r,hand.y+Math.sin(a)*r,6,1.4,color,charge,-1,a);
  }
  if (cue.tone==='nodewalker') {
    // The conductive path forks only to enemies actually struck by the ability.
    const spark=clamp((wind-.64)*3)*power*(Math.hypot(hand.x-q.x,hand.y-q.y)<78 ? .59 : 1);
    arc(b,hand,spot(hand,q,clamp((wind-.64)*3)),spark,ice,Math.floor(ms/62));
    for (const hit of cue.impacts) if (hit.enemyId!==undefined&&hit.text.startsWith('−')) {
      const end=center(project(hit.position));
      if (end.x!==q.x||end.y!==q.y) arc(b,q,end,wind===1?power:0,0xeaff30,hit.enemyId+Math.floor(ms/48));
      for(let i=0;i<6;i++) {
        const a=i*tau/6+t, r=62-23*wind+t*37;
        b.line(end.x+Math.cos(a)*r,end.y+Math.sin(a)*r,end.x+Math.cos(a+1)*r,end.y+Math.sin(a+1)*r,2,0xeaff38,spark);
      }
    }
  } else if (cue.tone==='glitchborn') {
    for(let j=0;j<(signature?3:1);j++) {
      const a=clamp((wind-.56)*1.5+t*3-j*.49);
      for(let i=0;i<20;i++){
        const u=i/20, fade=clamp(1-(a-u)*1.6)*power;
        if (u>a) break;
        const slope=j===1?-1:1;
        const x=q.x+(u-.5)*151, y=q.y+(j-1)*14-slope*118*(u-.5)-17*Math.sin(u*Math.PI);
        const angle=Math.atan2(-118*slope-53*Math.cos(u*Math.PI),151);
        b.quad(x,y,10,16,color,fade*.42,0,angle);
        b.quad(x,y,6,1+5*Math.sin(u*Math.PI),color,fade,-1,angle);
        b.quad(x,y,6,1.5,white,fade,-1,angle);
      }
    }
    for(let i=0;i<30;i++){
      const u=clamp(wind+noise(i)*.38-.38);
      b.quad(mix(p.x,q.x,u)+(noise(i+3)-.5)*94,mix(p.y,q.y,u)+(noise(i)-.5)*116,
        3+noise(i+10)*18,i%3?1:3,color,charge*.82,-1);
    }
  } else if(cue.tone==='chainbreaker') {
    const end=spot(hand,q,wind**3);
    b.line(hand.x,hand.y,end.x,end.y,15,color,charge*.54);
    b.line(hand.x,hand.y,end.x,end.y,5,amber,charge);
    if (wind===1) {
      for(let j=0;j<3;j++) {
        const r=25+135*(1-power**3)-j*22;
        if(r>0)b.quad(floor.x,floor.y,r,r*.5,j===1?amber:ice,power,.089);
      }
      for (let i=0;i<10;i++) {
        let {x,y}=floor;
        for(let k=1;k<=4;k++){
          const a=i*tau/10+noise(i*7+k)*.52;
          const r=k*25*(1-power**6);
          const X=floor.x+Math.cos(a)*r,Y=floor.y+Math.sin(a)*r*.5;
          b.line(x,y,X,Y,4-k*.7,amber,power);x=X;y=Y;
        }
      }
    }
  } else {
    const end=spot(hand,q,wind);
    end.y-=60*Math.sin(Math.PI*wind);
    b.quad(end.x,end.y,43,43,gold,charge);
    b.quad(end.x,end.y,16,16,white,charge,.25);
    // A collapsing gravity well with independently spinning coins.
    for(let i=0;i<(signature?12:5);i++) {
      const a=i*2.4+ms/186, r=95-48*wind+72*t;
      const x=q.x+r*Math.cos(a),y=q.y+r*.55*Math.sin(a)+(i%3-1)*35*power;
      b.quad(x,y,8*Math.abs(Math.cos(a*2))+2,11,gold,wind*power,.3,a);
      b.quad(x,y,32,32,color,wind*power*.46);
    }
    for(let i=0;i<3;i++) {
      const r=105-48*wind+50*t;
      b.quad(q.x,q.y,r,r*.4,color,power*wind,.072,i*1.05+t);
    }
  }
  if (wind===1) burst(b,q,t,color,low?12:signature?48:26,signature?1.15:.75);
}

export function paint(b:Batch,s:ReturnType<typeof scene>,cue:CombatCue|null,ms:number,age:number,low:boolean) {
  const {quad,line}=b;
  const {player,boss,phase,units,vents,project,bounds}=s;
  const time=age/1000, pulse=.5+.5*Math.sin(time*3);
  const heroColor=palette[s.hero];
  const moving=cue?.destination;
  if (!moving) {
    quad(player.x,player.y,104,50,heroColor,.5+pulse*.2);
    quad(player.x,player.y,43,19,heroColor,.54,.114);
    if (!cue) {
      // The weapon sockets follow the four atlas poses at native board scale.
      const [x,y,light]=s.hero==='glitchborn'?[-32,-34,heroColor]
        :s.hero==='chainbreaker'?[27,-30,ice]
        :s.hero==='nodewalker'?[32,-78,0xffed44]:[26,-85,gold];
      quad(player.x+x,player.y+y,28,28,light,.48+pulse*.29);
      if (s.hero==='glitchborn') {
        line(player.x+28,player.y-43,player.x+42,player.y-22,2,heroColor,.63+pulse*.25);
      } else if(s.hero==='coinbroker'||s.hero==='nodewalker') {
        quad(player.x+x,player.y+y,10+2*pulse,10+2*pulse,light,.5,.13);
      }
    }
  }
  for(const u of units) {
    if(cue?.movements.some(m=>m.enemyId===u.id&&ms>=m.delay)||cue?.impacts.some(h=>h.enemyId===u.id&&h.killed&&ms>h.delay))continue;
    const {x,y}=u.pos;
    const col=u.jammed?0xca89ff:u.color;
    quad(x,y,85,34,col,.3);
    if(u.boss&&!u.jammed) {
      const c=phase>1?0xff5125:mint;
      if (cue?.movements.some(m=>m.enemyId===u.id&&ms>=m.delay-150))continue;
      quad(x-47,y-54,29,20,c,.86);
      quad(x-47,y-54,61,3,c,.47+pulse*.34);
      for(let j=0;j<3;j++) {
        const a=time*.92+j*tau/3;
        for(let i=0;i<12;i++) {
          const angle=a+i*.1;
          quad(x+Math.cos(angle)*55,y+Math.sin(angle)*24,3.7,1.5,c,.65,-1,Math.atan2(24*Math.cos(angle),-55*Math.sin(angle)));
        }
      }
      if(s.opening&&age>=285&&age<1300&&phase===1) burst(b,u.pos,(age-285)/1015,mint,32,1.5);
    }
  }
  for(const v of vents) {
    quad(v.x,v.y-9,95,66,amber,.25+pulse*.08);
    for(let i=0;i<7;i++) {
      const f=(i/7+time*.27)%1;
      quad(v.x-25+f*22+Math.sin(i+time)*10,v.y-28-135*f,25+f*56,47+f*67,0x94dcea,.11*Math.sin(f*Math.PI));
    }
  }
  // Dust in the shaft of light, with drifting hot cinders above the tracks.
  for(let i=0;i<(low?26:85);i++){
    const f=(noise(i)+time*(.04+.05*noise(i+34)))%1;
    const x=bounds.x+noise(i+10)*bounds.width+f*61,y=bounds.y+bounds.height*(1-f);
    const col=i%3?amber:ice,a=.58*Math.sin(Math.PI*f)**2;
    quad(x,y,1.2,2.9,col,a,-1,.44);
    if(i%2===0)quad(x,y,13,13,col,a);
  }
  if (!cue) return;
  if (cue.kind==='strike'||cue.kind==='signature') cast(b,s,cue,ms,low);
  if (cue.kind==='guard'||cue.kind==='heal') {
    const t=clamp(ms/740), col=cue.kind==='guard'?gold:mint;
    for(let i=0;i<12;i++){
      const a=i*tau/12+t,x=player.x+Math.cos(a)*45,y=player.y+Math.sin(a)*21;
      line(x,y,x,y-110*t,4,col,1-t);
      quad(player.x,player.y-i*9*t,46,22,col,(1-t)*.45,.12);
    }
  }
  for (const m of cue.movements) {
    const t=(ms-m.delay)/500;
    if(t>=0&&t<=1)burst(b,project(m.target),1-t,units.find(u=>u.id===m.enemyId)?.color??amber,9,.34);
  }
  if(cue.path?.length) {
    const path=cue.path;
    for(let i=1;i<path.length;i++) {
      const p=project(path[i-1]),q=project(path[i]),f=ms/cue.duration*(path.length-1)-i+1;
      if (f<0||f>2)continue;
      if(Math.hypot(p.x-q.x,p.y-q.y)<180) {
        const end=spot(p,q,clamp(f));
        line(p.x,p.y,end.x,end.y,6,heroColor,1-f/2);
      }
      burst(b,q,f-1,heroColor,8,.35);
    }
  }
  for (const attack of cue.attacks) {
    const p=center(project(attack.source)), t=(ms-attack.delay)/580;
    if (t<-.38||t>1)continue;
    const col=attack.boss?(phase>1?0xff4a17:mint):units.find(u=>u.id===attack.enemyId)?.color??0xff6531;
    quad(p.x,p.y,102,90,col,1-Math.abs(t)*1.7);
    for (const tile of attack.tiles) {
      const q=project(tile),r=clamp((t-.28)/.72);
      if (attack.boss) {
        // Scan rings bracket only the announced cells, including misses.
        if(t<.27)line(p.x-44,p.y,q.x,q.y,1.5,col,.52);
        quad(q.x,q.y,45-22*clamp(t*4)+45*r,23-11*clamp(t*4)+22*r,col,1-r,.12);
        if(t>.28)line(q.x,q.y,q.x,q.y-119*r,7,col,1-r);
      } else if(t>=0) {
        const end=spot(p,q,clamp(t*3.5));
        line(p.x,p.y,end.x,end.y,9,col,.37*(1-r)**3);
        line(p.x,p.y,end.x,end.y,2.5,white,(1-r)**4);
      }
      if(t>.28)burst(b,q,r,col,low?4:9,.48);
    }
  }
  for(const h of cue.impacts) {
    const q=project(h.position);
    if(h.killed)burst(b,center(q),(ms-h.delay-90)/550,amber,low?20:53,1.05);
    else if(h.tone==='enemy'||h.tone==='poison')burst(b,center(q),(ms-h.delay)/525,palette[h.tone],20,.7);
  }
  if (boss&&cue.phaseChange&&ms>250) {
    const t=clamp((ms-250)/590);
    quad(boss.pos.x,boss.pos.y,270*t,136*t,0xff3613,1-t,.06);
    if(t>0)burst(b,center(boss.pos),t,0xff451a,55,1.4);
  }
}
