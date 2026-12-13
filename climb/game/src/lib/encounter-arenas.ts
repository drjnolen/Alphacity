import { carve, joined, roomDice, shuffled } from './district-plan.ts';
import { arenaFor, type DistrictArena } from './district-arenas.ts';
import { terrainForChapter, terrainCell, boardCells, type TerrainId } from './battlefield.ts';
import type { Position } from './game.ts';

export const ENCOUNTERS=['bridge','garden','gate','detour','guardian'] as const;
const MASKS=[
 ['.....----','.......--','.........','.........','---......','-----....'],
 ['---------','.........','.........','.........','---------','---------'],
 ['---...---','---...---','.........','.........','---...---','---...---'],
 ['..--...--','..---..--','.........','.........','..--...--','..---..--'],
 ['.........','.........','...---...','...---...','...---...','.........'],
 ['......---','.........','...--....','.........','.........','---......'],
 ['--.....--','--.....--','.........','.........','---...---','---...---'],
 ['..-----..','.........','.........','.........','..-----..','..-----..'],
 ['------...','---......','.........','.........','---......','------...'],
];
// Explicit geography per named route. Each district uses five different footprints.
const SHAPES=[[0,1,2,3,8],[2,1,5,7,4],[5,3,8,1,2],[6,1,4,3,8],[1,3,2,0,4],[3,8,2,1,5],[7,1,2,3,6],[4,1,5,0,8],[8,1,4,3,2]];
const ROOMS=[
 ['Shelter junction','Abandoned rail platform','Warrant barricade','Rat-run service fingers','Hound tracking chamber'],
 ['Exchange crossroads','Off-chain trading aisle','Liquidation vault','Ticker courtyards','Debt tribunal'],
 ['Split assembly floor','Geothermal intake docks','Siege loading ramp','Scrap conveyor lane','Titan furnace crucible'],
 ['Dish approach hub','Narrow signal trench','Censor battery horseshoe','Cable-run maintenance fingers','Censor Prime command dais'],
 ['Cold-storage corridor','Server catacomb branches','Deletion checkpoint','Legacy-stack junction','Erasure core chamber'],
 ['Container dock fingers','Crane loading ramp','Boarding checkpoint','Dry-dock channel','Lockjaw cannon deck'],
 ['Garden gate courts','Loyalty promenade','Devotion checkpoint','Synthetic orchard paths','Curator compliance pavilion'],
 ['Intake horseshoe','Recalibration corridor','Neural execution wing','Patient-transfer junction','Judicator sentencing dais'],
 ['Onyx ascent','Dynasty causeway','Praetorian barricade','Executive gallery wings','Sovereign throne nexus'],
];
const key=(p:Position)=>`${p.x},${p.y}`;
export function encounterArena(chapter:number,nodeId:string,seed?:number):{arena:DistrictArena;terrain:TerrainId}{
 const index=Math.max(0,ENCOUNTERS.indexOf(nodeId as typeof ENCOUNTERS[number])),base=arenaFor(chapter)!,rows=MASKS[SHAPES[chapter-1][index]];
 const arena:DistrictArena={...base,rows:[...rows],props:[],name:ROOMS[chapter-1][index]};
 const options=[terrainForChapter(chapter),...(['concourse','terraces','gantry','flat'] as TerrainId[])];
 const unique=[...new Set([...(index===1?['flat' as TerrainId]:index===3?['gantry' as TerrainId,'concourse' as TerrainId]:[]),...options])];
 // Select a real elevation scheme only when every floor tile connects through stairs.
 const dice=roomDice(seed??0,chapter,nodeId,'terrain');
 const intro=chapter===1&&index===0;
 const optionsByRoute=seed===undefined||intro?unique:shuffled<TerrainId>(unique.filter(t=>t!=='flat'),dice).concat('flat');
 const terrain=optionsByRoute.find(t=>joined(arena,t))??'flat';
 if(seed!==undefined)carve(arena,terrain,dice,intro);
 const floor=boardCells({arena});
 const candidates=floor.filter(p=>!terrainCell(terrain,p).stair&&!(p.x===0&&p.y===2));
 base.props.forEach((p,i)=>{
  const target=seed===undefined||intro
   ?{x:(p.x+index*2+i)%9,y:(p.y+index)%6}
   :{x:base.transit?(i?6:1):2+Math.floor(dice()*5),y:Math.floor(dice()*6)};
  const distance=(q:Position)=>Math.abs(q.x-target.x)+Math.abs(q.y-target.y);
  const chosen=candidates.filter(q=>!arena.props.some(v=>key(v)===key(q))).sort((a,b)=>distance(a)-distance(b))[0];
  if(chosen)arena.props.push(chosen);
 });
 if(base.transit)arena.description=`Linked ${base.transit==='lift'?'elevators':'rat-run tunnels'} at ${arena.props.map(p=>`${'ABCDEFGHI'[p.x]}${p.y+1}`).join(' and ')} connect this ${index===4?'commander chamber':'route'}. Crossing costs one movement step.`;
 else arena.description=`${ROOMS[chapter-1][index]}. ${base.description}`;
 return {arena,terrain};
}
