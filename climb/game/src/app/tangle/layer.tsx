import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { Combat } from '../../lib/game';
import type { CombatCue } from '../../lib/combat-feedback';
import { createLightBatch } from './light';
import { paint, scene } from './choreography';

type Props={combat:Combat;hero:string;cue:CombatCue|null};
export function LightLayer({combat,hero,cue}:Props) {
  const ref=useRef<HTMLCanvasElement>(null);
  const room=useMemo(()=>scene(combat,hero),[combat,hero]);
  const latest=useRef({room,cue,start:0});
  const wake=useRef(()=>{});
  useLayoutEffect(()=>{
    latest.current={room,cue,start:performance.now()};
    wake.current();
  },[room,cue]);

  useEffect(()=>{
    const canvas=ref.current!;
    const stage=canvas.parentElement!;
    let batch: ReturnType<typeof createLightBatch>;
    try { batch=createLightBatch(canvas); } catch { return; }

    const born=performance.now();
    let last=0, frame=0, visible=true, stopped=false, slow=0;
    let compact=matchMedia('(max-width: 740px)').matches, resized=true;
    function resize() {
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const density=Math.min(devicePixelRatio,compact?1.25:1.6,
        Math.sqrt((compact?550000:1800000)/(w*h)),4096/w,4096/h);
      batch.resize(w,h,density,latest.current.room.bounds);
      resized=false;
    }
    function request() {
      if(!frame&&visible&&!document.hidden&&!stopped)frame=requestAnimationFrame(tick);
    }
    function tick(now:number) {
      frame=0;
      if (!visible||document.hidden||stopped)return;
      const {room,cue,start}=latest.current;
      const active=cue||(room.boss&&now-born<1300);
      const interval=active ? (compact?31:15) : (compact?60:40);
      if(resized||now-last>=interval) {
        if(last&&cue&&!compact) {
          slow=Math.max(0,slow+(now-last>36?2:-1));
          if(slow>=14){compact=true;resized=true;}
        }
        last=now;
        if (resized)resize();
        paint(batch,room,cue,Math.max(0,now-start),now-born,compact);
        batch.draw();
        stage.classList.add('tangle-lit');
      }
      request();
    }
    function stop() {
      stopped=true;
      cancelAnimationFrame(frame);
      stage.classList.remove('tangle-lit');
    }
    // Leave the SVG effects intact if GPU creation fails or the context is lost.
    canvas.addEventListener('webglcontextlost',stop);
    const observer=new ResizeObserver(()=>{resized=true; request();});
    observer.observe(canvas);
    const intersection=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(visible){last=0;request();}
    });
    intersection.observe(canvas);
    document.addEventListener('visibilitychange',request);
    wake.current=()=>{last=0;request();};
    request();
    return ()=>{
      stop();
      wake.current=()=>{};
      canvas.removeEventListener('webglcontextlost',stop);
      observer.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange',request);
      batch.dispose();
    };
  },[]);

  return <canvas className="tangle-lights" aria-hidden="true" ref={ref}/>;
}
