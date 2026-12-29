(() => {
'use strict';
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const {Game,towers,enemies,regions,doctrines}=Defense;
const ids=Object.keys(towers), audio=new AudioDirector();
const canvas=$('#battle'), ctx=canvas.getContext('2d'), dialog=$('#dialog'), inspector=$('#inspector'), tip=$('#tip');
const n2=n=>String(n).padStart(2,'0');
const get=key=>{try{return JSON.parse(localStorage.getItem('asunder.v1.'+key))}catch{return null}};
function set(key,data){try{localStorage.setItem('asunder.v1.'+key,JSON.stringify(data))}catch{}}
const prefs={music:58,sfx:72,mute:false,track:'auto',reduced:matchMedia('(prefers-reduced-motion:reduce)').matches};
const settings=get('prefs');
for(const key of ['music','sfx'])if(Number.isFinite(settings?.[key]))prefs[key]=Math.min(100,Math.max(0,settings[key]));
for(const key of ['mute','reduced'])if(typeof settings?.[key]==='boolean')prefs[key]=settings[key];
if(settings?.track==='synth'||Object.hasOwn(AudioDirector.tracks,settings?.track))prefs.track=settings.track;
const adversaries={
  ai:{name:'The Singularity',color:'#62f899',art:0,desc:'This AI council judges and erases citizens. Its green and silver machines carry out each sentence, from the smallest surveillance drone to the final siege unit.'},
  neural:{name:'Neuralifes',color:'#ff7846',art:50,desc:'Citizens wired to the propaganda network since birth. Their red and orange pursuit suits drive them toward the core. Slow them before they break through.'},
  lord:{name:'Overlords',color:'#ffd05d',art:100,desc:'The dynasties hoard the city’s wealth. Their black and gold armored columns can absorb half the damage of an ordinary shot. Glitchborn rifles ignore armor.'}
};
const color=id=>towers[id]?.color||adversaries[id]?.color||'#b799ff';
const paint=id=>{
  if(adversaries[id])return `--t:${color(id)};--op:${adversaries[id].art}%`;
  let i=ids.indexOf(id);
  return `--t:${color(id)};--pos:${i%2*100}% ${i>1?100:0}%;--posx:${i%2*100}%;--posy:${i>1?90:9}%`;
};
const portrait=id=>id==='pulse'?icon('emp'):`<div class="portrait${adversaries[id]?' opponent':''}"></div>`;
const price=n=>`<span class="price">${icon('coin')}${n}</span>`;
const button=(act,label,cls='')=>`<button class="${cls}" data-act="${act}">${label}</button>`;
const close=`<button class="close" data-act="close" aria-label="Close">${icon('cross')}</button>`;
const wave=()=>game.waves[game.wave-1];
const readouts=data=>`<div class="stats">${Object.entries(data).map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
function dataSheet(s){
  return readouts({Damage:Math.round(s.damage),Interval:+s.interval.toFixed(2)+'s',Range:s.range});
}
const groups=[
  ['Underground',['tangle','bazaar','relay','foundry','morgue','piers']],
  ['Overcity',['bliss','corrective','spire']],
  ['Classic',['city']]
];
const sectors=groups.flatMap(([group,keys])=>keys.map(id=>({...regions[id],...DISPATCH[id],map:MAPS[id],id,group})));
const findZone=id=>sectors.findIndex(s=>s.id===id);
const labels=['','Intro','Low','Moderate','High','Extreme'];
const saveKey=idx=>({city:'save',foundry:'foundry-save'})[sectors[idx].id]||sectors[idx].id+'-save';
function readSave(idx,key=saveKey(idx)){
  const saved=get(key), {id,map}=sectors[idx];
  return Defense.validSave(saved?.state,id,map.slots.length)?saved:null;
}
const stored=get('zone');
let zone=typeof stored==='number'?findZone(stored?'foundry':'city'):Math.max(0,findZone(stored));
const sector=()=>sectors[zone];
// Keep the best verified finish separately from the replaceable run slot.
// Also works for the current session when browser storage is unavailable.
const records={};
function record(id,state){
  const r=records[id],mode=state.difficulty,stars=Defense.starsFor(state);
  if(stars>r[mode]){
    r[mode]=stars;
    set('stars-'+id,r);
  }
}
const unlocked=id=>records[id].normal===3;
const complete=id=>unlocked(id)&&records[id].hard===3;
sectors.forEach(({id},i)=>{
  records[id]={normal:0,hard:0};
  const best=get('stars-'+id);
  for(const mode of ['normal','hard'])if([1,2,3].includes(best?.[mode]))records[id][mode]=best[mode];
  const previous=readSave(i);
  if(previous?.state)record(id,previous.state);
});
const stars=n=>`<span class="stars" role="img" aria-label="${n} of 3 stars">${[1,2,3].map(i=>`<i class="${i<=n?'lit':''}"></i>`).join('')}</span>`;
const medalRule='Win with 1–15 core for one star, 16–19 for two or 20 for three.';
function honors(id){
  const r=records[id];
  return `<div class="honors"><div><b>Normal</b>${stars(r.normal)}</div>
    <div><b>Hard</b>${unlocked(id)?stars(r.hard):'<small>Locked</small>'}</div></div>`;
}
const parked=id=>readSave(findZone(id),'parked-'+id);
const goal=id=>complete(id)?'Sector complete':unlocked(id)?'Finish Hard at 20/20 to complete this sector.':
  parked(id)?'Hard run saved. Finish Normal at 20/20 to resume.':'Finish Normal at 20/20 to unlock Hard.';
const hardButton=id=>unlocked(id)?button('new.hard',parked(id)?'Resume Hard':'Play Hard'):'<button disabled>Hard locked</button>';
const rank=d=>`<span class="risk r${d}" aria-label="Base difficulty ${d} out of 5, ${labels[d]}"><span class="ticks">${'<i></i>'.repeat(5)}</span>${labels[d]}</span>`;

let game,render,answers={},speed=1,selected='',slot=-1,over=-1,modal='',lastKey='',lastPanel='',timer,t=0,prev=0,saveTimer=0;
let vertical=false,aspect=1;
// Map geometry stays in world coordinates. Project units into screen space
// to keep health bars upright and the artwork proportional on narrow displays.
const objects=new WeakMap();
function project(obj){
  if(!obj)return;
  const p=objects.get(obj)||{};
  objects.set(obj,p);
  Object.assign(p,obj);
  p.x=vertical?746-obj.y:obj.x;
  p.y=(vertical?obj.x:obj.y)*aspect;
  p.angle=(obj.angle||0)+(vertical?Math.PI/2:0);
  return p;
}
all('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
$('#deck').innerHTML=ids.map((id,i)=>{
  let s=towers[id];
  return `<button data-act="pick.${id}" class="card" style="${paint(id)}"><kbd>${i+1}</kbd><div class="face">${portrait(id)}<b>${s.name}</b><small>${s.role}</small>${price(s.cost)}</div></button>`;
}).join('');
$('#pads').innerHTML=WORLD.slots.map(([x,y],i)=>`<button data-act="slot.${i}" aria-label="Build site ${i+1}" class="pad" style="left:${x/16}%;top:${y/7.46}%"></button>`).join('');
const cards=all('.card'),sites=all('.pad');
const guard=$('#guard'),fuse=guard.querySelector('.remaining'),seconds=guard.querySelector('strong');
let marked=null;
function showGuard(){
  const charge=game.charge;
  if(!charge||modal){
    if(marked)$('#toast').classList.remove('lower');
    guard.hidden=true;
    marked=null;
    return;
  }
  if(marked!==charge){
    marked=charge;
    const box=sites[charge.slot].getBoundingClientRect();
    const x=box.left+box.width/2,y=box.top+box.height/2;
    guard.hidden=false;
    guard.style.left=x+'px';
    guard.style.top=y+'px';
    guard.classList.toggle('below',y-guard.offsetWidth/2<document.querySelector('header').offsetHeight+46);
    const label=guard.querySelector('.guardLabel');
    const pad=label.offsetWidth/2+5;
    guard.style.setProperty('--shift',Math.max(pad-x,Math.min(0,innerWidth-x-pad))+'px');
    const top=Math.min(y-box.height/2,label.getBoundingClientRect().top);
    $('#toast').classList.toggle('lower',top<innerHeight*.15+$('#toast').offsetHeight+10);
    guard.setAttribute('aria-label','Shield '+towers[game.at(charge.slot).type].name+' at site '+(charge.slot+1));
  }
  fuse.style.strokeDashoffset=100*(1-charge.ticks/(game.shieldSeconds*30));
  seconds.textContent=(Math.ceil(charge.ticks/3)/10).toFixed(1)+'s';
  guard.classList.toggle('critical',charge.ticks<=30);
}
function raidHelp(){
  return 'Minions can plant a charge on a tower. Tap the marked tower within '+game.shieldSeconds+' seconds to shield it. A missed charge disables the tower until the wave ends. It reactivates automatically with all upgrades intact. Fast-forward briefly drops to 1× during the countdown.';
}
function volume(){
  audio.setMusic(prefs.mute||document.hidden?0:prefs.music/100);
  audio.setSfx(prefs.mute?0:prefs.sfx/100);
  $('[data-act=sound]').innerHTML=icon(prefs.mute?'mute':'sound');
  set('prefs',prefs);
}
const inBoss=()=>game.phase==='combat'&&wave().boss;
function music(){
  const mode=modal&&game.active?'pause':inBoss()?'boss':game.phase==='draft'?'build':game.phase;
  audio.setMode(mode,game.sector,prefs.track,inBoss());
}
function save(){set(saveKey(zone),{state:game.save(),answers,speed});set('zone',sector().id)}
function init(difficulty='normal',restore=null){
  render=new CombatRenderer();
  const {map,id,name,difficulty:base}=sector();
  if((restore?.state?.difficulty||difficulty)==='hard'&&!unlocked(id)){
    // Earlier builds allowed starting Hard before a perfect Normal finish.
    if(restore&&!['victory','defeat'].includes(restore.state.phase))set('parked-'+id,restore);
    restore=null;
    difficulty='normal';
  }
  game=new Game(map.path,map.slots,emit,difficulty,restore?.state,id);
  $('#game').dataset.sector=id;
  $('.location span:first-of-type').textContent=name;
  $('.location .tier').innerHTML=rank(base)+(game.difficulty==='hard'?' + Hard':'');
  $('.location').setAttribute('aria-label',name+' · '+labels[base]+' · Switch sectors');
  map.slots.forEach(([x,y],i)=>{
    sites[i].style.left=x/16+'%';sites[i].style.top=y/7.46+'%';
  });
  messages=sector().calls?Object.fromEntries(sector().calls.map((call,i)=>[2+i*3,call])):id==='foundry'?foundryIntel:cityIntel;
  speed=[1,2,3].includes(restore?.speed)?restore.speed:1;
  answers=restore?.answers&&typeof restore.answers==='object'?restore.answers:{};
  lastKey='';
  toast('');deselect();hide();
  if(game.phase==='combat')pause();
  sync();
}
function toast(text,ms=2200){
  clearTimeout(timer);
  $('#toast').hidden=!text;
  $('#toast').textContent=text;
  timer=setTimeout(()=>$('#toast').hidden=true,ms);
}
function error(text){audio.play('error');toast(text)}
function emit(e){
  // Set the boss track's tuning before the opening wave cue sounds.
  if(e.kind==='start')music();
  const [x,y]=sector().map.path.at(-1);
  const pan=p=>((vertical?1-p.y/373:p.x/800-1))*.85;
  render.event({...e,tower:project(e.tower),enemy:project(e.enemy),hits:e.hits?.map(project),origin:project({x,y})});
  if(['charge','protect','disable'].includes(e.kind)){
    if(e.kind==='charge'){
      tip.hidden=true;
      deselect();
      toast('Tower targeted · Tap the shield',game.shieldSeconds*1000);
    }else if(e.kind==='protect'){
      toast('Charge blocked',1100);
    }else{
      if(slot===e.tower.slot)deselect();
      toast('Tower disabled until wave end',2200);
    }
    queueMicrotask(save);
    return;
  }
  if(e.kind==='shot')audio.play(e.tower.type,pan(e.tower));
  else if(e.kind==='kill')audio.play(['tank','boss','warden'].includes(e.enemy.type)?'explode':'kill',pan(e.enemy));
  else if(!['ability','barrier','income','victory','defeat'].includes(e.kind))audio.play(e.kind,e.tower?pan(e.tower):0);
  if(e.kind==='leak'){
    if(!prefs.reduced){
      $('.flash').style.setProperty('--fx','#ff2343');
      $('.flash').animate([{opacity:.9},{opacity:0}],{duration:480});
    }
  }
  if(['waveclear','victory','defeat'].includes(e.kind)){
    deselect();tip.hidden=true;
    if(e.kind==='waveclear'&&game.phase!=='draft')toast(`Wave ${n2(e.wave)} clear   /   +${e.reward} credits${e.interest?' ('+e.interest+' interest)':''}`,3000);
    queueMicrotask(save);
  }
}
function deselect(){
  selected='';slot=-1;over=-1;inspector.hidden=true;lastPanel='';
  $('#hint').hidden=true;
  cards.forEach(el=>el.classList.remove('selected'));
}
function sync(){
  const live=game.phase==='combat', cd=Math.ceil(game.pulseCD);
  if(!game.active&&!modal){
    if(game.phase==='draft')draft();else end();
  }
  music();
  // Reserve space for the boss HUD from the start of the wave. Moving
  // the board mid-combat would move tower defense targets under a finger.
  const board=$('#game'),final=!!wave().boss;
  if(board.classList.contains('finalWave')!==final){
    board.classList.toggle('finalWave',final);
    if(vertical)resize();
  }
  const boss=game.enemies.find(e=>e.type==='boss');
  $('#boss').hidden=!boss;
  if(boss){
    $('#boss div').style.width=Math.max(0,100*boss.hp/boss.maxHp)+'%';
    $('#boss small').textContent=game.enemyStats('boss').name+' · '+Math.ceil(boss.hp)+' HP'+(boss.shield?' + '+Math.ceil(boss.shield)+' SHIELD':'');
    const skill=game.bossSkill, next=skill.triggers[boss.phaseIndex||0];
    const jam=game.towers.some(t=>t.locked>0);
    const active=boss.skillTime>0&&(!['relay','spire'].includes(game.sector)||jam);
    const status=active?boss.skillDetail+' · '+Math.ceil(boss.skillTime)+'s':next?'Next at '+Math.round(next*100)+'% HP':'Final phase';
    $('#boss b').textContent=skill.name+' / '+(boss.protected?'Guarded':status);
    $('#boss').classList.toggle('casting',active||!!boss.protected);
  }
  const key=[game.phase,game.wave,game.credits,game.lives,game.remaining,cd,speed,canIntercept(),game.towers.length,game.charge?.slot,game.lost].join('/');
  if(key!==lastKey){
    lastKey=key;
    $('#lives').textContent=game.lives;
    $('.health').classList.toggle('low',game.lives<=6);
    $('#hp').style.setProperty('--health',game.lives*5+'%');
    $('#cash').textContent=game.credits;
    $('#wave').textContent=n2(game.wave);
    $('#radio').hidden=!canIntercept();
    $('#emp').classList.toggle('cool',!!cd);
    $('#emp b').textContent=cd?cd+'s':'EMP Pulse';
    $('[data-act=speed] span').textContent=(game.charge?1:speed)+'×';
    let forecast=live?game.remaining+' remaining':wave().boss?'Boss intel':wave().total+' hostiles';
    $('#forecast').innerHTML=icon('skull')+'<span>'+forecast+'</span>'+icon('info');
    $('#start').classList.toggle('live',live);
    $('#start span').textContent=live?'In Combat':'Start Wave';
    $('#start i').innerHTML=icon(live?'wave':'play');
    $('#start').style.setProperty('--progress',Math.max(0,1-game.remaining/wave().total)*100+'%');
    cards.forEach((el,i)=>el.classList.toggle('poor',game.credits<towers[ids[i]].cost));
    sites.forEach((el,i)=>{
      const tower=game.at(i);
      el.classList.toggle('filled',!!tower);
      el.setAttribute('aria-label',tower?towers[tower.type].name+' level '+tower.level+' at site '+(i+1)+(tower.disabled?' disabled until the wave ends':''):'Build site '+(i+1));
    });
  }
  showGuard();
  if(slot>=0&&game.at(slot))inspect();
}
function pick(id){
  tip.hidden=true;
  if(selected===id){deselect();return}
  if(towers[id].cost>game.credits){error('Need '+(towers[id].cost-game.credits)+' more credits');return}
  if(slot>=0&&!game.at(slot)){build(slot,id);return}
  if(game.towers.length===sites.length){error('All sites occupied');return}
  deselect();selected=id;
  audio.play('select');
  cards[ids.indexOf(id)].classList.add('selected');
  $('#hint').hidden=false;$('#hint').textContent='Place '+towers[id].name+' on a + site';
}
function build(i,id){
  if(!game.build(i,id)){error('Unable to deploy');return}
  deselect();save();
}
function site(i){
  tip.hidden=true;
  if(game.charge?.slot===i){game.protect(i);return}
  if(game.at(i)?.disabled){toast('Tower disabled until wave end');return}
  if(slot===i){deselect();return}
  if(!game.at(i)&&selected){build(i,selected);return}
  deselect();slot=i;audio.play('select');
  if(!game.at(i)){
    $('#hint').hidden=false;$('#hint').textContent=game.powered?.includes(i)?'Power socket · +30% fire rate':'Choose a faction below to deploy';
  }else inspect();
}
function inspect(){
  const u=game.at(slot),s=game.stats(u),opts=game.options(slot);
  const kills=u.kills+(u.kills===1?' kill':' kills')+(s.execute?' · '+u.executes+' executed':'');
  const key=[slot,u.level,u.target,game.refund(slot),...opts.map(o=>o.cost>game.credits)].join('-');
  if(key===lastPanel){
    $('#kills').textContent=kills;
    return;
  }
  lastPanel=key;
  inspector.style.cssText=paint(u.type);
  inspector.className='panel '+(u.x>800?'left':'right');
  inspector.innerHTML=`${close}<span class="label">${towers[u.type].name} / Lv ${u.level}${game.powered?.includes(slot)?' / +30% rate':''}</span><h2>${u.level>1?s.name:towers[u.type].role}</h2>
  <p style="margin-top:.45em">${s.desc}</p>${dataSheet(s)}
  <small>Target priority</small><small id="kills">${kills}</small><div class="row">${['first','strong','fast','last'].map(m=>button('target.'+m,m,'mode '+(m===u.target?'on':''))).join('')}</div>
  <small>${['','Choose one upgrade path','Final upgrade','Fully upgraded'][u.level]}</small>
  ${opts.map(o=>button('upgrade.'+o.branch,`<div>${o.name}${price(o.cost)}</div><p>${o.desc}</p>`,'option '+(game.credits<o.cost?'poor':''))).join('')}
  ${button('sell','Sell '+price(game.refund(slot)),'sell')}`;
  inspector.hidden=false;
}
function start(){
  if(game.phase==='combat'){pause();return}
  if(!game.towers.length){error('Deploy a faction on a + site first');return}
  deselect();toast('');tip.hidden=true;game.start();save();
  if(game.wave===3)toast('Incoming charges · Tap the marked tower',2600);
}
function empText(){
  return `Stun all enemies for 2 seconds. ${game.has('emp')?'Strip all shields and deal 20%':'Strip half of every shield and deal 12%'} of each enemy’s max health. Recharges in ${game.pulseMax}s and resets each wave. Bosses resist the pulse.`;
}
function showTip(el){
  const [act,id]=el.dataset.act.split('.');
  if(modal||!inspector.hidden||matchMedia('(hover:none)').matches)return;
  let str,accent;
  if(act==='pick'){
    const s=game.stats({type:id,level:1,slot});
    str=`<span class="label">${s.name} / ${s.role}</span><p>${s.desc}</p>${dataSheet(s)}${price(s.cost)}`;accent=s.color;
  }else if(act==='emp'){
    str=`<span class="label">EMP Pulse / E</span><p>${empText()}</p>`;accent='#c09aff';
  }else if(el.id==='forecast'){
    str=`<span class="label">${wave().boss?game.bossSkill.name:wave().name}</span><p>${wave().boss?game.bossSkill.detail:wave().hint}</p>`;accent='#ff8044';
  }else return;
  tip.innerHTML=str;tip.hidden=false;
  const box=el.getBoundingClientRect();
  tip.style.cssText=`--t:${accent};left:${Math.max(10,Math.min(innerWidth-tip.offsetWidth-12,box.x))}px;bottom:${innerHeight-box.y+18}px`;
}
function show(name,html,wide=false,locked=false){
  modal=name;tip.hidden=true;over=-1;
  showGuard();
  dialog.className='panel'+(wide?' wide':'');
  dialog.innerHTML=(locked?'':close)+html;
  $('#scrim').hidden=false;dialog.focus({preventScroll:true});dialog.scrollTop=0;
  music();
}
function hide(){modal='';$('#scrim').hidden=true;music();prev=0;requestFrame()}
function pause(){
  save();
  const tracks=AudioDirector.tracks;
  show('pause',`<span class="label">${sector().name} // ${game.difficulty} · Wave ${n2(game.wave)}</span>
  <h1>Game paused</h1>
  <label class="soundtrack"><b>Soundtrack</b><select id="soundtrack">
    <option value="auto">Auto · ${tracks[inBoss()?'boss':game.sector].name}</option>
    <option value="synth">Original score</option>
    <optgroup label="Loop a track">${Object.entries(tracks).map(([id,track])=>`<option value="${id}">${track.name}</option>`).join('')}</optgroup>
  </select></label>
  ${['music','sfx'].map((v,i)=>`<label class="slider"><b>${i?'Effects':'Music'}</b><input type="range" data-volume="${v}" value="${prefs[v]}" aria-label="${v} volume"><small>${prefs[v]}%</small></label>`).join('')}
  <div class="row">${button('sound','Sound '+(prefs.mute?'off':'on'))}${button('motion','Motion '+(prefs.reduced?'low':'full'))}</div>
  <div class="row">${button('book','Field manual')}${button('sectors','Sectors')}${button('restart','New run')}</div>${button('close','Resume','primary')}`);
  $('#soundtrack').value=prefs.track;
}
function restart(){
  const id=sector().id;
  show('restart',`<span class="label">${sector().name}</span><h1>New run</h1>
  <p>Choosing a mode replaces the current defense. Your best stars are saved.</p>
  ${honors(id)}<p>${medalRule} ${goal(id)}</p>
  <div class="row">${button('new.normal','Normal','primary')}${hardButton(id)}</div>
  <p>On Hard, enemy health and shields rise by 35% and movement speed rises by 8%.</p>`);
}
function draft(){
  show('draft',`<span class="label">Wave ${n2(game.wave-1)} clear / Underground council</span><h1>Choose a doctrine</h1>
  <p>Your choice lasts for the rest of this run.</p>
  <div class="draft">${game.choices.map(id=>{
    const d=game.doctrineInfo(id);return `<button class="option" data-act="choose.${id}" style="${paint(d.type)}">${portrait(d.type)}<b>${d.name}</b><p>${d.desc}</p></button>`;
  }).join('')}</div>`,true,true);
}
function end(){
  const won=game.phase==='victory',id=sector().id,earned=Defense.starsFor(game);
  const normal=game.difficulty==='normal';
  record(id,game);
  const lore=Object.values(answers).filter(Boolean).length;
  const best=Math.max(get('record-'+sector().id+game.difficulty)||0,game.kills);
  set('record-'+sector().id+game.difficulty,best);
  const title=!won?'Core breached':earned===3?normal?'Hard unlocked':'Sector complete':'Core defended';
  const next=normal&&earned===3;
  const prompt=earned===3?(normal?'Perfect defense · Hard mode available':'Perfect defense · Both modes mastered'):
    (earned===2?'Finish with 20 core for three stars.':medalRule);
  show('end',`<span class="label">${sector().name} // ${game.difficulty} · Wave ${n2(game.wave)}</span><h1>${title}</h1>
  <div class="resultStars">${stars(earned)}<b>${prompt}</b></div>
  <p>${won?sector().ending:'The Overlords have locked the Underground out of the grid. Regroup in the catacombs and change your line of defense.'}</p>
  ${readouts({Core:game.lives+'/20',Kills:game.kills,'Best kills':best,Intel:lore+'/4'})}
  ${game.deflected+game.lost?'<p class="defenseScore">Charges blocked · '+game.deflected+' / '+(game.lost+game.deflected)+'</p>':''}
  ${honors(id)}
  ${next?button('new.hard',parked(id)?'Resume Hard':'Play Hard','primary'):button('new.'+game.difficulty,won?'Play again':'Retry','primary')}
  <div class="row">${button('sectors','Switch sector')}${normal&&!next?hardButton(id):button('new.normal','Play Normal')}</div>`,false,true);
}

const stories={
  glitch:'Born off the ledger, Glitchborn have no neural implant. The Singularity cannot see them. Their scouts walk into the Overcity under their own faces.',
  node:'Nodewalkers rewired the first generation of implants. They can forge an identity or turn an Overcity mainframe against its owners.',
  coin:'Coinbrokers move forbidden tokens through the black market. They keep the armories open and the refugee routes paid for.',
  chain:'Genetic modifications let Chainbreakers survive the destruction of their implants. The Underground reforged the broken hardware into weapons.'
};
function showSectors(){
  save();
  const count=sectors.filter(s=>s.id!=='city'&&complete(s.id)).length;
  const items=groups.map(([group,keys])=>`<small>${group}</small>${keys.map(id=>{
    const i=findZone(id),s=sectors[i];
    const r=records[id];
    const medals=r.normal?`<span class="miniMedals">Normal ${stars(r.normal)}${unlocked(id)?' Hard '+stars(r.hard):''}</span>`:'';
    return `<button class="area${complete(id)?' mastered':''}${medals?' rated':''}" data-act="look.${i}" aria-pressed="${i===zone}"><span>${complete(id)?'✓':id==='city'?'–':s.number}</span>
    <b>${s.name}${medals}</b>${rank(s.difficulty)}</button>`;
  }).join('')}`).join('');
  show('sectors',`<span class="label">Alpha City // ${count} of 9 sectors complete</span><h1>Sector select</h1>
    <div class="atlas"><div class="directory">${items}</div><div class="brief"></div></div>`,true);
  dialog.classList.add('sectors');
  look(zone);
}
function look(i){

  const {id,owner,group,number,face,name,desc,intro,difficulty:base}=sectors[i];
  let state=i===zone?game:readSave(i)?.state;
  if(state?.difficulty==='hard'&&!unlocked(id))state=null;
  const inProgress=state&&!['victory','defeat'].includes(state.phase)&&(state.towers.length||state.wave>1||state.phase==='combat');
  all('.area').forEach((el,index)=>el.setAttribute('aria-pressed',index===i));
  const progress=inProgress?'Wave '+n2(state.wave)+' / 12 · '+state.difficulty:'12 waves';
  const action=i===zone&&game.active?'Back to sector':inProgress?'Resume defense':state?.phase==='defeat'?'Retry sector':state?.phase==='victory'?'Play again':'Enter sector';
  $('.brief').innerHTML=`<div class="preview" data-map="${id}"><small>${group} ${id==='city'?'': ' // '+number}</small></div>
    <div class="mission">
      <div class="commander" style="${paint(face)}">${portrait(face)}<div><small>${owner}</small><h2>${name}</h2></div></div>
      <div class="base">Base difficulty ${rank(base)} <span>${base}/5</span></div>
      <p>${intro}</p><p class="mechanism">${desc}</p>
      ${honors(id)}<p class="goal">${goal(id)}</p>
      ${unlocked(id)&&!inProgress?`<div class="row modes">${button('normal.'+i,'Play Normal')}${button('hard.'+i,parked(id)?'Resume Hard':'Play Hard →','primary')}</div>`:
        `<div class="depart"><small>${progress}</small>${button('visit.'+i,action+' →','primary')}</div>`}
    </div>`;
  centerChoice();
}
function centerChoice(){
  const list=$('.directory'),el=list?.querySelector('[aria-pressed=true]');
  if(el&&list.scrollHeight>list.clientHeight)list.scrollTop=el.offsetTop-(list.clientHeight-el.clientHeight)/2;
}
function travel(idx,mode){
  if(mode==='hard'&&!unlocked(sectors[idx].id))return;
  if(!mode&&idx===zone&&game.active){hide();return}
  save();zone=idx;
  if(mode){startMode(mode);return}
  const loaded=readSave(idx),finished=['defeat','victory'].includes(loaded?.state?.phase);
  init(loaded?.state.difficulty||'normal',finished?null:loaded);save();
}
function startMode(mode){
  const id=sector().id;
  if(mode==='hard'&&!unlocked(id))return;
  const deferred=mode==='hard'?parked(id):null;
  init(mode,deferred);
  save();
  if(deferred)set('parked-'+id,null);
}
let messages;
const foundryIntel={
  2:['A furnace relay is broadcasting propaganda into every headset. Who can turn its mainframe against the Overlords?','node'],
  5:['A steel gate has trapped our smiths behind a collapsed gantry. Send the fighters with weaponized augments.','chain'],
  8:['The Singularity knows the name of every registered saboteur. Find a team that has never appeared in its records.','glitch'],
  11:['The foreman will open the slag chute for a bribe, but he fears the public ledger. Who can pay in forbidden tokens?','coin']
};
const cityIntel={
  2:['The checkpoint scans every implant. We need a courier born without one. Who can carry the map through unseen?','glitch'],
  5:['The armory is empty. Our buyer needs an off-chain payment before the Overlords freeze the market. Who holds the reserves?','coin'],
  8:['The registry lists every child in the shelter. Who can use a modified first-generation implant to forge new identities?','node'],
  11:['The last gate must be held inside the jammer field. Who survived the destruction of their implants and turned the wreckage into weapons?','chain']
};
function canIntercept(){
  return game.phase==='build'&&!!messages[game.wave]&&!Object.hasOwn(answers,game.wave);
}
function radio(){
  if(!canIntercept())return;
  audio.play('radio');
  show('radio',`<span class="label">Intercept // Channel ${n2(game.wave)}</span><h1>Route the message</h1><p>“${messages[game.wave][0]}”</p>
    <div class="field"><small>Correct channel earns 50 credits · One attempt</small></div>
    ${ids.map(id=>button('reply.'+id,`<div>${towers[id].name}</div>`,'option').replace('class="option"',`class="option" style="${paint(id)}"`)).join('')}
    <div class="row">${button('book.world','Read faction files')}</div>`);
}
function answer(id){
  if(!canIntercept())return;
  const faction=messages[game.wave][1],won=id===faction;
  answers[game.wave]=won;
  if(won)game.credits+=50;
  save();audio.play(won?'choose':'error');
  show('reply',`<span class="label">${towers[faction].name} // ${won?'+50 credits':'No payout'}</span><h1>${won?'Message delivered':'Wrong channel'}</h1>
  <p>${stories[faction]}</p>${button('close','Return to sector','primary')}`);
}
const field=(label,body)=>`<div class="field"><h3>${label}</h3><p>${body}</p></div>`;
const roster=lore=>ids.map(id=>`<div class="entry" style="${paint(id)}">${portrait(id)}<div><h3>${towers[id].name}${lore?'':' / '+towers[id].role}</h3><p>${lore?stories[id]:game.stats({type:id,level:1}).desc}</p></div></div>`).join('');
function units(counts,num){
  return Object.entries(counts).map(([id,n])=>{
    const e=game.enemyStats(id,num);
    const faction=id==='runner'?'neural':id==='tank'?'lord':'ai';
    return `<div class="entry" style="${paint(faction)}"><canvas data-unit="${id}" width="180" height="180"></canvas><div><h3>${n?n+' × ':''}${e.name}</h3><small>${e.faction} · ${e.hp} HP ${e.shield?'· '+e.shield+' SHIELD ':''}· ${e.armor}% ARMOR · −${e.leak} CORE</small><p>${e.desc}</p></div></div>`;
  }).join('');
}
function portraits(){
  all('[data-unit]').forEach(el=>{
    const type=el.dataset.unit,c=el.getContext('2d'),z=({boss:.84,tank:1.34,warden:1.56,runner:2.5,drone:1.9,swarm:2.3})[type];
    c.resetTransform();c.clearRect(0,0,180,180);
    c.translate(90,90+z*({boss:62,tank:20,runner:23,swarm:21,warden:35,drone:28})[type]);c.scale(z,z);
    render.enemy(c,{type,sector:sector().id},.85,0,false);
  });
}
function intel(num=game.wave){
  const w=game.waves[num-1];
  show('intel',`<span class="label">Wave ${n2(num)} / 12 · ${w.total} hostiles</span><h1>${w.name}</h1>
  <p class="mechanism">${sector().desc}</p><p>${w.hint}</p>${game.raidWave(num)?field('Tower attack · '+game.shieldSeconds+'s',raidHelp()):''}${units(w.counts,num)}
  <div class="row">${num>1?button('intel.'+(num-1),'← Previous'):''}${button('close','Back to map','primary')}${num<12?button('intel.'+(num+1),'Next →'):''}</div>`);
  portraits();
}
function book(tab='guide'){
  const tabs={guide:'How to play',world:'Lore',foes:'Enemies',tech:'Doctrines'};
  let body='';
  if(tab==='guide'){
    body=`<p>Keep the crystal core alive through 12 waves. Enemies emerge from the red gate and follow the arrows. Each breach costs core integrity.</p>`+
      field(sector().name+' / '+labels[sector().difficulty],sector().desc)+
      field('Sector stars',medalRule+' Three Normal stars unlock Hard in this sector. Three Hard stars complete it. Each mode keeps your best result.')+
      field('Shield a tower',raidHelp()+' The first attack comes on wave 3. EMP cannot disarm a planted charge.')+
      field('Wave 12 / '+game.bossSkill.name,'At 70% and 35% boss health, the following ability activates. '+game.bossSkill.detail)+
      field('Deploy','Choose a faction card, then a + site. You can also choose a site first. Build around bends to keep enemies in range longer. Select the hostile count to study a wave.')+roster(false)+
      field('Upgrade and retarget','Select a tower to choose its specialization and a final upgrade. First targets the front of the column, Last the rear, Strong the most remaining health and shields, Fast the highest base speed. Sell for a full refund before firing or 75% of committed credits after.')+
      field('Glitchborn execute','Ghost round finishes non-boss enemies left below 10% health after the shot. Last word raises the threshold to 18%. The red Execute flash and the tower’s kill counter show when it triggers.')+
      field('EMP Pulse',empText())+
      field('Underground network','Answer optional intercepts before launching waves 2, 5, 8 and 11. Read the Lore files for clues. After waves 3, 6 and 9, choose a permanent doctrine for this run.')+
      field('Controls','1–4 select factions · Space starts or pauses a wave · E fires EMP · X changes speed · M toggles audio · F opens this manual · S opens sector select · Esc cancels or pauses. Progress saves automatically in this browser when storage is available.');
  }else if(tab==='world'){
    body=field('A world asunder','The open ledger promised freedom. The Overlords promised stability. Once the trillionaire dynasties controlled the coins, every transaction became a way to track a life.')+
    field('Overcity','The Singularity, a council of artificial minds, decides whose identities survive. Mandatory implants carry its verdicts into the thoughts of the Neuralifes. They hunt the rebels who are trying to free them.')+
    field(sector().name,sector().intro)+roster(true)+Object.entries(adversaries).map(([id,a])=>`<div class="entry" style="${paint(id)}">${portrait(id)}<div><h3>${a.name}</h3><p>${a.desc}</p></div></div>`).join('');
  }else if(tab==='foes'){
    body=`<p>Health and shields shown at wave ${n2(game.wave)} strength. ${game.enemyStats('boss',12).name} arrives in wave 12.</p>`+units(Object.fromEntries(Object.keys(enemies).map(k=>[k,0])),game.wave);
  }else{
    body=`<p>Choose one doctrine at each council. Active doctrines are marked below.</p>`+
    Object.keys(doctrines).map((id,i)=>`<div class="field" style="${paint(doctrines[id].type)}"><h3>${game.has(id)?'✓ Active':('Wave '+(3+Math.floor(i/3)*3))} / ${doctrines[id].name}</h3><p>${game.doctrineInfo(id).desc}</p></div>`).join('');
  }
  show('book',`<span class="label">Underground // Archive</span><h1>Field Manual</h1>
    <div class="tabbar">${Object.entries(tabs).map(([k,v])=>button('book.'+k,v,tab===k?'on':'')).join('')}</div>${body}
    ${canIntercept()?button('radio','Open intercept','primary'):button('close','Back to sector','primary')}`,true);
  portraits();
}
function act(action){
  const [a,v]=action.split('.');
  tip.hidden=true;
  if(!['slot','pick','emp','start','upgrade','sell','choose','radio','reply','protect'].includes(a))audio.play('click');
  switch(a){
    case 'sectors':showSectors();break;
    case 'look':look(+v);break;
    case 'visit':travel(+v);break;
    case 'normal':case 'hard':travel(+v,a);break;
    case 'slot':site(+v);break;
    case 'protect':if(!modal&&marked&&marked===game.charge)game.protect(marked.slot);break;
    case 'pick':pick(v);break;
    case 'start':start();break;
    case 'emp':
      if(!game.pulse())error(game.pulseCD>0?'EMP recharging':'EMP needs active enemies');
      else save();
      break;
    case 'intel':intel(+v||game.wave);break;
    case 'target':game.target(slot,v);save();break;
    case 'upgrade':
      if(!game.upgrade(slot,+v))error('Insufficient credits');
      else save();
      break;
    case 'sell':game.sell(slot);deselect();save();break;
    case 'choose':if(game.choose(v)){hide();save();toast(doctrines[v].name+' activated')}break;
    case 'close':if(modal)hide();else deselect();break;
    case 'sound':prefs.mute=!prefs.mute;volume();if(modal==='pause')pause();break;
    case 'speed':speed=speed%3+1;save();break;
    case 'pause':pause();break;
    case 'motion':prefs.reduced=!prefs.reduced;volume();pause();break;
    case 'restart':restart();break;
    case 'new':startMode(v);break;
    case 'book':book(v);break;
    case 'radio':radio();break;
    case 'reply':answer(v);break;
  }
  sync();
}
function escape(){
  if(['draft','end'].includes(modal))return;
  if(modal||selected||slot>=0)act('close');else act('pause');
}
document.addEventListener('pointerdown',()=>audio.unlock(),true);
document.addEventListener('change',e=>{
  if(e.target.id!=='soundtrack')return;
  prefs.track=e.target.value;
  set('prefs',prefs);
  music();
});
document.addEventListener('input',e=>{
  const id=e.target.dataset.volume;
  if(!id)return;
  prefs[id]=+e.target.value;prefs.mute=false;e.target.nextElementSibling.textContent=prefs[id]+'%';volume();
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-act]');
  if(btn){act(btn.dataset.act);return}
  if(e.target.id==='scrim')escape();
  else if(!e.target.closest('.panel'))deselect();
});
document.addEventListener('pointerover',e=>{
  const el=e.target.closest('button');
  if(!el||el.contains(e.relatedTarget)||e.pointerType==='touch')return;
  if(el.classList.contains('pad')){over=+el.dataset.act.split('.')[1];return}
  if(el.dataset.act)showTip(el);
});
document.addEventListener('pointerout',e=>{
  const el=e.target.closest('button');
  if(!el||el.contains(e.relatedTarget))return;
  tip.hidden=true;
  if(el.classList.contains('pad'))over=-1;
});
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  audio.unlock();
  if(e.key==='Escape'){escape();return}
  if(e.key==='Tab'&&modal){
    const items=[...dialog.querySelectorAll('button:not(:disabled),input,select')];
    if(!e.shiftKey&&document.activeElement===items.at(-1)){items[0].focus();e.preventDefault()}
    else if(e.shiftKey&&(document.activeElement===items[0]||document.activeElement===dialog)){items.at(-1).focus();e.preventDefault()}
    return;
  }
  if(modal){
    if(e.code==='Space'&&modal==='pause'&&document.activeElement===dialog){e.preventDefault();act('close')}
    return;
  }
  let cmd=({' ':'start',x:'speed',e:'emp',m:'sound',f:'book',p:'pause',s:'sectors'})[e.key.toLowerCase()];
  if(/^[1-4]$/.test(e.key))cmd='pick.'+ids[+e.key-1];
  if(cmd){e.preventDefault();act(cmd)}
});
document.addEventListener('contextmenu',e=>{e.preventDefault();if(!modal)deselect()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(!modal&&game.phase==='combat')pause();save()}
  else requestFrame();
  audio.setMusic(prefs.mute||document.hidden?0:prefs.music/100);
  prev=0;
});
window.addEventListener('pagehide',save);
function resize(){
  marked=null;
  if(modal==='sectors')centerChoice();
  vertical=matchMedia('(max-aspect-ratio:7/10)').matches;
  const stretch=canvas.offsetHeight/746/(canvas.offsetWidth/1600);
  aspect=vertical?1/stretch:stretch;
  if(render)render=new CombatRenderer();
  const s=Math.min(2,Math.max(1,canvas.offsetWidth*devicePixelRatio/1600));
  canvas.width=Math.round(1600*s);canvas.height=Math.round(746*s);
  ctx.setTransform(s,0,0,s,0,0);
  tip.hidden=true;
  requestFrame();
}
// The canvas is static beneath a modal. Redraw it once on resize or resume.
let framePending=false;
function requestFrame(){
  if(framePending||document.hidden)return;
  framePending=true;
  requestAnimationFrame(frame);
}
function frame(now){
  framePending=false;
  if(document.hidden)return;
  const dt=prev?Math.min(.12,(now-prev)*.001):0;prev=now;
  render.reduced=prefs.reduced;
  if(!modal){
    t+=dt;game.update(dt,speed);
    if(game.phase==='combat'&&(saveTimer+=dt)>2){saveTimer=0;save()}
    sync();
  }
  ctx.clearRect(0,0,1600,746);
  const lightTime=prefs.reduced?0:t;
  Stage.floor(ctx,lightTime,game.sector,prefs.reduced);
  atmosphere(ctx,lightTime,game.phase==='build',prefs.reduced,game);
  let focus=slot>=0?slot:over;
  if(focus>=0){
    const tower=game.at(focus),p=game.slots[focus];
    if(!tower?.disabled&&(tower||selected)){
      const stats=game.stats(tower||{type:selected,level:1,slot:focus});
      radius(ctx,p.x,p.y,stats.range,stats.color,t);
    }
  }
  ctx.save();
  if(vertical){ctx.translate(0,746);ctx.rotate(-Math.PI/2)}
  ctx.scale(1,1/aspect);
  game.slots.forEach((p,i)=>{
    const {x,y}=project(p);
    if(game.powered?.includes(i)){
      glow(ctx,x,y,78,'255,161,12',.53);
      ctx.strokeStyle='#ffc937';ctx.lineWidth=3;
      ctx.beginPath();ctx.ellipse(x,y,56,46,0,0,Math.PI*2);ctx.stroke();
    }
    if(game.at(i))return;
    const hot=focus===i;
    if(selected||hot)glow(ctx,x,y,72,'73,234,255',.52+.21*Math.sin(t*4));
    Stage.pad(ctx,x,y,hot,lightTime,!!selected);
  });
  render.draw(ctx,{sector:game.sector,vertical,towers:game.towers.map(project),enemies:game.enemies.map(project)},t,modal?0:dt);
  ctx.restore();
  Stage.air(ctx,lightTime,game.sector,prefs.reduced);
  if(!modal)requestFrame();
}
$('#hostiles').addEventListener('load',()=>{portraits();requestFrame()});
$('#machinery').addEventListener('load',requestFrame);
window.addEventListener('resize',resize);
resize();volume();init('normal',readSave(zone));
})();
