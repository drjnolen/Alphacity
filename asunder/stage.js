// Alpha City lighting. The painted floor and light shafts are baked once when
// entering a sector. Lamps, mist, weather and combat reflections stay live.
const Stage=(()=>{
  const {PI,sin,cos,max,min}=Math, tau=PI*2;
  const props=document.getElementById('machinery');
  const sectors={
    // Sky color, sources (x,y,radius,color), steam vents, weather, key light.
    tangle:['#228eff',[[108,185,188,'#ff4026'],[270,106,178,'#ff405a'],[658,92,312,'#ff124c'],[980,93,255,'#ff2277'],[1218,110,225,'#f4104d'],[1495,185,224,'#11e5fe'],[260,635,219,'#ff431a'],[480,664,220,'#1989ff'],[965,668,224,'#ff441b'],[1304,655,205,'#00dfff']],[[168,360],[240,145],[443,661],[940,675],[1417,228]],'rain',-.62],
    city:['#8139ff',[[194,160,160,'#22efff'],[409,84,303,'#ff0b66'],[683,83,200,'#188afc'],[890,99,300,'#fe2595'],[1202,110,260,'#ff1b80'],[975,630,225,'#fc19b8'],[488,602,240,'#e61394']],[[230,106],[626,695],[962,90],[1300,600]],'rain',.8],
    bazaar:['#e166ff',[[280,166,220,'#ff970f'],[500,109,230,'#e317fa'],[681,89,270,'#ee1d84'],[900,100,285,'#f02aff'],[1180,102,230,'#fa198e'],[1400,168,180,'#ffb533'],[378,601,190,'#ff2bef'],[1150,619,265,'#d144ff']],[],'gold',-.55],
    foundry:['#23abbc',[[196,103,192,'#ff4a0a'],[622,125,360,'#ff4900'],[738,86,230,'#ff830b'],[972,70,273,'#ff5004'],[1250,93,220,'#ef4003'],[1400,125,205,'#ff7809'],[320,670,240,'#fd5209'],[730,677,285,'#ff670a'],[1522,650,300,'#ff6500']],[[235,111],[607,140],[741,655],[964,118],[1280,682]],'fire',.72],
    relay:['#166efb',[[224,116,219,'#029aff'],[507,99,304,'#00ffff'],[895,80,310,'#0c9aff'],[1211,95,282,'#15d4ff'],[567,657,210,'#0cffff'],[1160,661,250,'#159aff']],[[92,250],[1301,632]],'signal',-.8],
    morgue:['#63ffe1',[[270,126,271,'#0ebccf'],[421,103,240,'#11f4dd'],[789,92,330,'#03b6ff'],[1083,118,289,'#20ebe2'],[1241,128,226,'#079ee2'],[479,678,201,'#07cffb'],[982,632,250,'#42dfef']],[[309,146],[726,138],[1060,134],[120,547],[485,649],[1305,559]],'snow',.6],
    piers:['#81dbfa',[[346,135,210,'#ff600d'],[635,105,275,'#fa6503'],[890,100,240,'#fda210'],[1192,110,259,'#ff5810'],[259,604,202,'#d3fd1b'],[841,685,265,'#ffa000'],[1257,614,250,'#b0ff24']],[[152,628],[540,119],[935,633],[1395,608]],'rain',.58],
    bliss:['#fff3ac',[[330,126,342,'#ffc87d'],[713,75,299,'#ffe4a0'],[1013,78,318,'#ffc878'],[1335,167,255,'#ff9480'],[468,640,205,'#ff877a'],[1154,640,229,'#ff7490']],[],'petal',.67],
    corrective:['#c9f5f4',[[244,83,231,'#8bff00'],[390,63,190,'#81ff0f'],[805,96,277,'#87ff03'],[1173,68,252,'#77ff05'],[1465,155,212,'#84fb14'],[269,654,218,'#abff26'],[1280,657,246,'#9afe00']],[[255,151],[1369,633]],'lab',-.65],
    spire:['#ffad51',[[247,148,236,'#ffa72e'],[480,112,238,'#ff801a'],[816,117,326,'#02ff81'],[1069,100,248,'#ffc247'],[1340,127,210,'#ff851a'],[480,635,224,'#ff8432'],[1267,631,278,'#fa8b28']],[],'gold',-.78]
  };
  const make=(w,h)=>{const canvas=document.createElement('canvas'); canvas.width=w;canvas.height=h;return canvas};
  const seedRand=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function stroke(c,color,size,...points){
    c.strokeStyle=color;c.lineWidth=size;c.beginPath();for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.stroke();
  }
  const lamps=new Map();
  function light(c,x,y,w,h,col,power=1){
    let sprite=lamps.get(col);
    if(!sprite){
      sprite=make(144,144);
      const g=sprite.getContext('2d'),f=g.createRadialGradient(72,72,0,72,72,72);
      for(const [pct,alpha] of [[0,'ff'],[.19,'c0'],[.44,'62'],[.73,'1e'],[1,'00']])f.addColorStop(pct,col+alpha);
      g.fillStyle=f;g.fillRect(0,0,144,144);lamps.set(col,sprite);
    }
    const a=c.globalAlpha;c.globalAlpha=a*power;
    c.drawImage(sprite,x-w,y-h,w*2,h*2);c.globalAlpha=a;
  }
  function gleam(c,x,y,col,size,strength){
    light(c,x,y,size*1.15,size*.034,col,strength*.45);
    light(c,x,y,size*.46,size*.1,col,strength*.65);
    light(c,x,y,size*.08,size*.15,'#fff8ed',strength);
  }
  // A small fractal density tile with a feathered edge. Multiple lobes at
  // different velocities give drifting vapour volume without a video loop.
  let steam;
  function plume(){
    if(steam)return steam;
    const rand=seedRand(91827),s=128,img=make(s,s),c=img.getContext('2d');
    for(let cell=6;cell<=96;cell*=2){
      const noise=make(cell,cell),ctx=noise.getContext('2d');
      for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
        ctx.fillStyle='rgba(255,255,255,'+rand()+')';ctx.fillRect(x,y,1,1);
      }
      c.globalAlpha=1/Math.sqrt(cell/6);
      c.drawImage(noise,0,0,s,s);
    }
    const data=c.getImageData(0,0,s,s);
    for(let i=0;i<s*s;i++){
      let a=data.data[4*i+3]/255;
      data.data[4*i+3]=255*max(0,1-((i%s-64)**2+((i>>7)-64)**2)/3700)*max(0,(a-.64)*3);
    }
    c.putImageData(data,0,0);steam=img;return img;
  }
  const fogs=new Map();
  function fog(c,x,y,w,h,col,alpha){
    if(!fogs.has(col)){
      const layer=make(128,128),f=layer.getContext('2d');f.drawImage(plume(),0,0);
      f.globalCompositeOperation='source-in';f.fillStyle=col;f.fillRect(0,0,128,128);fogs.set(col,layer);
    }
    const a=c.globalAlpha;c.globalAlpha=alpha;c.drawImage(fogs.get(col),x-w*.5,y-h*.5,w,h);c.globalAlpha=a;
  }
  // Broken vertical streaks scatter the light from each sign over the paving.
  function reflection(c,x,y,col,r,dir,rand,weight){
    c.save();c.translate(x,y);c.scale(1,dir);
    light(c,0,r*.38,r*.51,r*1.3,col,.13*weight);
    light(c,0,r*.55,r*.12,r*1.53,col,.20*weight);
    for(let j=0;j<4;j++){
      const cx=(rand()-.5)*r*.42;
      for(let i=0;i<120;i++){
        const m=rand(),dy=r*1.55*m,dx=cx+(rand()-.5)*(11+24*m)+sin(dy*.109)*4;
        const w=1+rand()**3*(11+26*m);
        c.globalAlpha=weight*(.18+.67*rand())*(1-m)**1.12;
        c.fillStyle=i%13?col:'#fffedd';
        c.fillRect(dx-w*.5,dy,w,.35+rand()**2*3);
      }
    }
    c.restore();
  }
  function shaft(c,x,y,dx,dy,w,col,power){
    c.save();c.translate(x,y);c.transform(1,0,dx/dy,1,0,0);
    const g=c.createLinearGradient(0,0,0,dy);
    g.addColorStop(0,col+'f7');g.addColorStop(.33,col+'90');g.addColorStop(1,col+'00');c.fillStyle=g;
    for(const [k,l,m] of [[0,1.3,.21],[0,1,.45],[.16,.46,.31],[-.46,.07,.5],[.47,.014,.6],[.6,.13,.4]]){
      c.globalAlpha=power*m;
      c.beginPath();c.moveTo((k-l/2)*w,y<10?0:-8);c.lineTo((k+l/2)*w,0);
      c.lineTo((k+l/2)*w*1.9,dy);c.lineTo((k-l/2)*w*1.9,dy);c.fill();
    }
    c.restore();
  }
  function crossing(c,x,y,dx,dy,size,rand){
    c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
    const len=Math.hypot(dx,dy);
    c.globalAlpha=.19;
    for(const [a,w] of [[-1,4],[1,6],[0,1.3]]){
      stroke(c,'#060c22',w,0,size*a,len,size*a);
    }
    for(let i=0;i<len;i+=64){
      stroke(c,'#020417',7,i,-size,i,size);
      stroke(c,'#020417',3,i,-size,i+64,size);
    }
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(0,-1.4*size);c.quadraticCurveTo(len*.44,(-3-i)*size,len,-size*(1+rand()));c.lineWidth=i*1.6+1;c.stroke();
    }
    c.restore();
  }
  // Edge wear follows the authored route; keep the center clear for units.
  function roadway(c,map,rand,style){
    c.save();c.lineJoin='round';c.lineCap='butt';
    const road=new Path2D();for(const [x,y] of map.path)road.lineTo(x,y);
    if(style!=='petal'){
      for(const [width,color] of [[74,'#05021612'],[64,'#08061412'],[56,'#170c2008']]){
        c.lineWidth=width;c.strokeStyle=color;c.stroke(road);
      }
      c.lineWidth=50;c.strokeStyle='#a9cdf43a';c.stroke(road);
      c.lineWidth=42;c.strokeStyle='#0a112d16';c.stroke(road);
    }
    for(let j=1;j<map.path.length;j++){
      const [x,y]=map.path[j-1],[X,Y]=map.path[j],len=Math.hypot(X-x,Y-y);
      c.save();c.translate(x,y);c.rotate(Math.atan2(Y-y,X-x));
      if(style!=='petal'){
        for(let i=35;i<len-9;i+=76){
          stroke(c,'#06091650',1,i,-22,i,22);
          stroke(c,'#fff6e225',1,i+1.1,-22,i+1.1,22);
          for(const s of [-1,1]){
            c.fillStyle='#060b2080';c.fillRect(i+3,19*s,2,2);
            if(i%152===35){
              c.fillStyle='#130e25';c.fillRect(i-8,s*28-2,16,4);
              c.fillStyle='#ffce69';c.fillRect(i-5,s*28-1,10,2);
              light(c,i,s*28,15,8,'#ffa037',.54);
            }
          }
        }
        for(let i=0;i<len*.27;i++){
          const p=rand()*len,q=(rand()-.5)*46;
          stroke(c,rand()>.5?'#fff4d721':'#03091a2b',rand()*1.2+.3,p,q,p+rand()**3*18,q+rand()*2);
        }
      }
      c.restore();
    }
    c.restore();
  }
  function details(c,map,rand,weather){
    const park=weather==='petal',lab=weather==='lab',opulent=weather==='gold';
    for(let j=0;j<80;j++){
      const x=120+rand()*1360,y=155+rand()*446;
      for(let i=0;i<18;i++){
        const X=x+(rand()-.5)*137,Y=y+(rand()-.5)*49;
        const w=rand()**3*3.4+.6;
        if(!park&&!opulent&&!lab){
          stroke(c,'#05061585',w,X,Y,X+2*w,Y+1);
          stroke(c,weather==='fire'?'#e69e5859':'#95bcde42',1,X,Y-w*.5,X+w*1.55,Y-w*.5+.5);
        }else if(park){
          c.fillStyle=rand()>.6?'#ffd9d4a0':'#ff3e7a90';
          c.beginPath();c.ellipse(X,Y,w*1.35,w*.73,rand()*3,0,tau);c.fill();
        }
      }
    }
    for(const [x,y] of map.slots){
      c.save();c.translate(x,y);
      light(c,4,3,96,74,'#06061b',.55);
      if(!park){
        c.scale(1,.73);
        c.strokeStyle=opulent?'#ffc14573':lab?'#10173c70':'#7c9cbc50';
        c.lineWidth=1;c.beginPath();c.arc(0,0,58,0,tau);c.stroke();
        for(let j=0;j<4;j++){
          c.rotate(Math.PI/2);c.beginPath();c.arc(0,0,63,-.34,.34);c.lineWidth=3;c.stroke();
          for(let i=-1;i<=1;i++)stroke(c,c.strokeStyle,1,65,i*5,70,i*5);
        }
      }else{
        for(let i=0;i<80;i++){
          const a=rand()*tau,dx=58*cos(a),dy=42*sin(a);
          stroke(c,rand()<.5?'#79912f87':'#b9c644b5',2,dx,dy,dx+rand()*6-3,dy-rand()*13);
        }
      }
      c.restore();
    }
  }
  function bake(canvas,id){
    const c=canvas.getContext('2d'),rand=seedRand(99+id.charCodeAt(0)),map=MAPS[id];
    const [sky,fixtures,,weather,dir]=sectors[id];
    c.clearRect(0,0,1600,746);
    const lightMap=weather==='lab'||weather==='petal';
    c.fillStyle=lightMap?'#0c203915':'#06082622';c.fillRect(0,0,1600,746);
    // Bands of open sky, softened structural shadows and stray debris.
    roadway(c,map,rand,weather);details(c,map,rand,weather);
    if(weather==='rain'||weather==='fire'||weather==='signal'||weather==='lab'){
      crossing(c,114,5,428,732,21,rand);
      crossing(c,1584,-7,-409,766,18,rand);
      crossing(c,860,-170,-354,966,36,rand);
    }
    if(weather==='petal')for(let i=0;i<440;i++){
      const x=rand()*1600,y=rand()**2*290;
      c.fillStyle='#06173020';c.beginPath();c.ellipse(x,y,rand()*41,rand()*17,-.6,0,tau);c.fill();
    }
    c.globalCompositeOperation='lighter';
    for(const [x,y,r,col] of fixtures){
      if(weather!=='petal')reflection(c,x,y,col,r,y>370?-1:1,rand,lightMap?.27:.74);
      light(c,x,y,r*.63,r*.66,col,.26);
    }
    shaft(c,435,0,dir*370,707,244,sky,.25);
    shaft(c,1123,0,dir*340,747,106,sky,.23);

    const [gx,gy]=map.path[0],[cx,cy]=map.path.at(-1);
    light(c,gx+24,gy,242,118,'#ff1b10',.33);
    light(c,cx-64,cy,288,154,'#06d7ff',.17);
    c.globalCompositeOperation='source-over';
  }
  let current;
  function floor(c,t,id,reduced){
    if(current!==id){
      bake(document.getElementById('illumination'),id);
      current=id;
    }
    const [sky,fixtures,vents,weather]=sectors[id];
    c.save();c.globalCompositeOperation='lighter';
    fixtures.forEach(([x,y,r,col],i)=>{
      const pulse=.76+.14*sin(i*52+t*2.2)+.1*cos(t*4.7+i);
      light(c,x,y,r*.58,r*.68,col,pulse*.15);
      if(i%4===1)gleam(c,x,y,col,r*.34,pulse*.51);
    });
    for(const [x,y] of vents){
      for(let i=0;i<6;i++){
        const u=(t*.33+i/6+x)%1,d=37+u*114;
        fog(c,x+u*(sin(t*1.3+x+u*3)*17+21),y-u*111,d,d*1.45,weather==='fire'?'#ffa278':'#a4edf9',.28*(1-u));
      }
    }
    if(weather==='lab'){
      const x=808+sin(t*.55)*563;
      shaft(c,805,66,x-805,539,64,'#4bff0a',.28);
      stroke(c,'#8dff4040',2,803,77,x,605);
    }
    if(!reduced&&weather==='rain'){
      for(let i=0;i<45;i++){
        const a=i*3.168, u=(t*(1.6+.4*sin(a))+i*.65)%1;
        const x=129+((i*411+Math.floor(t*(1.6+.4*sin(a))+i*.65)*181)%1349),y=153+(i*1237%438);
        c.globalAlpha=.4*(1-u);c.strokeStyle=i%4?'#77cffa':'#ff6c9b';c.lineWidth=1;
        c.beginPath();c.ellipse(x,y,11*u,3.4*u,0,a,a+4.5);c.stroke();
        if(u<.35)c.fillRect(x,y-sin(u*8)*4,1.6,2);
      }
    }
    c.restore();
  }
  function air(c,t,id,reduced){
    const [sky,fixtures,,weather,dir]=sectors[id],map=MAPS[id];
    const [gx,gy]=map.path[0],[cx,cy]=map.path.at(-1);
    c.save();c.globalCompositeOperation='lighter';
    // Floor haze, hanging light and a slow mist layer across the approach.
    for(let i=0;i<7;i++){
      const x=(i*477+30*t)%2200-300,y=135+(i%2)*440+46*sin(i*12+t*.41);
      fog(c,x,y,730,223,sky,weather==='snow'?.22:.094);
    }
    for(const i of [1,3]){
      const [x,y,r,col]=fixtures[i];
      if(y<300)shaft(c,x,y,dir*139,295,86+23*sin(t*.55+i),col,.13);
    }
    const pulse=.82+.17*sin(t*2);
    gleam(c,gx+13,gy-6,'#ff1e19',112,pulse);
    gleam(c,cx+26,cy-79,'#46eaff',106,pulse*.7);
    light(c,cx+26,cy-71,35,102,'#4defff',.24*pulse);
    if(!reduced)for(let i=0;i<175;i++){
      const layer=i%5, k=i*123.768;
      if(weather==='rain'){
        const v=(i*337.71+t*(481+layer*92))%900;
        const x=((k*5)%1900)-v*.21,y=v-80;
        c.globalAlpha=.095+layer*.03;
        stroke(c,i%4?'#91c9ff':'#ffc4c8',.6+layer*.15,x,y,x-2-layer*.8,y+9+layer*4);
      }else if(weather==='fire'){
        const f=fixtures[i%fixtures.length],u=(i*.754+t*(.23+.09*sin(k)))%1;
        const x=f[0]+sin(k)*118+u*63*sin(8*u+k),y=f[1]+51-u*(220+109*sin(k));
        const fade=sin(PI*u);
        c.globalAlpha=fade;
        if(layer===4)light(c,x,y,10,10,'#ff4f00',.85);
        stroke(c,layer%2?'#ff7a23':'#ffc466',1.1+layer*.32,x,y,x+2*sin(k+8*u),y-2-layer);
      }else if(weather==='signal'||weather==='lab'){
        const y=747-((k+t*(36+i%93))%800);
        c.globalAlpha=.21+.16*sin(i+t);
        c.fillStyle=weather==='lab'?'#8dff34':'#5dfbff';
        c.fillRect(79+(i*1531)%1450,y,1.5,4+layer*3);
      }else if(layer===4){
        const x=(i*653.5+t*15)%1640,y=745-((k+t*27)%753);
        light(c,x,y,8,8,sky,.4+.35*sin(t+i));
      }
    }
    c.restore();
  }
  function tile(c,x,y,w,h,sx,sy,sw,sh){
    c.drawImage(props,sx,sy,sw,sh,x,y,w,h);
  }
  function pad(c,x,y,hot,t,armed){
    const f=hot?1.11:1;
    c.save();c.translate(x,y);c.scale(f,f);
    light(c,9,11,76,54,'#020617',.92);
    if(!props.naturalWidth)c.drawImage(pads[+hot],-65,-56,130,112);
    else{
      tile(c,-52,-40,104,82,10,22,606,495);
      const color=hot||armed?'#99ffff':'#3adffe';
      c.globalCompositeOperation='lighter';
      light(c,0,-2,43,32,color,hot?.62:.17);
      for(const s of [-1,1])for(const q of [-1,1])light(c,s*27,q*21-3,18,11,color,.48);
      const a=.83+.17*sin(3*t);
      light(c,0,-2,23,21,color,.36*a);
      c.fillStyle=hot?'white':'#c2faff';
      c.fillRect(-13,-5,26,6);c.fillRect(-3,-15,6,26);
      if(hot||armed){
        c.scale(1,.77);c.rotate(t*.95);
        for(let i=0;i<4;i++){
          c.rotate(.5*PI);c.beginPath();c.arc(0,0,59,0,1.07);c.strokeStyle=color;c.lineWidth=hot?3:2;c.stroke();
        }
      }
    }
    c.restore();
  }
  return {floor,air,light,gleam,tile,pad,sectors,ready:()=>props.naturalWidth>0};
})();
