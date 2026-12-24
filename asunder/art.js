const icon = (name) => {
  const paths = {
    shield:'<path fill="#0c516d" d="m12 1 10 3v7q-1 7-10 12Q3 18 2 11V4z"/><path fill="currentColor" stroke="none" d="M12 4 5 6v5q1 5 7 8z"/>',
    coin:'<path stroke="#ffda62" fill="#da8116" d="M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0Z"/><circle stroke="#ffe585" fill="#793f08" cx="12" cy="12" r="7.4" stroke-width="1"/><path fill="#ffce42" stroke="none" d="m13 5 4.5 6-6.5 8-4.5-6z"/><path stroke="none" fill="#fff4b6" d="M13 5 6.5 13l5-1z"/>',
    wave:'<path stroke="none" fill="currentColor" d="m1 5 11 6 11-6v5l-11 6L1 10zm0 8 11 6 11-6v4L12 23 1 17zm4-9 7-3 7 3-7 4z"/>',
    fast:'<path fill="currentColor" stroke="none" d="M2 4v16l10-8zm10 0v16l10-8z"/>',
    play:'<path fill="currentColor" stroke="none" d="M4 2v20l11-10zm10 0v5l5 5-5 5v5l10-10z"/>',
    pause:'<path fill="currentColor" stroke="none" d="M5 4h5v16H5zm9 0h5v16h-5z"/>',
    sound:'<path fill="currentColor" d="M3 9h3l5-4v14l-5-4H3z"/><path d="M15 8q4 4 0 8m3-11q7 7 0 14"/>',
    mute:'<path fill="currentColor" d="M3 9h3l5-4v14l-5-4H3z"/><path d="m16 9 6 6m-6 0 6-6"/>',
    pin:'<path d="M12 22s8-9 8-13a8 8 0 1 0-16 0c0 4 8 13 8 13Z"/><circle cx="12" cy="9" r="2.3"/>',
    book:'<path d="M2 4q5-1 10 2 5-3 10-2v15q-5-1-10 2-5-3-10-2zM12 6v15"/><path d="m5 9 4 1m-4 3 4 1m6-4 4-1m-4 5 4-1" stroke-width="1.4"/>',
    emp:'<path d="M8 3A10 10 0 0 0 3 16M16 21a10 10 0 0 0 5-13M6 8a7 7 0 0 0 0 8M18 8a7 7 0 0 1 0 8" stroke-width="1.3"/><path fill="currentColor" stroke="none" d="M16 0 5 14h6l-3 10 11-14h-6z"/>',
    radio:'<circle cx="12" cy="10" r="2"/><path d="M6 3q-8 7 0 14M18 3q8 7 0 14M8 6q-4 4 0 8M16 6q4 4 0 8M12 12l-4 10m4-10 4 10"/>',
    cross:'<path d="m5 5 14 14M19 5 5 19"/>',
    aim:'<circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
    skull:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3 13V8l5-5h8l5 5v5l-4 3v5h-2v-3h-2v3h-2v-3H9v3H7v-5zM6 9l5 2v3H8l-2-2zm12 0-5 2v3h3l2-2z"/>'
  };
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+paths[name]+'</svg>';
};

// Original recessed steel sockets, lit separately from the placement rings.
function socket(active){
  const sheet=document.createElement('canvas');
  sheet.width=260; sheet.height=224;
  const c=sheet.getContext('2d');
  c.translate(130,112); c.scale(2,1.65);
  const layer=(r,y,colors,stroke,width=1)=>{
    let grad=c.createLinearGradient(0,y-r,0,y+r);
    colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v));
    c.beginPath();
    for(let i=0;i<8;i++){
      const a=(i+.5)*Math.PI/4;
      c.lineTo(Math.cos(a)*r,y+Math.sin(a)*r);
    }
    c.closePath(); c.fillStyle=grad; c.fill();
    c.strokeStyle=stroke; c.lineWidth=width; c.stroke();
  };
  c.shadowColor='#050714'; c.shadowBlur=15; c.shadowOffsetY=9;
  layer(50,6,['#121733','#171a37','#06091a'],'#0c0c20',4);
  c.shadowColor='transparent';
  c.shadowOffsetY=0;
  layer(49,2,['#323958','#818bb2','#373b61','#232949'],'#151934',2);
  layer(48,-2,['#a7b2d8','#4c5a80','#363d64'],'#0b1124',2);
  layer(42,-2,['#141c34','#1c2f49','#31486b'],'#0b1124',3);
  layer(38,-1,active?['#1e5574','#247999']:['#12182e','#232f4b'],'#556787',1);
  const light=active?'#fff':'#91eeff';
  c.shadowColor='#33dfff'; c.shadowBlur=active?22:9;
  c.lineWidth=3; c.strokeStyle=light;
  for(let i=0;i<4;i++){
    c.rotate(Math.PI/2);
    c.beginPath();c.moveTo(-12,42);c.lineTo(12,42);c.stroke();
  }
  c.fillStyle=active?'white':'#d2f9ff';
  c.beginPath(); c.rect(-14,-5,28,8); c.rect(-4,-16,8,30); c.fill();
  return sheet;
}
const pads=[socket(false),socket(true)];
function glow(c,x,y,r,color,power){
  let g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba('+color+','+power+')');g.addColorStop(1,'rgba('+color+',0)');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
const lights={
 tangle:[[238,114,97,'255,14,15'],[965,57,145,'255,23,55'],[930,672,86,'255,40,5']],
 city:[[414,58,85,'255,16,115'],[1194,624,73,'255,0,104'],[683,643,75,'255,7,163'],[1280,130,72,'0,203,255']],
 foundry:[[632,103,130,'255,94,5'],[295,711,113,'255,100,2'],[1543,114,115,'255,101,8'],[981,37,102,'255,119,20']],
 bazaar:[[701,92,130,'204,27,250'],[39,519,123,'200,18,243'],[1537,569,116,'227,41,215']],
 morgue:[[288,120,108,'0,232,241'],[1498,628,74,'39,152,222']],
 spire:[[800,61,114,'32,255,102']],
 piers:[[725,692,124,'131,255,6'],[1358,680,160,'205,247,23']],
 corrective:[[817,40,130,'71,255,13'],[279,33,87,'102,244,28'],[1278,654,94,'102,244,28']]
};
function markAt(game,d){
  const seg=game.segments.find(s=>s.end>=d);
  return [seg.x+seg.dx*(d-seg.start),seg.y+seg.dy*(d-seg.start),seg.angle];
}
function routeMarkers(game){
  let marks=[];
  if(game.sector==='bliss'){
    for(let d=115;d<game.length-95;d+=230)marks.push(markAt(game,d));
  }else{
    for(const seg of game.segments){
      const length=seg.end-seg.start;
      if(length<115)continue;
      const count=Math.ceil(length/380);
      for(let i=0;i<count;i++)marks.push(markAt(game,seg.start+length*(i+.5)/count));
    }
  }
  const gate=['corrective','piers'].includes(game.sector);
  const halfway=markAt(game,game.length/2);
  if(gate)marks=marks.filter(([x,y])=>Math.hypot(x-halfway[0],y-halfway[1])>58);
  return {marks,gate,halfway};
}
function atmosphere(c,t,build,reduced,game){
  const id=game.sector, path=MAPS[id].path, [gx,gy]=path[0], [cx,cy]=path.at(-1);
  const {marks,gate,halfway}=game.routeMarkers??=routeMarkers(game);
  c.save();
  c.globalCompositeOperation='lighter';
  glow(c,gx,gy,119,'255,9,21',.35+.12*Math.sin(t*3));
  glow(c,cx+32,cy-70,131,'12,223,254',.29+.1*Math.sin(t*2));
  lights[id]?.forEach(([x,y,r,col],i)=>glow(c,x,y,r,col,.21+.13*Math.sin(i*12+t*2.5)));
  if(id==='relay') {
    for(const [x,y] of [[289,47],[1456,38]])for(let i=0;i<3;i++){
      let u=(t*.33+i/3)%1;
      c.strokeStyle='#6ef6ff';c.lineWidth=2;c.globalAlpha=(1-u)*.4;
      c.beginPath();c.ellipse(x,y,46+154*u,22+69*u,0,0,2*Math.PI);c.stroke();
    }
  }
  if(!reduced){
    const color=id==='foundry'?['#ff6e28','#ffa223','#fda156']:id==='bliss'?['#e11816','#ff8977','#ffcc8b']:id==='morgue'?['#ffffff','#eeeeff','#ceffff']:['#ff738b','#fff4ab','#74edff'];
    const falling=['bliss','morgue'].includes(id);
    for(let i=1;i<124;i++){
      const x=(i*1171.35+18*Math.cos(i+t*.5))%1600, v=(i*177.2+t*(10+i%26))%750,y=falling?v:746-v;
      c.globalAlpha=.4+.36*Math.sin(i+t*2.5); c.fillStyle=color[i%3];
      if(id==='bliss'){
        c.save();c.translate(x,y);c.rotate(i+t*.9);c.beginPath();c.ellipse(0,0,4,1.6,0,0,Math.PI*2);c.fill();c.restore();
      }else c.fillRect(x,y,i%2+.9,2.4);
    }
    for(let i=0;i<26;i++){
      let y=(t*(18+i*.8)+i*13)%212;
      c.globalAlpha=(1-y/212)*.8;
      c.fillStyle=i%2?'#80ffff':'#e0fffd'; c.fillRect(cx+40+47*Math.sin(i*9.8+y*.018),cy-34-y,2,3+i%6);
    }
  }
  c.restore();
  if(gate){
    const [x,y,a]=halfway;
    c.save();c.translate(x,y);c.rotate(a);
    const color=id==='corrective'?'#9dff57':'#5beaff';
    c.fillStyle='#0c1327';c.fillRect(-12,-36,24,72);
    c.fillStyle=color;
    for(let i=-1;i<=1;i+=2)c.fillRect(-10,i*32-3,20,6);
    c.globalAlpha=.73+.25*Math.sin(t*4);
    for(let i=-2;i<=2;i++)c.fillRect(i*4,-29,1.8,58);
    c.restore();
  }
  if(build)marks.forEach(([x,y,a],i)=>{
    c.save();c.translate(x,y);c.rotate(a);c.lineWidth=5;c.lineJoin='miter';
    for(let j=0;j<3;j++){
      let v=j*13-13;
      c.beginPath();c.moveTo(v-6,-10); c.lineTo(v+4,0); c.lineTo(v-6,10);
      c.globalAlpha=.65+.28*Math.sin(5*t-i-j*.95);
      c.strokeStyle='#413451'; c.lineWidth=7;c.stroke();
      c.strokeStyle=i===0?'#ffc68e':'#fff2cd';c.lineWidth=4;c.stroke();
    }
    c.restore();
  });
}
function radius(c,x,y,r,color,t){
  c.save();
  c.fillStyle=color+'21'; c.strokeStyle=color+'cc';
  c.lineWidth=2;c.setLineDash([14,6]); c.lineDashOffset=-t*14;
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();c.stroke();
  c.setLineDash([]); c.lineWidth=3;
  c.beginPath(); c.ellipse(x,y,57,48,0,0,2*Math.PI);c.stroke();
  c.restore();
}
