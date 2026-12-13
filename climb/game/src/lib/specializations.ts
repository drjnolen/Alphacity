import type { HeroId } from './game.ts';

export type Hybrid = {
  id:string;
  hero:HeroId;
  name:string;
  text:string;
  needs:[string,string];
};
export const HYBRIDS:Hybrid[]=[
  {hero:'glitchborn',id:'afterimage',name:'Afterimage',needs:['momentum','residue'],
   text:'Once per round, move then hit a corrupted target to jam its next turn. Consumes all corruption before Catalyst.'},
  {hero:'glitchborn',id:'bloodtrail',name:'Red trail',needs:['momentum','residue'],
   text:'Move, then land a basic hit to spread 2 turns of corruption to other enemies within 2 tiles. Once per round.'},
  {hero:'chainbreaker',id:'flywheel',name:'Flywheel',needs:['coil','drag'],
   text:'Once per round, Brace then hit a slowed enemy to refund 1 AP. Keeping the guard or spending it on a follow-up is up to you.'},
  {hero:'chainbreaker',id:'rebound',name:'Rebound',needs:['coil','drag'],
   text:'Block 6 or more damage in one enemy turn to jam all slowed attackers next round. Slow must be applied before ending your turn.'},
  {hero:'nodewalker',id:'quarantine',name:'Quarantine',needs:['suppress','airgap'],
   text:'The first time Air gap triggers each round, raise existing suppression to at least 40% and interrupt those enemies’ charged attacks.'},
  {hero:'nodewalker',id:'backdoor',name:'Backdoor',needs:['suppress','airgap'],
   text:'With no enemy within 2 tiles, Fork Bomb costs 1 AP against a suppressed target. It deals 4 less primary damage and overrides Overdrive.'},
  {hero:'coinbroker',id:'escrow',name:'Escrow',needs:['levy','collateral'],
   text:'Once per round, Brace spends 10 credits to jam the nearest unjammed marked enemy. This clears its mark, letting you mark it again.'},
  {hero:'coinbroker',id:'writeoff',name:'Write-off',needs:['levy','collateral'],
   text:'A primary hit that kills a previously marked target pays 10 credits and grants 5 guard. Spend that guard or finish another target.'},
];
export const HYBRID_COST=2;
export const hybridFor=(id:string)=>HYBRIDS.find(t=>t.id===id);
export const hybridReady=(known:string[],t:Hybrid)=>t.needs.every(id=>known.includes(id))&&!known.some(hybridFor);
