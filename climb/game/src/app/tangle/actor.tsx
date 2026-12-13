import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { CombatCue } from '../../lib/combat-feedback';
import type { Position } from '../../lib/game';

export type Performance = {
  attack?:{delay:number;dx:number;dy:number;signature?:boolean};
  walk?:{delay:number;duration:number;steps:number;direction:number;blink:boolean};
  hurt?:CombatCue['impacts'][number];
  hound?:boolean;
  phase?:number;
  arrival?:boolean;
};

const metal=['#99303a','#3364a7','#406780','#69388d','#795527','#617f68','#b74927'];
const trim=['#ff4652','#ffb353','#fff02c','#ffcc51','#ffba55','#75ffac','#fb6726'];
const stance=[13,18,13,11,10,10,12];

function Leg({index,side}:{index:number;side:number}){
  const x=stance[index]*side*.64;
  return <g transform={`translate(${x} -48)`}>
    <g className="stride-hip" data-side={side}>
      <path d="M-8 -3L6 -4L7 19L1 26L-6 22Z" stroke="#14181f" strokeWidth="2" fill={metal[index]}/>
      <path d="M-6 -3L1 -3L-2 18L-5 18" fill="#050911" opacity=".7"/>
      <g transform="translate(0 21)">
        <g className="stride-knee" data-side={side}>
          <path d="M-7 -3L7 0L4 17L3 20L10 24L9 27L-6 27L-6 21L-4 17Z" fill="#131a23" stroke="#050812" strokeWidth="2"/>
          <path d="M-4 3L5 1L2 16L-2 19Z" fill={metal[index]}/>
          <path d="M3 3L2 15M4 22L9 24" stroke={trim[index]} strokeWidth="1.5"/>
          <path d="M-7 -5L5 -6L7 2L-2 6L-6 4Z" fill="#2f3842" stroke="#0d1015" strokeWidth="2"/>
          <path d="M-5 -4L4 -5L6 -1" stroke="#b2ab99" fill="none"/>
        </g>
      </g>
    </g>
  </g>;
}

// Pose the body relative to its planted feet. Separate hip and knee pivots
// give a stepping silhouette during traversal, keeping the atlas crops intact.
export function Actor({index,action,children}:{index:number;action:Performance;children:ReactNode}) {
  const root=useRef<SVGGElement>(null);
  const clip='stride-'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const {walk,attack,hurt,hound,arrival,phase}=action;
  const enter=useRef(arrival);
  const stride=walk&&!walk.blink&&!hound&&index<7;
  useEffect(()=>{
    const el=root.current!;
    const anim:Animation[]=[];
    function play(target:Element,frames:Keyframe[],duration:number,delay=0,iterations=1){
      anim.push(target.animate(frames,{duration,delay,iterations,easing:'linear'}));
    }
    const pose=(x:number,y:number,angle:number,offset:number)=>({transform:`translate(${x}px,${y}px) rotate(${angle}deg)`,offset});
    const rest=pose(0,0,0,0), finish=pose(0,0,0,1);
    if(walk){
      const {duration,steps,delay,direction}=walk;
      if(walk.blink) {
        play(el,[{opacity:1},{opacity:.08,offset:.21},{opacity:0,offset:.64},{opacity:1}],duration,delay);
      } else if(hound) {
        play(el,[rest,pose(3,6,3,.16),pose(0,-36,-5,.48),pose(-3,6,5,.87),finish],duration,delay);
      } else if(stride) {
        const legs=el.querySelector('.stride-legs')!,still=el.querySelector('.stride-still')!;
        const loops=Math.max(1,Math.ceil(steps/2));
        play(legs,[{opacity:1},{opacity:1}],duration,delay);
        play(still,[{opacity:0},{opacity:0}],duration,delay);
        for(const joint of el.querySelectorAll<SVGGElement>('[data-side]')){
          const hip=joint.classList.contains('stride-hip');
          const angles=hip?[-28,0,28,0,-28]:[12,49,19,3,12];
          const frames=angles.map((_,i)=>({transform:`rotate(${direction*angles[(i+(joint.dataset.side==='1'?2:0))%4]}deg)`}));
          play(joint,frames,duration/loops,delay,loops);
        }
        play(el,[rest,pose(0,-4,direction*3,.42),finish],duration/(loops*2),delay,loops*2);
      }
    }
    if(attack) {
      const {dx,dy,delay,signature}=attack;
      const distance=Math.max(1,Math.hypot(dx,dy)), side=dx<0?-1:1;
      const reach=hound?45:index===1?30:index>=2?13:24;
      const wind=signature?380:190;
      const at=wind/(wind+390);
      play(el,[rest,pose(-7*side,4,-5*side,at*.58),
        pose(dx/distance*reach,dy/distance*reach-6,side*8,at),
        pose(dx/distance*reach,dy/distance*reach-6,side*8,at+.08),
        pose(-3*side,1,-2*side,.81),finish],wind+390,delay-wind);
    }
    if(hurt&&!hurt.killed&&hurt.text.startsWith('−')) {
      play(el,[rest,pose(index<4?-11:11,-4,index<4?-9:9,.14),pose(0,2,1,.64),finish],370,hurt.delay);
    }
    return ()=>anim.forEach(a=>a.cancel());
  },[index,hound,stride,walk?.delay,walk?.duration,walk?.steps,walk?.direction,walk?.blink,
    attack?.dx,attack?.dy,attack?.delay,attack?.signature,hurt]);
  return <g className={hound&&enter.current?'hound-entry':undefined}>
    <g ref={root} className="tangle-actor">
      {stride&&<>
        <clipPath id={clip}><path d="M-55 -140H55V-41H21L12 -46H-12L-21 -41H-55Z"/></clipPath>
        <g className="stride-legs" opacity="0">
          <Leg side={-1} index={index}/><Leg side={1} index={index}/>
          <g clipPath={'url(#'+clip+')'}>{children}</g>
        </g>
      </>}
      <g className="stride-still">{children}</g>
      {hound&&<g className="hound-sight" color={phase===2?'#ff4518':'#8bffab'}>
        <circle cx="-49" cy="-55" r="2.7" fill="currentColor"/>
        <path d="M-53 -53L-103 -30L-100 -21L-53 -49Z" fill="currentColor" opacity=".12"/>
      </g>}
    </g>
  </g>;
}

export function aim(source:Position,target:Position,delay:number,signature=false) {
  return {delay,dx:target.x-source.x,dy:target.y-source.y,signature};
}
