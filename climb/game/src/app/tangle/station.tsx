import { memo } from 'react';
import type { Position } from '../../lib/game';

type Id = {id:string};
export const StationParts=memo(function StationParts({id}:Id) {
  return <>
    <linearGradient id={id+'-steel'} x2="0" y2="1">
      <stop stopColor="#456270"/><stop offset=".23" stopColor="#203744"/><stop offset="1" stopColor="#080f1a"/>
    </linearGradient>
    <linearGradient id={id+'-tube'} x2="0" y2="1">
      <stop stopColor="#6c3424"/><stop offset=".24" stopColor="#d7894f"/><stop offset=".5" stopColor="#7e4330"/><stop offset="1" stopColor="#161720"/>
    </linearGradient>
    <radialGradient id={id+'-lamp'}>
      <stop stopColor="#fffbc2"/><stop offset=".09" stopColor="#ffbf5a"/><stop offset=".34" stopColor="#ff7d1c" stopOpacity=".4"/><stop offset="1" stopColor="#ff5210" stopOpacity="0"/>
    </radialGradient>
    <pattern id={id+'-stripes'} width="13" height="10" patternUnits="userSpaceOnUse" patternTransform="skewX(-32)">
      <rect width="13" height="10" fill="#111a21"/><rect width="6" height="10" fill="#eca347"/>
    </pattern>
    <pattern id={id+'-grate'} width="6" height="20" patternUnits="userSpaceOnUse">
      <rect width="6" height="20" fill="#0a151c"/><path d="M1 0V20" stroke="#537481" strokeWidth="1.5"/>
    </pattern>
    <g id={id+'-deck'}>
      <path d="M0 0H100V100H0Z" fill="#152631" fillOpacity=".29" stroke="#0a161d" strokeWidth="2"/>
      <path d="M4 13L13 4H87L96 13V87L87 96H13L4 87Z" fill="none" stroke="#07151e" strokeWidth="3"/>
      <path d="M5 87V14L14 5H87M89 95H15" stroke="#91b9bd" strokeOpacity=".5" strokeWidth="1.6" fill="none"/>
      <path d="M10 35V13L15 10H40M60 90H85L90 85V62" stroke="#728a8f" strokeOpacity=".37" strokeWidth="1.5" fill="none"/>
      <path d="M14 15h4m64 0h4m0 70h-4m-64 0h-4" stroke="#79969e" strokeWidth="3"/>
    </g>
    <g id={id+'-vent'}>
      <rect x="22" y="30" width="56" height="40" rx="4" fill="#071319" stroke="#44636d" strokeWidth="2"/>
      <rect x="25" y="33" width="50" height="34" fill={'url(#'+id+'-grate)'}/>
      <path d="M26 48H75" stroke="#08171d" strokeWidth="5"/>
    </g>
    <g id={id+'-fascia'}>
      <rect width="76" height="22" fill={'url(#'+id+'-steel)'}/>
      <path d="M1 3H75M3 18H73" stroke="#85adc0" strokeOpacity=".6"/>
      <path d="M7 5V18M69 5V18" stroke="#0f1921" strokeWidth="6"/>
      <rect x="13" y="7" width="50" height="7" fill="#051219"/>
      <path d="M17 10H59" stroke="currentColor" strokeWidth="2.5" strokeDasharray="12 3"/>
    </g>
    <g id={id+'-duct'}>
      <rect width="76" height="53" fill="#0b1923"/>
      <rect x="9" width="58" height="49" fill={'url(#'+id+'-grate)'}/>
      <rect y="11" width="76" height="9" fill={'url(#'+id+'-tube)'}/>
      <rect y="25" width="76" height="5" fill={'url(#'+id+'-tube)'}/>
      <path d="M3 0V53M73 0V53M45 5V35" stroke="#304650" strokeWidth="5"/>
      <path d="M2 0V53M71 0V53M43 6V36" stroke="#67818c" strokeWidth="1.6"/>
      <path d="M5 46H71" stroke="#132735" strokeWidth="6"/>
    </g>
    <g id={id+'-car'}>
      <path d="M0 2H177L188 22V49H0Z" fill={'url(#'+id+'-steel)'} stroke="#060f16" strokeWidth="4"/>
      <path d="M3 34H186M4 5H176" stroke="#aa5f32" strokeWidth="4"/>
      <path d="M9 18H146" stroke="#ffc06e" strokeWidth="14" strokeDasharray="17 6"/>
      <path d="M156 11H175L181 24H156Z" fill="#8eebfa"/>
      <path d="M8 41H181" stroke="#0c1c21" strokeWidth="5" strokeDasharray="12 3"/>
      <ellipse cx="184" cy="34" rx="72" ry="31" fill={'url(#'+id+'-lamp)'}/>
    </g>
  </>;
});

export function Deck({id,x,y}:{x:number;y:number}&Id){
  const pattern=(x*3+y*7)%11;
  return <>
    <use href={'#'+id+'-deck'}/>
    {pattern<2&&<use href={'#'+id+'-vent'}/>}
    {pattern===5&&<path d="M16 57H81M16 65H65" stroke="#9dbbc7" strokeWidth="2" opacity=".44"/>}
    {(y===0||pattern===3)&&<rect x="21" y="4" width="58" height="8" fill={'url(#'+id+'-stripes)'} opacity=".8"/>}
    {pattern===6&&<path d="M18 32h37m-37 7h21" stroke="#ffab59" opacity=".7" strokeWidth="4"/>}
  </>;
}

export function Facade({id,point,height,right}:{point:Position;height:number;right:boolean}&Id) {
  return <g transform={`matrix(1 ${right?-.5:.5} 0 1 ${point.x} ${point.y})`} color={right?'#ffaa4e':'#60dfed'}>
    <use href={'#'+id+'-fascia'}/>
    {height>=1&&<use href={'#'+id+'-duct'} y="22"/>}
    {height>=2&&<use href={'#'+id+'-duct'} y="75"/>}
  </g>;
}

export const Railway=memo(function Railway({id,x,y,boss}:Id&Position&{boss:boolean}){
  return <g pointerEvents="none" aria-hidden="true" transform={`translate(${x} ${y})`}>
    <g transform="translate(-30 295) skewY(-17)" opacity=".8">
      <path d="M0 8H1100M60 9V350M321 9V350M620 9V350" stroke="#08141c" strokeWidth="31"/>
      <path d="M0 0H1100M0 17H1100" stroke="#486878" strokeWidth="2"/>
      <path d="M0 9H1100" stroke="#253843" strokeWidth="11" strokeDasharray="19 7"/>
      <g className="tangle-train">
        {[0,1,2,3].map(i=><use key={i} href={'#'+id+'-car'} x={i*192} y="-52"/>)}
      </g>
      <path d="M0 -18H1100M0 -8H1100" stroke="#0b131b" strokeWidth="3"/>
      <path d="M0 -11H1100" stroke="#101e29" strokeWidth="18" strokeDasharray="3 48"/>
      <path d="M0 -129Q180 -79 338 -129T728 -132" fill="none" stroke="#030d16" strokeWidth="4"/>
      <path d="M90 -143V0M338 -151V0M690 -147V0" stroke="#0c1c22" strokeWidth="9"/>
      {[90,338,690].map(i=><g key={i} transform={`translate(${i} -108)`}>
        <path d="M-7 0H30L42 11" fill="none" stroke="#15282d" strokeWidth="6"/>
        <ellipse cx="41" cy="15" rx="71" ry="62" fill={'url(#'+id+'-lamp)'}/>
        <path d="M34 14H47" stroke="#fffad5" strokeWidth="4"/>
      </g>)}
    </g>
    <g transform="translate(45 108) skewY(-10)">
      <path d="M10 -128V10M154 -150V7" stroke="#111920" strokeWidth="5"/>
      <path d="M0 0H168V53H0Z" fill="#06121b" stroke="#446674" strokeWidth="3"/>
      <path d="M3 5H49V49H3Z" fill={boss?'#f95126':'#ffad51'}/>
      <text x="8" y="40" fill="#09141f" fontSize="33" fontWeight="900">01</text>
      <text x="59" y="24" fill="#d5faff" fontSize={boss?14:16} fontWeight="800" letterSpacing="2">{boss?'LOCKDOWN':'TANGLE'}</text>
      <path d="M59 35H147" stroke={boss?'#ff7641':'#72faff'} strokeDasharray="3 3" strokeWidth="5" className="tangle-signal"/>
    </g>
  </g>;
});

export function Tunnel({id,center}:Id&{center:Position}) {
  return <g pointerEvents="none" transform={`translate(${center.x} ${center.y})`}>
    <ellipse cy="-12" rx="60" ry="49" fill={'url(#'+id+'-lamp)'} opacity=".44"/>
    <g className="tangle-rat">
      <path d="M-8 -3Q-17 -1 -22 -5T-33 -6" fill="none" stroke="#261915" strokeWidth="2"/>
      <path d="M-11 -1Q-8 -14 4 -9L14 -3L4 0H-6Z" fill="#16171a" stroke="#956d50"/>
      <circle cy="-9" cx="4" r="3" fill="#211a17"/><circle cy="-6" cx="8" r="1.35" fill="#ff762e"/>
    </g>
  </g>;
}
