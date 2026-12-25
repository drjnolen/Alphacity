/* Underground ordnance. Local-space illustrations are cached at 2x resolution.
 * The only persistent state per combatant is animation state, held weakly. */
(() => {
  'use strict';
  const {sin, cos, abs, max, min, PI, sqrt, atan2, random} = Math;
  const TAU = PI * 2, ink = '#0a0a1b', snow = '#fff9ec';
  const tint = {glitch:'#ff3943', node:'#eeff32', chain:'#df9661', coin:'#c178ff'};
  const accent = {glitch:'#0c0c10', node:'#74d4ff', chain:'#143768', coin:'#ffcf51'};
  const paint = {
    glitch:['#ffb3a7','#fe223e','#9e1426','#240713'],
    node:['#faffaa','#75d8ff','#3975ae','#122947'],
    coin:['#ffdf6c','#b150ec','#6a289b','#290d46'],
    chain:['#ffca90','#ca7747','#21477c','#07162c']
  };
  const faction = {
    ai:{light:'#effff5',beam:'#43ff85',trim:'#0da958',plate:'#bdcbd3',shade:'#46525b',dark:'#15272b'},
    neuralife:{light:'#ffdb9d',beam:'#ff6929',trim:'#ff2b2b',plate:'#ff8c33',shade:'#ae131d',dark:'#4d111a'},
    overlord:{light:'#fff1ac',beam:'#ffd05d',trim:'#c5923e',plate:'#44454e',shade:'#202126',dark:'#080912'}
  };
  function livery(type) {return type==='runner'?faction.neuralife:type==='tank'?faction.overlord:faction.ai;}
  const height = {drone:28, swarm:21, boss:49, tank:19, warden:33, runner:17};
  const widths = {drone:34, swarm:24, boss:108, tank:57, warden:48, runner:34};
  const deployedScale = {drone:.9,swarm:.77,warden:.89,runner:1,tank:.82,boss:.83};
  const laneWidth = {drone:12,swarm:12,warden:9,runner:11,tank:7,boss:0};
  const sprites = new Map();
  let c;
  function shape(fill, points, stroke = null, width = 1) {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for(let i=2; i<points.length; i+=2) c.lineTo(points[i], points[i+1]);
    if (fill) { c.closePath(); c.fillStyle=fill; c.fill(); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(); }
  }
  function line(stroke, width, ...points) {shape(null,points,stroke,width);}
  function oval(fill,x,y,w,h=w,stroke=null,width=1) {
    c.beginPath(); c.ellipse(x,y,w,h,0,0,TAU);
    if(fill) { c.fillStyle=fill;c.fill(); }
    if(stroke) { c.strokeStyle=stroke; c.lineWidth=width;c.stroke(); }
  }
  function fade(top, bottom, ...colors) {
    const g=c.createLinearGradient(0,top,0,bottom);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v)); return g;
  }
  function both(fn) {
    c.save(); c.scale(-1,1);fn(-1); c.restore(); fn(1);
  }
  // Short, broken strokes in the paint, cut to the silhouette of each part.
  function weather(w,h) {
    c.save();
    c.globalCompositeOperation='source-atop';
    let seed=1762;
    const noise=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let i=0;i<w*h*.065;i++) {
      const x=w*(noise()-.5),y=h*(noise()-.5);
      const dx=1+noise()**3*7,dy=dx*(noise()-.8);
      const color=noise()<.58?'#130d24':'#fff2cb';
      c.globalAlpha=noise()*.38;
      shape(color,[x,y,x+dx,y+dy,x+dx*.68,y+dy*.68+.28+noise()*1.36]);
    }
    c.restore();
  }
  function stamp(name,w,h,artist) {
    let sheet = sprites.get(name);
    if (!sheet) {
      sheet = document.createElement('canvas');
      sheet.width=w*2;sheet.height=h*2;
      const main=c; c=sheet.getContext('2d'); c.scale(2,2);
      c.translate(w*.5,h*.5);c.lineJoin='round';c.lineCap='round';
      artist();
      if(!name.startsWith('light'))weather(w,h);
      sprites.set(name,sheet);c=main;
    }
    c.drawImage(sheet,-w*.5,-h*.5,w,h);
  }
  function glow(color,x,y,r,h=r,a=.8) {
    c.save();c.globalAlpha*=a;c.translate(x,y);c.scale(r/40,h/40);
    stamp('light'+color,80,80,()=>{
      const g=c.createRadialGradient(0,0,0,0,0,40);
      g.addColorStop(0,color);g.addColorStop(.35,color+'80');
      g.addColorStop(.7,color+'24');g.addColorStop(1,color+'00');
      c.fillStyle=g;c.fillRect(-40,-40,80,80);
    });
    c.restore();
  }
  function lamp(x,y,color,r=3) {
    glow(color,x,y,r*4,r*3,.87);oval(color,x,y,r*1.5);oval(snow,x,y,r*.85);
  }
  // Armor drum with an exposed luminous coupling.
  function base(type,lv,branch) {
    const hue=tint[type],[light,bright,mid,dark]=paint[type];
    stamp('base'+type+lv+branch,128,128,()=>{
      glow('#050314',1,5,62,27);
      oval('#060716c9',0,3,46,18);
      shape(ink,[-46,-13,-32,-25,0,-32,32,-25,46,-13,44,2,32,11,10,16,-10,16,-32,11,-44,2]);
      shape(dark,[-42,-8,-19,0,19,0,42,-8,41,1,26,10,0,13,-26,10,-41,1]);
      oval('#14152b',0,-8,42,17,hue,2);
      oval(mid,0,-13,42,17,ink,2);
      oval('#141423',0,-17,36,15,light,1);
      oval(fade(-31,-9,mid,dark,'#090b18'),0,-24,32,13,ink,2);
      both((s)=>{
        shape(dark,[16,-12,32,-21,43,-25,47,-19,44,-1,29,9,17,7],ink,2);
        shape(s<0?mid:dark,[18,-12,32,-21,46,-19,40,-5,28,2,17,1]);
        shape(s<0?light:bright,[18,-12,33,-24,43,-25,46,-19,30,-14,24,-8]);
        shape('#16172a',[29,-10,44,-17,41,-7,30,-2]);
        line(hue,2,31,-8,41,-13);
        line(bright,1.3,18,4,26,5,39,-2);
        if(lv>1) {
          shape(dark,[22,-17,29,-42,41,-49,39,-25,32,-17],ink,2);
          shape(s<0?bright:mid,[25,-18,30,-41,40,-47,33,-23]);
          line(light,2,26,-23,30,-41,39,-46);
          if(lv>2) {
            shape('#26213e',[33,-19,43,-47,49,-34,42,-21],ink,2);
            line(hue,2,36,-22,43,-41);
          }
        }
      });
      shape(fade(-23,9,bright,mid,dark),[-26,-23,26,-23,21,5,14,10,-14,10,-21,5],ink,2);
      shape('#0b0b1e',[-19,-7,19,-7,15,6,-15,6]);
      line(light,1,-15,7,14,7,19,3);
      for(let i=0;i<lv;i++) {
        const x=(i-(lv-1)/2)*9; shape(hue,[x-2,-4,x+4,-4,x+2,3,x-4,3]);
        line(light,1,x-1,-3,x+3,-3);glow(hue,x,0,11,8,.45);
      }
      oval('#141328',0,-20,27,11,ink,3);oval(mid,0,-24,28,11,hue,1.7);
      oval('#151629',0,-25,23,9,ink,1.5);glow(hue,0,-23,37,14,.6);
      if(lv>1) both(()=>{
        shape(dark,[17,-19,25,-17,23,-5,18,-6],ink,1.2);
        if(branch===0) line(hue,2,21,-15,20,-9);
        else line(hue,2,20,-14,22,-14,20,-10);
      });
    });
  }
  // Plasma distiller and holographic mint.
  function pillar(type,lv,t,branch) {
    const hue=tint[type],[light,bright,mid,dark]=paint[type], mint=type==='coin';
    stamp('coil'+type+lv,112,136,()=>{
      shape(fade(-44,-14,dark,bright,mid),[-23,-36,22,-36,19,-20,11,-15,-12,-15,-20,-20],ink,2);
      for(let i=-15;i<20;i+=6)line(dark,2,i,-32,i*.8,-19-abs(i*.22));
      oval(dark,0,-33,26,11,ink,3);
      oval(bright,0,-37,26,11,ink,1.5);oval(dark,0,-37,21,8,light,1);
      oval('#090c20',0,-37,16,6,hue,1.5);
      both(s=>{
        const up=mint?0:11;
        shape('#242339',[23,-19,22,-36,36,-49-up,41,-29,34,-19],ink,2.5);
        shape(s<0?bright:mid,[24,-23,23,-34,35,-47-up,32,-26]);
        shape(dark,[35,-45-up,39,-30,34,-23]);
        line(light,1.5,24,-26,24,-34,35,-46-up);
        if(mint) {
          for(let i=0;i<3;i++)line(light,1.2,27,-26-i*3,32,-30-i*3);
        }else lamp(35,-56,hue,2.6);
      });
    });
    const y=-66-3*sin(2.7*t);
    glow(hue,0,y,45,41,.5);
    shape(fade(-68,-35,hue+'00',hue+'ad'),[-8,-37,-23,-73,23,-73,8,-37]);
    oval(accent[type],0,-37,10,3);glow(hue,0,-37,28,9);
    if(lv>1) {
      if(branch===1) {
        oval(null,0,y,35,13,hue+'99',1.5);
        if(lv===3)oval(null,0,y,44,17,light+'99',1.5);
      }
      for(let n=0;n<lv;n++) {
        const a=2*t+TAU*n/lv,x=cos(a)*35;
        const b=y+sin(a)*13;
        if(branch===0&&mint) {
          oval(accent.coin,x,b,6,8,dark,2);
          oval(null,x,b,4,6,light,1.5);
        } else {
          shape(hue,[x,b-8,x+5,b,x,b+8,x-5,b],dark,1.7);
        }
        lamp(x,b,hue,1.5);
      }
    }
    c.save();c.translate(0,y);
    if(mint) {
      c.scale(.84+.13*cos(t*2),1);
      stamp('token',54,54,()=>{
        oval('#571695',-2,2,22,22,ink,2);oval('#b96428',0,0,22,22,'#ffdd85',1.7);
        oval(fade(-17,19,'#ffe694','#ffc83b','#ba741a'),1,-1,18,18,'#65168b',2);
        shape('#fff5b0',[-20,-10,-8,-20,9,-20,-5,-14,-17,0]);
        shape('#711da8',[2,-15,13,-3,-2,13,-12,2]);
        shape('#ffef91',[2,-12,0,0,-8,0]);
        shape('#ffb337',[2,-12,0,0,9,-3]);
        line('#ffeb97',2,-3,14,12,-2);
        line('#fff4ae',2,18,-5,20,2,17,10);
      });
    } else {
      c.scale(.93+.09*cos(t*3),1);
      shape('#1665a5',[0,-27,19,-3,0,24,-19,-3],ink,2);
      shape('#73d6ff',[0,-27,6,-3,0,24,-19,-3]);
      shape('#e7ff36',[0,-27,-5,1,-19,-3]);
      shape('#438cff',[6,-3,0,24,-3,0]);
      shape('#e4fcff',[0,-27,19,-3,6,-3]);
      shape('#fbff66',[0,-18,6,-3,0,7,-4,-1]);
      line(light,1.7,-19,-3,0,24,18,-3);
      glow(hue,0,-2,27,33,.5);
      for(const s of [-1,1]) {
        const jump=4*sin(30*t*s);
        line(accent.node,4,35*s,10,26*s,7+jump,22*s,12,15*s,3);line(hue,2,35*s,10,26*s,7+jump,22*s,12,15*s,3);
      }
    }
    c.restore();
    if(mint)lamp(15,y-14,hue,2.7);else lamp(0,y-5,hue,4);
  }
  function barrel(type,lv,branch) {
    const hue=tint[type],[light,bright,mid,dark]=paint[type],heavy=type==='chain';
    stamp(type+lv+branch,156,104,()=>{
      if (heavy) {
        shape(dark,[-34,-21,-22,-29,8,-27,25,-18,48,-14,54,-8,54,10,48,16,19,17,4,25,-21,25,-32,16],ink,3);
        shape(mid,[-33,-21,-24,-29,7,-27,20,-15,-22,-11]);
        shape(bright,[-32,-21,-18,-12,-20,22,-34,15]);
        shape(accent.chain,[-14,-15,15,-17,25,-7,26,13,12,22,-18,21]);
        shape(dark,[8,-12,47,-12,49,12,11,12],ink,2);
        for (let j=-6;j<=6;j+=6) line(hue,2,17,j,41,j);
        for (const x of [9,21,38]) {
          shape(mid,[x,-13,x+6,-13,x+7,12,x+1,12],ink,1);
          line(light,2,x,-12,x+6,-12,x+6,-8);
        }
        shape(mid,[39,-15,49,-15,56,-9,56,9,49,15,39,15],ink,2);
        shape(bright,[39,-14,48,-14,53,-9,43,-9]);
        line(light,1.5,39,-14,48,-14,53,-9);
        line(hue,3,52,-7,52,7);
        for (let i=0;i<3;i++) line(dark,3,-30,-13+i*8,-23,-9+i*8);
        if(lv>1&&branch===1) {
          shape(accent.chain,[31,-18,54,-20,63,-11,63,11,54,20,31,18],ink,2);
          shape(bright,[30,-16,53,-18,59,-11,39,-9]);
          line(light,1.5,31,-16,53,-18,59,-11);
          line(dark,9,58,-11,58,11);line(hue,4,58,-10,58,10);
          for(let i=-5;i<=5;i+=5)line(hue,2,33,i,46,i);
        }
        if (lv>1&&branch===0) for(const s of [-1,1]) {
          c.save(); c.scale(1,s);
          shape(accent.chain,[-18,16,12,15,22,21,17,31,-14,31,-20,26],ink,2);
          for(let i=0;i<3;i++) {
            const x=i*9-10;
            oval(ink,x,23,4.8);oval(hue,x,23,3);oval(light,x,22,1.5);
          }
          line(bright,2,-13,29,15,29);
          c.restore();
        }
        shape(fade(-16,14,light,bright,mid),[-18,-14,-6,-20,8,-15,11,9,-1,17,-16,11],ink,2.5);
        shape(dark,[-12,-9,3,-11,5,6,-9,7],ink,1.5);
        for(let i=-6;i<=4;i+=5)line(hue,2,-8,i,1,i-1);
      } else {
        shape(accent.glitch,[-38,-17,-14,-24,18,-16,36,-8,59,-7,64,0,59,7,35,8,10,18,-16,21,-38,13,-27,0],ink,3);
        for(const s of [-1,1]) {
          c.save();c.scale(1,s);
          shape(mid,[-32,9,-12,15,31,7,18,16,-17,23,-34,16]);
          line(bright,2,-35,16,-16,21,16,14);
          shape('#35121b',[3,4,59,4,63,7,52,9,12,10],ink,1.5);
          line(light,1.5,21,5,57,5);
          line('#ec4b4b',1.4,25,10,51,8);
          if(lv>1) {
            shape(dark,[-24,16,-42,31,10,20,31,10,-12,14],ink,2);
            shape(bright,[-36,28,-14,17,10,15]);
            line(light,1.8,-34,27,-14,17);
          }
          c.restore();
        }
        line(hue,4,14,0,63,0);line(snow,1.5,14,0,63,0);
        if(lv>1&&branch===1) {
          for (let dy of [-11,11]) {
            line(ink,7,21,dy,48,dy);line(hue,3,22,dy,48,dy);
            lamp(50,dy,hue,1.9);
          }
        }
        shape(fade(-15,13,bright,mid,accent.glitch),[-26,-12,10,-16,27,-5,27,5,5,14,-29,11,-20,0],ink,2);
        line(light,2,-19,-12,9,-15,20,-7);
        shape(accent.glitch,[-20,-3,-5,-10,17,-5,21,0,15,6,-6,7],ink,1.5);
        for(let i=-12;i<=0;i+=5)line(hue,2,i,2,i+3,-4);
        lamp(13,-1,hue,4);
      }
      if(lv===3) {
        for (const s of [-1,1]) {
          const x=branch===0?2:-9;
          line(light,2,x-14,s*19,x,s*19,x+7,s*16);
          lamp(x,s*19,hue,1.6);
        }
      }
    });
  }
  // Each force has its own optics, plating and shield emitters.
  const {beam:green,light:steel,plate:silver}=faction.ai;
  function drone(ward) {
    stamp(ward?'halo':'scout',88,70,()=>{
      both(s=>{
        if(ward) {
          shape('#45515b',[10,-18,23,-22,31,-8,32,5,24,22,12,14],ink,2.5);
          shape(fade(-22,14,steel,silver,'#627781'),[12,-16,22,-20,28,-9,27,1,19,10,13,6]);
          line('#ffffff',1.5,16,-15,22,-19,26,-11);
          shape('#14302b',[18,4,26,-6,26,2,19,13]);
          line(green,2,19,3,25,-4);
          line(green,2,29,-9,30,3,24,15);
          line(steel,1.3,21,6,29,6);
        }else{
          shape('#48545b',[4,-9,17,-13,26,-8,23,4,17,9,10,6],ink,2);
          shape('#142c27',[14,-4,24,-5,22,4,17,10,13,5]);
          shape(s===1?silver:steel,[11,-7,19,-13,26,-9,24,-6,17,-6,13,-2]);
          line('#138950',2,15,-7,19,-9,23,-8);
          line(green,2,16,3,21,3);
        }
      });
      shape('#26343a',[-17,-4,-10,-15,5,-19,16,-11,18,0,11,12,-2,16,-16,8],ink,2.5);
      shape(fade(-18,8,steel,silver,'#596d74'),[-16,-2,-9,-14,5,-18,15,-10,16,-2,10,4,-10,4]);
      shape('#475b61',[-16,-2,-7,-10,-8,4,-14,5]);
      shape('#09b95a',[-4,-15,3,-17,9,-5,2,-4]);
      line(snow,1.8,-12,-8,-8,-14,4,-17);
      shape(ink,[-9,-1,5,-6,16,-3,14,5,4,10,-7,6]);
      line(green,3,-3,3,5,1,12,1); lamp(6,1,green,3.8);
      line(silver,1.6,-10,7,0,12,9,10);
      if(ward){
        shape('#26343a',[-8,-15,0,-29,11,-19,7,-15],ink,2);
        line(green,2,0,-26,5,-18);
      }
    });
  }
  function shard() {
    stamp('shard',50,44,()=>{
      shape('#0ec769',[-17,-13,19,-1,-16,13,-9,1],ink,2);
      shape(steel,[-16,-12,18,-1,-6,-2]);
      shape('#586471',[-16,12,-6,2,16,-1]);
      shape(ink,[-12,-4,3,-5,14,0,-10,6,-6,1]);
      lamp(3,0,green,3.3);
    });
  }
  function tank(t) {
    const {beam:gold,light,trim,plate,shade,dark}=faction.overlord;
    stamp('hull',100,82,()=>{
      shape(dark,[-33,-14,-26,-25,28,-25,34,-17,34,8,23,20,-25,18,-33,10],ink,2.5);
      for(const s of [-1,1]) {
        c.save();c.scale(1,s);
        shape(dark,[-33,10,29,10,36,16,35,22,29,28,-28,28,-35,22],ink,2);
        shape(shade,[-33,10,30,10,34,15,28,22,-27,22,-34,17]);
        for(let x=-27;x<=28;x+=7)line(ink,2,x,16,x+2,25);
        shape(fade(9,22,plate,dark,shade),[-31,6,26,7,33,12,30,18,-26,18,-32,13],ink,1.6);
        shape(trim,[-23,8,-14,9,-9,18,-18,18]);
        line(gold,1.6,-22,17,24,17);
        lamp(30,14,gold,2.5);
        c.restore();
      }
      shape(shade,[-28,-10,18,-13,28,-5,26,11,-17,14,-26,9],ink,1.7);
      shape(trim,[-27,-9,-16,-9,-14,12,-27,7]);
      for(let i=-6;i<9;i+=4)line(ink,2,-26,i,-19,i);
      shape(dark,[10,-6,35,-6,42,-4,42,4,35,5,10,5],ink,2);
      line(gold,2,19,0,35,0);line(light,1.4,22,-4,39,-4);
      shape(fade(-20,16,plate,shade,dark),[-21,-6,-13,-19,10,-18,21,-9,20,6,12,13,-13,11],ink,2);
      shape(trim,[-19,-8,-14,-17,-7,-18,-12,-9,-7,10,-14,10]);
      shape('#ac752e',[9,-16,17,-10,18,5,9,11,2,-6]);
      line(light,2,-15,-15,-9,-18,9,-17);
      shape(dark,[-6,-12,10,-11,17,-4,14,2,2,4,-7,-1],ink,1.4);
      line(gold,3,0,-5,12,-5);lamp(9,-5,gold,3);
    });
    for(let s of [-1,1]) for(let i=0;i<4;i++){
      const x=-27+((i*14-(t*90)%14+14)%56);line('#80623e',1.8,x,23*s,x+1,26*s);
    }
  }
  function runner(t) {
    const {beam:orange,light,plate,shade,trim}=faction.neuralife;
    const stride=sin(t*17), high=abs(cos(t*17));
    for(let s of [1,-1]) {
      const dx=s*stride*13, lift=max(0,s*cos(t*17))*6;
      line(ink,7,-5,0,dx*.55,7-lift,dx-4,15-lift,dx+1,16-lift);
      line(shade,3,-4,0,dx*.55,7-lift,dx-4,14-lift);
      line(s>0?plate:trim,2.8,dx*.55,8-lift,dx-3,12-lift);
      line(orange,2,dx-5,17-lift,dx+2,17-lift);
    }
    c.save();c.translate(0,high*2-1);
    const hand=10-12*stride;
    line(ink,5,4,-9,hand-5,-3,hand+1,-7);
    line(plate,2.5,4,-9,hand-5,-3,hand+1,-7);
    stamp('sprinter',58,62,()=>{
      shape(trim,[-5,-11,-25,-14,-17,-7,-23,-6,-4,-4],ink,1.3);
      shape(shade,[-11,-7,-4,-15,7,-13,6,-4,-2,5,-11,1],ink,2);
      shape(plate,[-8,-5,-2,-14,6,-10,3,-4,-4,-2]);
      shape(trim,[-10,-2,-2,0,-4,3,-11,1]);
      shape(fade(-25,-9,light,plate,shade),[0,-14,3,-22,12,-24,18,-18,17,-9,11,-6,4,-9],ink,2);
      shape(ink,[5,-17,18,-18,19,-13,11,-10,6,-12]);
      line(orange,3,8,-14,17,-15);lamp(15,-15,orange,2);
      line(light,1.5,10,-9,14,-9);
    });
    const elbow=stride*9-8;
    line(ink,7,-5,-11,elbow,-4,elbow+4,2-stride*7);
    line(plate,4,-5,-11,elbow,-4);
    line(orange,2.2,elbow,-4,elbow+4,2-stride*7);
    oval(orange,-4,-10,5,4,ink,1.7);
    c.restore();
  }
  function boss(t) {
    // Gait phases alternate to keep the planted foot under the center of mass.
    for(const s of [-1,1]) {
      c.save(); c.scale(s,1);
      const lift=max(0,cos(6*t)*s)*12;
      const foot=24+sin(t*6)*10;
      line(ink,21,12,14,24,26-lift,foot,44-lift);
      line('#3c444b',16,12,14,24,26-lift,foot,44-lift);
      c.translate(foot,44-lift);
      shape('#1a282f',[-12,4,-10,-8,-7,-21,11,-18,10,-6,17,-1,16,6,-8,7],ink,2.5);
      shape(s>0?silver:steel,[-10,-17,-6,-24,9,-22,12,-12,5,-4,-6,-5]);
      line('#169455',3,-4,-21,0,-8);
      line(green,2,-5,3,10,3);
      c.restore();
    }
    c.save();c.translate(0,abs(sin(6*t))*3-3);
    stamp('mech',158,152,()=>{
      shape('#3c5257',[-42,-21,-31,-41,26,-39,40,-24,27,7,12,22,-15,22,-27,4],ink,4);
      both(s=>{
        shape('#1b292d',[22,-22,27,-54,40,-61,49,-26,62,-13,55,15,61,25,47,34,31,24,34,5],ink,3);
        line(green,3,30,-38,36,-54,39,-55);
        shape('#718084',[36,10,50,2,56,18,49,26,34,21],ink,2);
        shape(steel,[35,9,51,5,44,14,34,18]);
        shape(fade(-43,-5,steel,silver,'#4c5c60'),[17,-24,25,-46,43,-46,60,-28,63,-10,48,0,25,-5],ink,3);
        shape('#0ab358',[32,-45,43,-45,58,-28,58,-21,49,-24]);
        shape('#2a3a40',[27,-22,52,-26,59,-13,46,-4,30,-6],ink,2);
        line(snow,2,26,-44,41,-44,54,-32);
        for(let i=0;i<3;i++)lamp(33+i*9,-14-i,green,2.4);
        shape(s<0?steel:silver,[6,-16,23,-22,31,-5,25,9,16,14,7,1],ink,2);
        shape('#0a9f50',[9,-16,19,-20,25,-7,17,-2]);
        line(snow,1.7,15,11,24,7,28,-1);
      });
      shape('#14272b',[-24,-25,-13,-47,9,-50,22,-30,18,-9,2,-4,-19,-8],ink,2);
      shape(fade(-47,-18,steel,silver,'#4e6369'),[-19,-24,-10,-45,7,-48,20,-32,14,-17,-11,-13],ink,2);
      shape('#008e44',[-10,-45,7,-48,11,-42,-4,-37,-10,-27]);
      shape(ink,[-14,-29,15,-34,18,-25,4,-15,-8,-18]);
      line(green,4,-10,-24,12,-28);lamp(6,-27,green,5);
      oval('#19332e',0,3,15,15,ink,3);oval('#04643e',0,3,11,11,green,2);
      shape(green,[-8,-2,8,-2,0,10]);
      lamp(0,2,green,5);
    });
    glow(green,1,1,31,31,.35+.17*sin(t*6));
    c.restore();
  }

  // District equipment shares mechanical mounts but follows the host's livery.
  // Art is in drone space. The runner wears a single kit on its back.
  const mount={
    drone:[1,1,0,0],swarm:[.66,.61,0,0],warden:[1.23,1.15,0,0],
    tank:[1.44,1.27,-4,0],runner:[.76,.72,-2,-4],boss:[2.34,2.14,0,-3]
  };
  const districtKit={
    tangle({light,plate,shade,beam,dark},pair) {
      // Insulated salvage lines and electrical pickups under the chassis.
      pair(()=>{
        const rope=[17,-6,29,-8,34,0,32,13,26,18,20,15,18,7];
        line(ink,5,...rope);line(shade,3,...rope);line(beam,1,...rope);
        shape(plate,[11,-2,23,-20,27,-27,31,-24,29,-11,21,-6],ink,2);
        shape(shade,[21,-6,27,-20,30,-22,29,-11]);line(light,1.4,17,-9,26,-22);
        line(ink,5,30,-2,30,0);line(beam,2.4,30,-2,30,0);
        lamp(28,-24,beam,1.8);
        shape(dark,[30,8,38,7,36,18,31,22,27,16],ink,1.6);
        line(light,1.3,31,11,36,10,34,16);
      });
    },
    bazaar({light,plate,trim,beam,dark},pair) {
      // Counterfeit token scanners with a suspended balance and live tickers.
      pair(()=>{
        line(ink,5,6,-8,18,-20,31,-20);line(plate,2,6,-8,18,-20,31,-20);
        line(ink,4,30,-21,30,10);line(beam,1.4,30,-21,30,10);
        shape(trim,[16,-7,21,-22,34,-24,36,-2,22,4],ink,2);
        shape(dark,[21,-17,32,-20,33,-6,24,-2]);
        for(let i=0;i<3;i++)line(beam,2,24+i*3,-7-i,24+i*3,-11-i-i%2*4);
        line(light,1,23,-20,32,-22);
        oval(trim,30,11,8,8,ink,2);oval(dark,30,11,6,6,light,1.3);
        shape(beam,[30,6,34,10,30,16,26,11]);line(light,1,27,11,30,7);
      });
    },
    foundry({light,plate,trim,shade,beam,dark},pair) {
      // Twin exhaust stacks vent through angled safety baffles.
      pair(()=>{
        shape(dark,[15,-4,15,-26,24,-30,29,-28,29,-6],ink,2.5);
        shape(plate,[16,-24,22,-22,23,-6,16,-6]);line(light,1.3,18,-24,18,-10);
        line(trim,3,23,-22,27,-24);line(beam,3,23,-16,27,-18);
        oval(ink,22,-27,7,3.2,light,1.2);oval(beam,22,-27,4.5,1.7);
        shape(shade,[11,-8,28,-14,35,-7,34,7,26,14,15,9],ink,2);
        shape(plate,[19,-5,28,-10,33,-5,30,7,22,10]);
        for(let i=0;i<3;i++)line(dark,2.2,24,-2+i*4,31,-5+i*4);
        line(light,1.5,23,-8,28,-11,33,-6);lamp(29,10,beam,2.3);
      });
    },
    relay({light,plate,shade,beam,dark},pair) {
      // Directional antenna feeds and parabolic receivers.
      pair(()=>{
        line(ink,6,9,0,24,-7,27,-14);line(plate,3,9,0,24,-7,27,-14);
        line(dark,4,12,-13,13,-26);line(beam,1.4,12,-13,13,-26);
        lamp(13,-27,beam,2.2);
        shape(shade,[16,-27,23,-6,34,-6,40,-14],ink,2.4);
        line(light,1.5,21,-12,26,-7,33,-7);
        c.save();c.translate(28,-20);c.rotate(.51);
        oval(plate,0,0,14,6,ink,2);oval(dark,0,0,10,4,light,1.5);
        line(beam,2,-9,-2,0,-11,9,-2);lamp(0,-10,beam,2);c.restore();
      });
    },
    morgue({light,plate,trim,shade,beam,dark},pair) {
      // Cryogenic cassettes with stacked magnetic tape bays and frozen pipes.
      pair(()=>{
        shape(shade,[13,-9,20,-22,31,-20,33,13,25,25,19,14],ink,2.3);
        shape(plate,[18,-20,22,-25,34,-21,36,11,30,15,20,11],ink,2);
        shape(dark,[23,-19,32,-17,33,9,24,8]);
        line(light,1.6,21,-21,32,-19,34,10);
        for(let i=0;i<4;i++) {
          const y=-14+6*i;
          line(shade,3,24,y,31,y+1);line(i%2?beam:light,1.8,26,y,31,y+1);
        }
        shape(trim,[23,11,31,13,26,25]);shape(light,[23,11,26,14,26,25]);
      });
    },
    piers({light,plate,shade,beam,dark},pair) {
      // Salvaged anchor winch, cutting hook and glowing tow line.
      pair(()=>{
        line(ink,7,8,-9,29,-13,33,4);line(shade,4,8,-9,29,-13,33,4);
        line(beam,2,29,-13,33,4);
        oval(plate,29,-12,9,9,ink,2);
        oval(dark,29,-12,5,5,beam,1.8);line(light,2,28,-14,30,-10);
        shape(plate,[30,2,37,0,40,11,31,22,20,17,18,7,27,11,24,13,30,15,34,10],ink,2.2);
        shape(shade,[31,4,34,5,37,12,31,19,27,17,32,14,34,10]);
        line(light,1.5,37,5,38,11,31,20);
      });
    },
    bliss({light,plate,shade,beam,dark},pair) {
      // Synthetic garden petals open around a floating compliance halo.
      oval(null,0,-22,20,6,dark,5);
      oval(null,0,-22,20,6,beam,2.6);
      line(light,1.5,-10,-27,7,-28);
      pair(()=>{
        shape(plate,[10,0,16,-15,35,-24,34,-9,23,0],ink,2);
        shape(beam,[17,-4,21,-14,33,-22,29,-12]);
        line(light,1.5,17,-6,31,-21);
        shape(shade,[14,4,26,-5,40,-3,34,7,24,10],ink,2);
        shape(plate,[23,4,29,-2,38,-2,32,4]);line(beam,2,24,6,34,2);
        shape(plate,[13,6,26,9,31,19,18,15],ink,2);
        line(beam,2,20,11,27,16);
      });
    },
    corrective({light,plate,shade,beam,dark},pair) {
      // Surgical injectors with a translucent reservoir and diagnostic cross.
      pair(()=>{
        line(ink,6,10,0,23,-17,30,-12);line(plate,3,10,0,23,-17,30,-12);
        c.save();c.translate(29,-7);c.rotate(-.3);
        line(ink,4,0,-20,0,27);line(light,1.8,0,-20,0,27);
        line(ink,6,-4,-20,4,-20);line(plate,3,-4,-20,4,-20);
        shape(plate,[-7,-12,7,-12,7,8,3,13,-3,13,-7,8],ink,2);
        shape(dark,[-5,-10,5,-10,5,7,-5,7]);line(beam,3,0,-7,0,4);
        line(beam,3,-4,-2,4,-2);line(light,1,-6,-11,5,-11);
        line(shade,3,-3,13,3,13);lamp(0,26,beam,1.6);c.restore();
      });
    },
    spire({light,plate,shade,beam,dark},pair) {
      // A mirrored crown of blade-shaped vanes around the ledger insignia.
      shape(dark,[-14,-10,0,-32,14,-10],ink,2);shape(beam,[-6,-16,0,-28,6,-16]);
      pair(()=>{
        shape(shade,[11,-9,22,-31,26,-17,41,-26,34,4,22,12],ink,2.3);
        shape(plate,[19,-6,22,-26,26,-11,38,-22,30,-1]);
        shape(dark,[26,-5,37,-19,34,-5,27,5]);
        line(light,1.6,17,-11,22,-28,25,-14);line(beam,2,37,-20,32,-3,23,6);
        shape(beam,[26,4,31,11,26,19,21,11],ink,2);line(light,1,26,7,24,11);
      });
    }
  };
  function equipment(e,t) {
    const {type,sector}=e, kit=districtKit[sector];
    if(!kit)return;
    const [sx,sy,x,y]=mount[type], colors=livery(type),runner=type==='runner';
    c.save();c.translate(x,y);c.scale(sx,sy);
    stamp('rig'+sector+type,96,80,()=>kit(colors,runner?fn=>{c.save();c.scale(-1,1);fn();c.restore();}:both));
    if(sector==='foundry'||sector==='relay'||sector==='morgue'){
      for(const s of runner?[-1]:[-1,1]){
        const p=(t*1.7+(e.id||0)*.61+s*.2)%1;
        c.save();c.globalAlpha*=1-p;
        if(sector==='foundry') {
          oval(colors.plate+'88',22*s+sin(t*12)*3,-30-12*p,3+3*p);
        }else if(sector==='relay'){
          oval(null,33*s,-29,4+9*p,4+9*p,colors.beam,1.4);
        }else{
          glow(colors.light,29*s,16+7*p,9+p*8,5+p*4,.7);
        }
        c.restore();
      }
    }
    c.restore();
  }
  const bodyY=e=>e.y-height[e.type]*(e.zoom??1);
  const weaponY=t=>t.type==='glitch'||t.type==='chain'?43:65;
  const muzzle=t=>t.type==='glitch'?62:t.type==='chain'?(t.branch===1?62:53):0;
  function shield(r,t,color) {
    const g=c.createRadialGradient(0,0,r*.5,0,0,r);
    g.addColorStop(0,color+'09');g.addColorStop(.8,color+'2d');g.addColorStop(1,color+'64');
    oval(g,0,0,r,r*.95,color,1.6);
    c.save();c.rotate(t);
    for(let i=0;i<3;i++) {
      c.rotate(TAU/3);c.beginPath();c.arc(0,0,r-4,0,1.3);c.strokeStyle=steel;c.lineWidth=2;c.stroke();
    }
    c.restore();
  }
  function health(e) {
    const z=e.zoom??1, w=widths[e.type]*z, big=e.type==='boss', bar=big?8:4;
    const y=-z*(height[e.type]+({boss:88,runner:39,tank:54,drone:42,swarm:34,warden:51})[e.type]), left=-w/2;
    c.fillStyle='#090818';c.fillRect(left-2,y-2,w+4,bar+4);
    c.fillStyle='#542640';c.fillRect(left,y,w,bar);
    c.fillStyle='#ff5060';c.fillRect(left,y,w*max(0,e.hp/e.maxHp),bar);
    c.fillStyle='#ff9c85';c.fillRect(left,y,w*max(0,e.hp/e.maxHp),1);
    if(big)for(let i=1;i<5;i++)line(ink,1,left+i*w/5,y,left+i*w/5,y+bar);
    if(e.shield>0) {
      c.fillStyle=ink;c.fillRect(left-2,y-7,w+4,6);
      c.fillStyle=livery(e.type).beam;c.fillRect(left,y-5,w*e.shield/e.maxShield,3);
    }
    if(e.mark>0) {
      shape(tint.coin,[left-11,y+2,left-5,y-4,left+1,y+2,left-5,y+8],ink,1.5);
      line(accent.coin,1.8,left-4,y-1,left-6,y+5);
    }
  }
  function arc(color,x,y,X,Y,u) {
    const d=Math.hypot(X-x,Y-y), points=[x,y], segments=Math.ceil(d/17);
    for(let i=1;i<segments;i++){
      const f=i/segments, shift=sin(i*48.21+x+y+Math.floor(u*6)*7.8)*8/d;
      points.push(x+(X-x)*f+(Y-y)*shift,y+(Y-y)*f-(X-x)*shift);
    }
    points.push(X,Y);
    line(accent.node+'70',12,...points);line(accent.node,7,...points);line(color,3.5,...points);line('#ffffc1',1.3,...points);
  }
  function sparks(f,u) {
    const {x,y,col,k}=f;
    const gravity=(f.fountain?19:47)*u*u;
    for(let i=0;i<k;i++) {
      const a=i*2.4+f.seed, d=(15+35*abs(cos(i*71+1)))*f.scale;
      const dx=f.fountain?cos(a)*29:d*cos(a),dy=f.fountain?-d:d*sin(a)-12;
      const X=x+dx*u,Y=y+dy*u+gravity;
      line(i%3===0?snow:col,(1-u)*2.4+.4,X,Y,X+dx*.14,Y+dy*.14+gravity*.28);
    }
  }
  function tracer(type,x,y,X,Y,u) {
    const hue=tint[type];
    if(type==='node') arc(hue,x,y,X,Y,u);
    else {
      const w=type==='glitch'?5:type==='chain'?7:3;
      line(hue+'66',3*w,x,y,X,Y);line(accent[type],w+3,x,y,X,Y);
      line(hue,w,x,y,X,Y);
      line(type==='coin'?accent.coin:paint[type][0],w*.44,x,y,X,Y);
      if(type==='glitch') {
        const dx=(Y-y)*.024*u,dy=(x-X)*.024*u;
        line(hue,1.4,x+dx,y+dy,X+dx,Y+dy);
        line(hue,1.4,x-dx,y-dy,X-dx,Y-dy);
      }
      if(type==='coin') {
        const f=min(1,u*2);
        lamp(x+(X-x)*f,y+(Y-y)*f,accent.coin,4);
      }
    }
    glow(hue,x,y,26*(1-u)+5);
    glow(hue,X,Y,40*(1-u)+5);
    lamp(X,Y,hue,4);
  }
  function burst(f,p) {
    const {x,y,col,scale,plume}=f, u=p**.52;
    const r=scale*(6+23*u);
    c.save();c.translate(x,y);
    glow(col,0,0,r*2.6,r*2.1);
    oval(null,0,5,r*1.5,r*.9,col,5-4*u);
    for(let i=0;i<10;i++) {
      const a=i*TAU/10+f.seed,d=r*(.51+.3*cos(i*4));
      const dx=d*cos(a),dy=d*sin(a)-u*r*.4,w=(r*.53+2)*(1-p);
      oval(i%3?plume:col,dx,dy,w,w,ink,1);
      oval(col,dx*.8,dy*.8,w*.72);
    }
    glow(col,0,-2,r*1.5);
    oval(snow,0,-2,r*(1-u)*1.55);
    c.restore();
  }
  class CombatRenderer {
    constructor(){
      this.fx=[];this.anim=new WeakMap();this.flash=new WeakMap();this.money=new WeakMap();
      this.figures=new WeakMap();
      this.emp=0;
    }
    // Keep weapons, hit flashes and health bars attached to the same figure.
    // Alternating lanes ease through turns without changing attack distances.
    figure(e,dt=0) {
      if(!e || !districtKit[e.sector])return e;
      const offset=(e.id%2?1:-1)*laneWidth[e.type];
      const angle=e.angle||0;
      const x=-sin(angle)*offset,y=cos(angle)*offset;
      let f=this.figures.get(e);
      if(!f){
        f={laneX:x,laneY:y,zoom:deployedScale[e.type]};
        this.figures.set(e,f);
      }
      const ease=1-Math.exp(-18*dt);
      f.laneX+=(x-f.laneX)*ease;
      f.laneY+=(y-f.laneY)*ease;
      Object.assign(f,e);
      f.x+=f.laneX;
      f.y+=f.laneY;
      return f;
    }
    push(kind,x,y,col,len,extra) {
      this.fx.push({kind,x,y,col,t:0,len,seed:random()*6,...extra});
    }
    event(ev) {
      const {kind,tower:t,reward}=ev;
      const e=this.figure(ev.enemy);
      const col=t?tint[t.type]:tint.node;
      if(kind==='charge'){
        this.push('charge',e.x,bodyY(e),'#ff533d',.4,{X:t.x,Y:t.y-32});
        this.push('sparks',t.x,t.y-36,'#ff762d',.5,{k:10,scale:1.1});
      }
      if(kind==='protect'){
        this.push('guard',t.x,t.y-34,'#5cffe6',.65);
        this.push('sparks',t.x,t.y-30,'#63fbff',.42,{k:15,scale:1.1});
      }
      if(kind==='disable'){
        this.anim.delete(t);
        this.push('shutdown',t.x,t.y-28,'#ffbd52',.48);
      }
      if(kind==='shot') {
        const {type}=t, hits=ev.hits.map(h=>this.figure(h));
        const a=atan2(bodyY(e)-t.y+weaponY(t),e.x-t.x);
        this.anim.set(t,{a,recoil:1});
        let x=t.x+muzzle(t)*cos(a),y=t.y-weaponY(t)+muzzle(t)*sin(a);
        for(const h of hits){
          const X=h.x,Y=bodyY(h);
          this.flash.set(h,{col,age:0});
          if(type!=='chain'||h===e) {
            this.push('beam',x,y,col,type==='node'?.19:type==='chain'?.12:.16,{type,X,Y,h});
            this.push('sparks',X,Y,col,.31,{k:6,scale:.65});
          }
          if(type==='node'){x=X;y=Y;}
        }
        if(type==='chain'){
          const radius=t.branch===0?(t.level===3?150:125):85;
          this.push('blast',e.x,e.y,col,.38,{radius});
          this.push('boom',e.x,bodyY(e),col,.33,{scale:1.35,plume:accent.chain});
          this.push('sparks',e.x,e.y,col,.44,{k:18,scale:1.8});
        }
      }
      if(kind==='ability'){
        this.push('sparks',e.x,bodyY(e),'#ffbf45',.72,{k:25,scale:2});
        this.push('blast',e.x,e.y,'#ffad3f',.62,{radius:118});
      }
      if(kind==='barrier') {
        this.push('barrier',e.x,e.y,livery(e.type).beam,.57,{unit:e});
      }
      if(kind==='kill'||kind==='leak') {
        const x=e.x,y=bodyY(e),scale=e.type==='boss'?2.9:e.type==='tank'?1.2:e.type==='swarm'?.46:.82;
        const finish=livery(e.type);
        this.push('boom',x,y,finish.beam,.39,{scale,plume:finish.shade});
        this.push('sparks',x,y,finish.beam,.51,{k:16,scale:scale*1.5});
        if(kind==='kill')this.push('text',x+11,y-13,'#ffdc67',.8,{label:'+'+reward});
        else this.push('text',x-9,y-16,'#ff5f6e',.85,{label:'−'+(window.Defense?.enemies[e.type].leak||1)});
      }
      if(kind==='income'){
        const previous=this.money.get(t);
        if(previous && previous.t<.28) {
          previous.value+=reward; previous.label='+'+previous.value;previous.t=.035;
        } else {
          this.push('text',t.x+21,t.y-88,'#fff194',.81,{value:reward,label:'+'+reward});
          this.money.set(t,this.fx[this.fx.length-1]);
        }
      }
      if(['upgrade','sell','build'].includes(kind)) {
        this.push('deploy',t.x,t.y,col,.55);
        this.push('sparks',t.x,t.y,col,.65,{k:22,scale:2.7,fountain:true});
        if(kind==='sell'&&reward)this.push('text',t.x,t.y-36,'#ffdc67',.86,{label:'+'+reward});
      }
      if(kind==='pulse') {
        this.emp=2;
        this.push('emp',ev.origin?.x??1505,ev.origin?.y??312,'#d395ff',.84);
      }
    }
    tower(ctx,t,time,angle) {
      c=ctx;c.save();c.translate(t.x||0,t.y||0);
      c.lineCap=c.lineJoin='round';
      const {type,level=1,branch=null}=t;
      const phase=(t.disabled?0:time)+(t.slot||0)*3.5;
      if(t.disabled||t.locked>0)c.globalAlpha=.48;
      const idle=(t.slot%2===1?-2.65:-.49)+sin(phase*1.2)*.17;
      const a=angle??this.anim.get(t)?.a??(t.committed===0?idle:t.angle??idle);
      glow('#03041b',0,3,75,43);
      glow('#03041b',10,12,55,29);
      base(type,level,branch);
      if(!t.disabled)glow(tint[type],0,4,53,15,.3+.1*sin(phase*3));
      if(type==='node'||type==='coin')pillar(type,level,phase,branch);
      else {
        c.translate(0,-weaponY(t));c.rotate(a);if(cos(a)<0)c.scale(1,-1);
        const recoil=this.anim.get(t)?.recoil||0;
        c.translate(-10*recoil,0);barrel(type,level,branch);
        if(recoil>0) {
          const n=muzzle(t);
          glow(tint[type],n,0,44*recoil,28*recoil);
          shape(snow,[n,-6*recoil,n+29*recoil,0,n,6*recoil]);
        }
      }
      c.restore();
      if(t.disabled){
        c.save();c.translate(t.x,t.y);
        const amber='#ffc062';
        oval(null,0,0,52,21,amber,3);
        shape('#100f1b',[-67,19,-61,13,67,13,67,39,61,45,-67,45],amber,2);
        c.lineCap='round';c.lineWidth=3;
        c.beginPath();c.arc(-49,29,8,-.26*PI,1.26*PI);c.stroke();
        line(amber,3,-49,19,-49,28);
        c.fillStyle=amber;c.textAlign='center';c.textBaseline='middle';
        c.font='800 23px Barlow,sans-serif';
        c.fillText('DISABLED',13,29,94);
        c.restore();
      }else if(t.locked>0){
        c.save();c.translate(t.x,t.y);
        oval(null,0,0,51,21,'#ff5575',3);
        c.fillStyle=ink;c.fillRect(-43,-75,86,24);
        c.fillStyle='#ff8095';c.textAlign='center';c.font='800 17px Barlow,sans-serif';
        c.fillText('LOCK '+Math.ceil(t.locked)+'s',0,-57);
        c.restore();
      }
    }
    enemy(ctx,e,time,angle,bars=true) {
      c=ctx;c.save();c.translate(e.x||0,e.y||0);c.lineJoin=c.lineCap='round';
      if(e.zoom)c.scale(e.zoom,e.zoom);
      const {type}=e, w=widths[type], a=angle??e.angle??0;
      const t=time+(e.id||0)*1.3,h=height[type],fly=['drone','swarm','warden'].includes(type);
      const y=-h+(fly?2*sin(5*t):0);
      if(e.decoy)c.globalAlpha=.63;
      if(e.skillTime>0||e.protected||e.summoned){
        const col=e.protected?'#ff6855':e.summoned?'#89f9ff':'#ffb937';
        oval(null,0,0,w*.85,w*.33,col,2.6);
        glow(col,0,y,w,w*.78,.36);
      }
      oval('#07061666',0,2,w*.58,w*.2);
      glow('#090412',0,2,w*.95,w*.36);
      if(fly)glow(green,0,-3,w*.67,w*.47,.48);
      if(e.haste) {
        const col=livery(type).beam;
        c.save();c.translate(0,y);c.rotate(a);
        for(const s of [-1,0,1]) {
          const offset=s*w*.22, span=1.13*w+abs(sin(t*7+s))*20;
          shape(col+'a0',[-w*.28,offset-2.6,-span,offset,-w*.28,offset+2.6]);
          line(col,1.1,-w*.52,offset,-span*.81,offset);
        }
        c.restore();
      }
      if(e.slow>0||e.stun>0) {
        const col=e.stun>0?(this.emp?'#d395ff':tint.chain):tint.node;
        const edge=e.stun>0?(this.emp?'#8864ff':accent.chain):accent.node;
        oval(edge+'4d',0,0,w*.69,w*.26,col,1.7);
        glow(col,0,0,w*.71,w*.32,.72);
        for(let i=0;i<5;i++){
          const u=t*3+i*1.25; oval(edge,cos(u)*w*.61,sin(u)*w*.22,2);
        }
      }
      c.save();c.translate(0,y);
      if(type==='tank'||type==='swarm')c.rotate(a);
      else if(cos(a)<-.1)c.scale(-1,1);
      if(type==='drone'||type==='warden')c.rotate(.14*sin(a)+.045*cos(t*4));
      equipment(e,t);
      if(type==='runner')runner((e.distance??time*173)/173);
      if(type==='tank')tank((e.distance??time*66)/66);
      if(type==='boss')boss((e.distance??time*55)/55);
      if(type==='swarm'){
        shape(green+'aa',[-8,-5,-33-4*sin(20*t),0,-8,5]);shard();
      }
      if(type==='drone'||type==='warden'){
        if(type==='drone')both(()=>{
          const end=17+3*sin(t*16);
          glow(green,17,9,10,15);
          shape(green,[14,6,17,end,20,6]);
          shape(steel,[16,5,17,end-3,19,5]);
        });
        drone(type==='warden');
      }
      c.restore();
      const hit=this.flash.get(e);
      if(hit) {
        glow(hit.col,0,y,w*.95,w*.8,max(0,1-hit.age*5));
        glow('#fffdda',0,y,w*.45,w*.45,max(0,1-hit.age*7));
      }
      if(e.shield>0) {c.save();c.translate(0,y);shield(type==='boss'?76:type==='warden'?40:33,t,livery(type).beam);c.restore();}
      if(e.reinforced) {
        const col=e.sector==='spire'?faction.overlord.beam:green;
        c.save();c.translate(0,y);
        both(()=>{
          const dx=w*.88+6;
          line(ink,5,dx-5,-13,dx,-7,dx,7,dx-5,13);
          line(col,2.6,dx-5,-13,dx,-7,dx,7,dx-5,13);
        });c.restore();
      }
      if(e.stun>0) {
        for(let i=0;i<3;i++){
          const x=cos(i*2.1+t*7)*17, sy=sin(i*2.1+t*7)*4-h*1.75;
          lamp(x,sy,this.emp?'#d395ff':tint.chain,2.2);
        }
      }
      if(bars&&e.maxHp)health(e);
      c.restore();
    }
    draw(ctx,game,time,dt=0) {
      c=ctx;c.save();c.lineCap=c.lineJoin='round';
      this.emp=max(0,this.emp-dt);
      const enemies=game.enemies.map(e=>this.figure(e,dt));
      const stack=[...game.towers,...enemies].sort((a,b)=>a.y-b.y);
      for (const obj of stack) {
        if(tint[obj.type]){
          const state=this.anim.get(obj);
          if(state)state.recoil=max(0,state.recoil-dt*6);
          this.tower(ctx,obj,time);
        } else {
          const hit=this.flash.get(obj);
          if(hit){hit.age+=dt;if(hit.age>.2)this.flash.delete(obj);}
          this.enemy(ctx,obj,time,undefined,false);
        }
      }
      for(const e of enemies) {
        c.save();c.translate(e.x,e.y);health(e);c.restore();
      }
      const text=[];
      for (const f of this.fx) {
        const {x,y,col,kind}=f;
        const u=min(.999,f.t/f.len), v=1-u;
        f.t+=dt;
        c.save();c.globalAlpha*=min(1,v*1.55);
        if(kind==='charge'){
          const a=min(1,u*2.3),X=x+(f.X-x)*a,Y=y+(f.Y-y)*a-32*sin(PI*a);
          line('#460d22',7,x,y,X,Y);
          line(col,3,x,y,X,Y);
          glow(col,X,Y,22,22,.95);
          oval('#fff5ca',X,Y,4);
        } else if(kind==='shutdown'){
          // A signal sweeping down the chassis as power cuts out.
          for(let i=0;i<3;i++)oval(null,x,y-46+u*80-i*10,54*v+9,15*v+2,col,3*v);
        } else if(kind==='guard'){
          const r=53+23*sqrt(u);
          oval('#23f8d622',x,y,r,r,col,3*v);
          glow(col,x,y,r,r,.56*v);
          c.translate(x,y);shield(r,time,col);
        } else if(kind==='beam') {
          const track=f.type==='node'&&f.h.hp>0;
          tracer(f.type,x,y,track?f.h.x:f.X,track?bodyY(f.h):f.Y,u);
        } else if(kind==='sparks') sparks(f,u);
        else if(kind==='text') text.push(f);
        else if(kind==='boom')burst(f,u);
        else if(kind==='deploy') {
          glow(col,x,y-27,68,84,v);
          oval(null,x,y-79*u,47,16,col,3*v);
          shape(fade(y-79*u,y,col+'88',col+'00'),[x-47,y-79*u,x+47,y-79*u,x+47,y,x-47,y]);
        } else if(kind==='blast') {
          const s=f.radius*(1-v**3);
          oval(accent.chain+'75',x,y,s,s*.77,col,5*v);
          oval(null,x,y,s*.92,s*.69,paint.chain[0],2*v);
        } else if(kind==='barrier') {
          const e=f.unit,b=e.type==='boss'?76:e.type==='warden'?40:33;
          const radius=b*(.45+.85*sqrt(u))*(e.zoom??1);
          oval(col+'22',e.x,bodyY(e),radius,radius*.95,col,4*v);
          glow(col,e.x,bodyY(e),b*1.4,b*1.4,.56*v);
        } else if(kind==='emp') {
          const r=20+1800*(1-v*v);
          const g=c.createRadialGradient(x,y,r*.7,x,y,r);
          g.addColorStop(0,'#4221ff0a');g.addColorStop(.95,'#ab48ff66');g.addColorStop(1,'#dfc7ffb9');
          oval(g,x,y,r,r,'#eaffff',6*v);
          oval(null,x,y,r*.93,r*.93,col,4*v);
          if(u<.26) {c.fillStyle='rgba(140,255,255,'+(.21*(1-u/.26))+')';c.fillRect(0,0,2200,2200);}
        }
        c.restore();
      }
      c.textAlign='center';c.font='900 20px "Arial", sans-serif';c.lineWidth=4;c.strokeStyle='#110c1e';
      for(const f of text) {
        const p=min(f.t/f.len,1), y=f.y-48*sqrt(p);
        c.save();c.globalAlpha*=min(1,(1-p)*3);c.fillStyle=f.col;
        c.strokeText(f.label,f.x,y);c.fillText(f.label,f.x,y);c.restore();
      }
      c.restore();
      if(dt>0)this.fx=this.fx.filter(f=>f.t<f.len);
    }
  }
  window.CombatRenderer=CombatRenderer;
})();
