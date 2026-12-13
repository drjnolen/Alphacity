import type { Position } from './game.ts';
import { cellIndex, connected, neighbors, terrainCell, type TerrainId } from './battlefield.ts';
import type { DistrictArena } from './district-arenas.ts';

// Domain separation keeps changes in one room from rerolling later rooms or combat dice.
export function roomDice(seed:number, chapter:number, node:string, stream:string) {
  let state=2166136261;
  for(const ch of [seed,chapter,node,stream].join('/')) state=Math.imul(state^ch.charCodeAt(0),16777619);
  return () => {
    state=(state+0x6d2b79f5)|0;
    let t=Math.imul(state^(state>>>15),1|state);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

export function shuffled<T>(items:T[],random:()=>number) {
  const result=items.slice();
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

export function joined(arena:DistrictArena,terrain:TerrainId) {
  const context={arena,terrain},queue=[{x:0,y:2}],seen=new Set([cellIndex(queue[0])]);
  for(let i=0;i<queue.length;i++) for(const q of neighbors(queue[i])){
    const k=cellIndex(q);
    if(!seen.has(k)&&connected(context,queue[i],q)){seen.add(k);queue.push(q);}
  }
  return seen.size===arena.rows.join('').split('.').length-1;
}

// Excavate side passages and break existing ledges. Never sever the original
// district's stair network, remove both approach lanes or build an isolated tile.
export function carve(arena:DistrictArena,terrain:TerrainId,random:()=>number,intro:boolean) {
  const candidates=arena.rows.flatMap((row,y)=>[...row].map((_,x)=>({x,y})))
    .filter(p=>!(intro&&p.x<=4&&p.y<=1)&&p.y!==2&&p.y!==3&&p.x>0&&!terrainCell(terrain,p).stair);
  let edits=3+Math.floor(random()*5);
  for(const p of shuffled(candidates,random)){
    const {x,y}=p,row=arena.rows[y],adding=row[x]==='-';
    const around=neighbors(p).filter(q=>arena.rows[q.y][q.x]==='.');
    if(around.length<2)continue;
    arena.rows[y]=row.slice(0,x)+(adding?'.':'-')+row.slice(x+1);
    if(!joined(arena,terrain))arena.rows[y]=row;
    else if(!--edits)break;
  }
}

export const CONTRACTS=[
  {name:'Dead drop',goal:'Reach the beacon by round 3',prize:'1 supply',kind:'drop'},
  {name:'Blackout',goal:'Win by the end of round 5',prize:'45 credits',kind:'rush'},
  {name:'Clean escape',goal:'Win without losing health',prize:'60 credits',kind:'clean'},
] as const;
export type Contract={kind:typeof CONTRACTS[number]['kind'];beacon?:Position;status:'open'|'failed'|'secured'};
export function contractFor(seed:number, chapter:number, node:string){
  const slot=['bridge','garden','gate','detour','guardian'].indexOf(node);
  const order=shuffled([...CONTRACTS],roomDice(seed,chapter,'contracts','order'));
  return order[(slot+3)%3];
}
export const contractInfo=(contract:Contract)=>CONTRACTS.find(item=>item.kind===contract.kind)!;
export const mapCode=(seed:number)=>seed.toString(36).toUpperCase().padStart(7,'0');
