import {useMemo} from 'react';
import {Crosshair, MapPin, Shield, TriangleAlert} from 'lucide-react';
import {availableNodes, transition, type Combat, type Run} from '@/lib/game';
import {boardCells, terrainCell, terrainName, tileLabel} from '@/lib/battlefield';
import {contractInfo, mapCode} from '@/lib/district-plan';

export function Scout({run,selected}:{run:Run;selected:string}){
 const c=useMemo(()=>availableNodes(run).some(n=>n.id===selected)
   ?transition(run,{type:'visit',id:selected},()=>.5).combat:null,[run,selected]);
 if(!c?.arena)return null;
 const contract=c.contract&&contractInfo(c.contract);
 return <div className="route-scout">
  <svg viewBox="-1 -1 91 61" role="img" aria-label="Scouted battlefield. Blue is your entry, red marks enemies, gold marks the drop.">
   {boardCells(c).map(p=>{
    const same=(q:{x:number;y:number})=>p.x===q.x&&p.y===q.y;
    const cell=terrainCell(c.terrain,p);
    const color=same(c.hero)?'#86eeff':c.enemies.some(same)?'#ff8271':c.contract?.beacon&&same(c.contract.beacon)?'#ffd078':c.obstacles.some(same)?'#172837':cell.stair?'#c4d6e6':['#40576a','#627c90','#85a4bb'][cell.height];
    return <rect key={tileLabel(p)} x={p.x*10} y={p.y*10} width="8" height="8" rx="1.3" fill={color}/>;
   })}
  </svg>
  <div><b>{terrainName(c.terrain)} · {c.enemies.length} hostiles</b>
   <span>{c.arena.feature}</span>
   {contract&&<small>{contract.goal} · +{contract.prize}</small>}
  </div>
 </div>;
}
export function Mission({combat:c}:{combat:Combat}){
 const job=c.contract;
 if(!job)return null;
 const info=contractInfo(job);
 return <div className={'field-contract '+job.status}>
  {job.beacon?<MapPin size={16}/>:<Crosshair size={16}/>}
  <b>{info.name}</b>
  <span>{job.status==='open'?info.goal+(job.beacon?' · '+tileLabel(job.beacon):''):job.status==='secured'?'Recovered · win to collect':'Bonus missed'}</span>
  <strong>+{info.prize}</strong>
 </div>;
}
export function Forecast({run}:{run:Run}){
 const result=useMemo(()=>transition(run,{type:'end'},()=>.5),[run]);
 const loss=run.hp-result.hp,revived=!run.phoenixUsed&&result.phoenixUsed;
 const warning=revived||loss>0;
 return <div className={'turn-forecast'+(warning?' exposed':'')} aria-live="polite">
  {warning?<TriangleAlert size={15}/>:<Shield size={15}/>}
  <span>If you end now</span>
  <b>{result.mode==='reward'?'Corruption wins':result.hp<=0?'Lethal':revived?'Core triggers':loss>0?'−'+loss+' HP':'No HP loss'}</b>
  <small>Before crits</small>
 </div>;
}
export function MapCode({run}:{run:Run}){
 return run.mapSeed===undefined?null:<span className="map-code">Route {mapCode(run.mapSeed)}</span>;
}
