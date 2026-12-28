// Underground defense simulation. One fixed game clock drives every weapon,
// status and wave. The renderer may run faster, slower, or pause completely.
(function (root) {
  'use strict';

  const towers = {
    glitch: {
      name:'Glitchborn', role:'Sniper', color:'#ff3943', cost:115,
      desc:'Long-range rifle. Ignores armor. Targets the strongest foe first.',
      damage:72, range:315, interval:1.15, pierce:true
    },
    node: {
      name:'Nodewalker', role:'Control', color:'#eeff32', cost:90,
      desc:'Arcs to 3 foes. Slows by 30% and deals triple damage to shields.',
      damage:14, range:225, interval:0.82, jumps:3, slow:0.3, arcRange:130
    },
    coin: {
      name:'Coinbroker', role:'Economy', color:'#c178ff', cost:80,
      desc:'Marks for 3s. Marked foes take 15% more damage and pay 1 extra credit on death.',
      damage:12, range:210, interval:0.46, bounty:1, exposure:0.15, duration:3
    },
    chain: {
      name:'Chainbreaker', role:'Artillery', color:'#df9661', cost:150,
      desc:'Explosive shells hit every foe within 85 units of impact.',
      damage:76, range:255, interval:1.45, splash:85
    }
  };

  // Both paths are permanent. Level III carries forward the selected II stats.
  const tier = (name, cost, desc, stats) => ({name,cost,desc,stats});
  const branches = {
    glitch: [
      [
        tier('Ghost round',145,'160 damage, +40 range. Executes non-boss targets left below 10% HP.',{damage:160,range:355,interval:1.08,execute:0.1}),
        tier('Last word',235,'310 damage. Executes non-boss targets left below 18% HP.',{damage:310,execute:0.18})
      ],[
        tier('Crossfire',125,'60 damage every 0.5s. +35% against slowed or marked foes.',{damage:60,interval:0.5,ambush:0.35}),
        tier('Doppelgänger',210,'72 damage. Fires at two targets at once.',{damage:72,dual:true})
      ]
    ],
    node: [
      [
        tier('Deep freeze',115,'25 damage. Slows 3 targets by 50%.',{damage:25,slow:0.5}),
        tier('Zero clock',190,'52 damage. Slows by 60% and gains 35 range.',{damage:52,range:260,slow:0.6})
      ],[
        tier('Jump relay',125,'26 damage. Arcs to 5 foes up to 175 units apart.',{damage:26,jumps:5,arcRange:175}),
        tier('Citywide',215,'46 damage. Arcs to 7 foes every 0.65s.',{damage:46,jumps:7,interval:0.65})
      ]
    ],
    coin: [
      [
        tier('Offshore',105,'25 damage. Marks last 6s and pay 3 extra credits.',{damage:25,bounty:3,duration:6}),
        tier('Black market',175,'53 damage. Marks last 10s and pay 5 extra credits.',{damage:53,bounty:5,duration:10})
      ],[
        tier('Insider',120,'36 damage. Marks amplify damage by 35%.',{damage:36,exposure:0.35}),
        tier('Hostile bid',190,'65 damage, +50 range. Marks amplify damage by 55%.',{damage:65,range:260,exposure:0.55})
      ]
    ],
    chain: [
      [
        tier('Shrapnel',150,'122 damage every 1.15s. Blast radius grows to 125.',{damage:122,interval:1.15,splash:125}),
        tier('Aftershock',245,'202 damage every 0.95s in a 150-unit radius.',{damage:202,interval:0.95,splash:150})
      ],[
        tier('Bunker buster',165,'172 damage. Pierces armor and stuns for 0.35s. Afterward, the target resists all artillery stuns for 0.9s.',{damage:172,stagger:0.35,pierce:true}),
        tier('Siege engine',255,'330 damage, +40 range. Stuns for 0.55s. Afterward, the target resists all artillery stuns for 0.9s.',{damage:330,range:295,stagger:0.55})
      ]
    ]
  };

  const unit = (name,desc,hp,speed,armor,shield,leak,reward) =>
    ({name,desc,hp,speed,armor,shield,leak,reward});
  const enemies = {
    drone:unit('Audit drone','Overlord surveillance. Light plating makes these easy targets.',72,100,0,0,1,6),
    runner:unit('Neuralife','Implant-driven pursuit unit. Slow it with a Nodewalker.',60,173,0,0,1,5),
    tank:unit('Enforcer','Heavy armor absorbs 50% of damage. Glitchborn rifles bypass it.',260,66,50,0,3,12),
    warden:unit('Warden','A mobile firewall. Nodewalker arcs burn through its shield.',114,90,0,145,2,9),
    swarm:unit('Shard','Singularity microdrones. Aim splash damage into the pack.',41,122,0,0,1,3),
    boss:unit('The Singularity','One breach ends the run. Armored, shielded and resistant to control and execution.',940,55,25,180,20,120)
  };

  const doctrines = {
    ghost:{name:'Ghost network',type:'glitch',desc:'All weapons gain 15% range through Glitchborn spotters.'},
    mint:{name:'Hidden reserve',type:'coin',desc:'Unseal an off-chain vault for 230 credits now.'},
    ice:{name:'Cold storage',type:'node',desc:'Slowed or stunned foes take 30% more damage from all sources.'},
    emp:{name:'Grid collapse',type:'pulse',desc:'EMP strips all shields, deals 20% max HP and recharges in 18s.'},
    surge:{name:'Overdrive',type:'chain',desc:'All weapons fire 22% faster using salvaged augments.'},
    fund:{name:'Free exchange',type:'coin',desc:'All future tower upgrades cost 25% less.'},
    sever:{name:'Chain of command',type:'glitch',desc:'All attacks deal 55% more damage to armored Overlord vehicles and the final boss.'},
    revolt:{name:'Open rebellion',type:'chain',desc:'Max-level towers fire 45% faster.'},
    revoltAI:{name:'Rogue AI',type:'node',desc:'All weapons deal 25% more damage. Restore 5 core integrity.'}
  };
  const drafts = [
    ['ghost','mint','ice'], ['emp','surge','fund'], ['sever','revolt','revoltAI']
  ];

  // Packet format: type, count, spawn interval, additional silence before packet.
  const D='drone', R='runner', T='tank', W='warden', S='swarm', B='boss';
  function wave(name, hint, scale, packets) {
    let time=0;
    const roster=[], counts={};
    for(const [type,num,interval,gap=0] of packets) {
      counts[type]=(counts[type]||0)+num;
      time+=gap;
      for(let i=0;i<num;i++) {
        roster.push({type,time});
        time+=interval;
      }
    }
    return {name,hint,counts,scale,roster,total:roster.length,boss:!!counts.boss};
  }
  const waves=[
    wave('First contact','Cover two bends with one tower. A sniper and a Nodewalker make a strong opening.',1,
      [[D,5,1.4],[D,4,1,1]]),
    wave('Hot pursuit','Neuralifes move fast. Place a slowing arc where several weapons overlap.',1.48,
      [[D,4,1],[R,5,0.7,1],[D,3,1],[R,3,0.6]]),
    wave('Shattered trust','Shards travel in tight packs. Chainbreaker shells hit the whole group.',2.16,
      [[S,9,0.32],[D,6,0.9,1.5],[S,10,0.35,1]]),
    wave('Iron levy','Enforcers halve incoming damage. Glitchborn ignore their armor.',2.9,
      [[T,2,2.4],[D,5,0.85],[R,5,0.62,1],[T,2,1.8],[R,3,0.7]]),
    wave('Firewall','Wardens carry shields. Nodewalkers deal triple shield damage.',3.7,
      [[W,3,1.6],[S,9,0.3],[D,5,1,1],[W,3,1.3],[R,4,0.55]]),
    wave('Margin call','Wait for the Wardens to group up, then use EMP to strip their shields.',4.72,
      [[T,2,1.8],[W,3,1.1],[R,6,0.6],[T,2,1.7,1],[W,3,1],[S,10,0.3]]),
    wave('Flash crash','Set a rapid-fire tower to Fast to intercept Neuralifes in the crowd.',7.38,
      [[R,8,0.55],[S,12,0.29,1],[R,8,0.57,1.2],[W,3,1.05],[R,6,0.52]]),
    wave('Asset seizure','Set a sniper to Strong to target the armored column.',8.84,
      [[T,4,1.7],[W,3,1.25],[R,5,0.65],[T,4,1.8],[D,6,0.75]]),
    wave('Mass surveillance','Arc relays jump between Wardens. Time EMP for the second column.',10.15,
      [[W,5,1.25],[S,11,0.3],[W,6,1.2,0.5],[T,3,1.3],[R,5,0.5]]),
    wave('The purge','Staggered packs reward wide blasts. Watch for Enforcers in the rear.',14.56,
      [[S,14,0.27],[D,7,0.75],[R,9,0.55],[S,14,0.3],[W,4,1],[T,3,1.5]]),
    wave('Red ledger','Marks amplify allied damage. Cover a crowded bend with a Coinbroker.',17.5,
      [[T,4,1.45],[R,8,0.56],[W,6,1.1],[T,4,1.5],[W,3,1.1],[R,4,0.55]]),
    wave('The Singularity','One boss breach ends the run. Combine marks, armor piercing and sustained fire.',21.24,
      [[T,3,1.5],[W,4,1.1],[S,10,0.3],[B,1,0.9,1],[R,8,0.58],[W,3,1.1],[T,2,1.8],[S,10,0.3]])
  ];

  // One operation per district. The three scale values tune the opening,
  // council fights, and endgame separately from the player's Hard setting.
  function region(name,difficulty,desc,curve,names,orders) {
    return {name,difficulty,desc,curve,names,orders};
  }
  const regions={
    city:region('Alpha City',3,
      'Hold the original route for 12 waves. The Singularity deals 20 core damage if it breaks through.'),
    tangle:region('The Tangle',1,
      'Glitchborn scouts guide your first defense. Start with 400 credits and gain 60 extra range on every Glitchborn rifle.',
      [0.8,0.73,0.67],
      ['Tunnel scout','Rail sprinter','Track plow','Signal guard','Sewer mite','The Switchmaster'],[
        ['A light in the tunnel','D8','Place a Glitchborn rifle at a bend. Its extra reach covers several stretches of track.'],
        ['False map','D4 R4 D4','A Nodewalker near the bend slows the sprinters for your rifle.'],
        ['Under the grates','S9 D5 S7','Aim Chainbreaker blasts into the two packs of mites.'],
        ['On the rails','D6 T2 D5 R4','Set a rifle to Strong. Its shots pierce the armored plows.'],
        ['Shelter sweep','R5 W3 R5 D6','Nodewalkers deal triple damage to the guards’ shields.'],
        ['Subway breach','S12 D6 T3 R5 S8','Pair a rapid rifle with a slowing arc to sweep the station.'],
        ['Flooded conduit','D6 S12 R8 W3 S9','Catch the guards in an EMP once they reach your heaviest guns.'],
        ['Crushed sleepers','T3 D7 W4 R7 T2','Let rifles crack the plows while an arc holds the guards.'],
        ['Stolen signals','W4 R8 S12 W4 D5','Space your defenses to catch the second patrol.'],
        ['Ghost platform','S15 R9 S15 T4 W4','Keep a wide blast near the tracks for the second surge of mites.'],
        ['Transit lockdown','T4 W5 D6 R9 T3 W3','Mark the lead armor with a Coinbroker to amplify every hit.'],
        ['Last train','S12 T4 W4 B1 D7 R9 S12','Keep a rifle on Strong for the Switchmaster and splash fire on First for its escort.']
      ]),
    bazaar:region('The Ticker’s Bazaar',2,
      'Coinbrokers pay double mark bounties. Each wave before the finale earns 10% interest on unspent credits, up to 30 credits.',
      [0.91,0.85,0.79],
      ['Price scanner','Bid chaser','Debt collector','Vault keeper','Counterfeit','The Liquidator'],[
        ['Opening bell','D5 R4','Protect a Coinbroker with a rifle to collect double mark bounties.'],
        ['Pump orders','R5 D6 R5','Place the broker beside a slowing arc so more marks convert into credits.'],
        ['False bottom','D6 S16 D3','Splash the counterfeits together. Bank up to 300 credits for interest if the lane is safe.'],
        ['Foreclosure','T3 R7 D6','Keep rifles on Strong to pierce the collectors’ armor.'],
        ['Locked vault','W4 D4 S12 W2','The vault keepers lose their shields quickly under Nodewalker arcs.'],
        ['Short squeeze','R8 T3 S10 W4 D4','Watch the sudden switch from fast chasers to armored debt collectors.'],
        ['Frenzy','S13 R12 D8 W3 R5','Set a rapid rifle to Fast. Keep splash fire on the counterfeit pack.'],
        ['Bad debt','T4 R7 T4 W3 D6','Tag collectors as they enter the kill zone. Insider marks boost every allied hit.'],
        ['Vault run','W6 S10 R8 T3 W4','Hold EMP for the shield wall if your arcs are weak.'],
        ['Market panic','R10 S10 R10 S10 T3 W5','Two stampedes reward slow effects and wide blasts.'],
        ['Hostile merger','D6 W6 T4 R8 T4 W3','Bank only what you can spare. A few upgrades now may save the core.'],
        ['Closing bell','T4 W4 B1 S16 R10 W5 D6','Spend the reserve. No interest is paid after the Liquidator falls.']
      ]),
    relay:region('The Oracle’s Relay',2,
      'Nodewalker arcs hit 1 extra target. The dish halves EMP cooldown to 16 seconds, or 9 with Grid collapse.',
      [0.96,1.05,1.08],
      ['Repeater','Signal runner','Jammer','Interdictor','Static mote','The Dissonance'],[
        ['Open channel','D6 S6','Open with a Nodewalker and a rifle to pick off repeaters.'],
        ['Test carrier','W1 D5 S10 R3','Fire EMP on contact with the interdictor. The dish can recharge before the wave ends.'],
        ['White noise','S12 D6 S13','Overlapping arcs jump to extra motes across these dense packs.'],
        ['Dead air','W3 R5 D6 W3','Pulse early to recharge before the second shield line reaches the core.'],
        ['Signal loss','T3 D6 W4 S10','Use a Glitchborn rifle to pierce the jammers.'],
        ['Feedback','W5 S9 R6 W4 S8','Set a Nodewalker to Strong to reach the interdictors first.'],
        ['Stray packets','S12 R8 W4 R8 S14','Fast targets slip through the motes. Put a rapid rifle on Fast.'],
        ['Narrow band','T3 W5 T3 D7 R7','Protect your arcs with armor piercing against the jammers.'],
        ['Encrypted order','W6 S14 W6 R7 T2','Pair Jump relay with Grid collapse to break both shield walls.'],
        ['Split signal','D8 W4 R10 S16 W4 T2','Leave splash fire in the middle for the mote swarm.'],
        ['Full blackout','T4 W6 S12 W7 T3','Aim rifles at Strong and pulse as many intact shields as possible.'],
        ['The last broadcast','W6 T3 B1 S14 W5 R9 T2','A second pulse during the boss fight can turn the transmission around.']
      ]),
    foundry:region('The Foundry of Defiance',3,
      'Geothermal sockets grant 30% faster fire. Reinforced enemies carry 15% more health and shields.',
      [1,1,1],
      ['Heat probe','Stoker','Ironclad','Furnace guard','Cinder','The Crucible'],[
        ['Ignition','D6 S6','Put your strongest gun on a gold socket for 30% faster fire.'],
        ['Stoke the fire','R5 D6 S8','Use a slowing arc to gather stokers for the powered artillery.'],
        ['Metal rain','S10 D7 S12','Blasts from a powered Chainbreaker punish both packs of cinders.'],
        ['Tempered steel','T2 D6 T2 R7','Armor piercing cuts through the ironclads. Keep the rifle on Strong.'],
        ['Burning glass','S12 W3 D6 W3 R4','Furnace guards bring shields. Aim Nodewalker arcs into their formation.'],
        ['Hot metal','T2 W3 S12 T2 W3 R5','Mix armor piercing and arcs. Pulse while the guards have full shields.'],
        ['Spark storm','S15 R10 S15 W3 D6','A wide blast near a slowdown catches the second storm of cinders.'],
        ['Steel march','T4 D6 T4 R6 W3','Bunker busters can punch through both columns of ironclads.'],
        ['Kiln doors','W5 T3 S13 R6 W5','Keep arcs near the exit for the last furnace guards.'],
        ['Slag river','S16 R9 S16 W4 T4 D5','Use a powered blast tower on First and a long rifle on Strong.'],
        ['Molten armor','T4 W4 R10 W5 T4 D3','Prepare for a final pair of heavy columns after the stokers.'],
        ['Core meltdown','T4 S12 W4 B1 R8 T3 S10 W3','Mark the Crucible before it passes the powered sockets.']
      ]),
    morgue:region('The Data Morgue',3,
      'Frost adds 20 armor points to enemies until slowed. Nodewalker slow lasts 3.2 seconds, twice as long here.',
      [1,0.97,1.02],
      ['Archive eye','Scrubber','Tomb crawler','Ice vault','Fragment','The Undertaker'],[
        ['Cold boot','D4 S10 D2','Nodewalker arcs remove frost armor while their slow lasts.'],
        ['Erasure','R6 D5 R4','A sniper ignores frost armor even outside arc range.'],
        ['Loose fragments','S10 D5 R4 S10','Jump relay spreads the thaw across a pack.'],
        ['Vault lock','W4 D8 R6','Ice vaults carry shields. Let an arc eat through them before your rifle fires.'],
        ['Tomb robbers','T4 S12 D6 W2','Armor piercing works even through the crawlers’ extra frost.'],
        ['Encrypted epitaph','W4 T3 D5 W2 R6','Target the largest group with arcs. The slow gives other weapons time to fire.'],
        ['Index storm','R7 D6 S16 W3 R8','Use the extended slow to hold the fastest scrubbers.'],
        ['Cold aisle','T4 W4 R7 D5 T3','Layer a slowing field over your main firing lane for both crawler columns.'],
        ['Memory leak','W5 R7 W6 T3 S12','Keep an arc in reserve for the fragments at the rear.'],
        ['Lost records','S14 D8 S15 R10 W3 T4','Wide Chainbreaker blasts clear fragments even as they refreeze.'],
        ['Frozen ledger','T4 W5 T4 W4 R10','Tomb crawlers shrug off ordinary shots. Pair armor piercing with marks.'],
        ['A quiet burial','D8 W5 T3 B1 R8 W4 S12 T2','Cold storage rewards every hit while the Undertaker is slowed.']
      ]),
    bliss:region('BlissHaven',3,
      'Neuralifes alert nearby patrols. Each audit drone within 160 units of a Neuralife gains a shield worth 50% of its max HP once.',
      [0.90,1,1.08],
      ['Audit drone','Neuralife','Peacekeeper','Garden guard','Pollen bot','The Caretaker'],[
        ['Welcome home','D6 R3','Target Fast to stop Neuralifes before they can shield the drones.'],
        ['Mood check','D5 R4 D4 R4','Wait until drones gain their shields before firing EMP.'],
        ['Garden patrol','S9 D7 R5 S7','Arcs strip drone shields while blasts clear pollen bots.'],
        ['Mandatory smiles','D7 R6 D7 R6','Keep a rapid rifle on Fast to interrupt the second group.'],
        ['Gated community','T3 D7 R6 W4','Peacekeepers wear heavy armor. Let a rifle work through them.'],
        ['Dose adjustment','D6 R6 W4 T3 D6 R4','A shielded escort can absorb an entire volley. Punch through with arcs.'],
        ['Pollen count','S13 D8 R8 S10 D6 R5','Target First with blasts to thin the crowd.'],
        ['Quiet hours','T3 D8 R7 T3 W5','Save EMP for the guards if your drones are already under control.'],
        ['Synthetic spring','W5 D9 R8 W5 T3','A relay arc can reach the sheltered drones behind the guards.'],
        ['Garden party','D10 R9 S16 D9 R9 T4','Wide blasts hit the Neuralifes as they catch their drone escorts.'],
        ['Panic protocol','T4 W5 D8 R9 T4 W4','Use a mark on the second armor column to make every shot count.'],
        ['Perfect happiness','D8 R7 W4 B1 D8 R8 T5 W4','Split targets. Keep a rifle on the Caretaker and let arcs catch the escorts.']
      ]),
    piers:region('The Rust-Grave Piers',4,
      'The tide carries every enemy 50% faster through the first half of the route. Slow the landing or fortify the back half.',
      [0.91,0.90,0.88],
      ['Skimmer','Boarder','Dredger','Hull guard','Rust flea','The Leviathan'],[
        ['First landing','R3 D7','Build beyond the midpoint where the tide stops helping the invaders.'],
        ['Toxic foam','S12 R6 D4','Cluster defenses around a slowing arc to catch boarders.'],
        ['Stowaways','D5 R7 S13','Save a blast for the rust fleas in the last container.'],
        ['Salvage crew','T3 R7 D6 T1','The current carries heavy dredgers too. Set piercing guns to Strong.'],
        ['Breakwater','W4 S10 R6 W2 D5','Chain arcs across the first hull guards before the fleas arrive.'],
        ['Undertow','R7 T3 W4 R7 S10','Fast boarders can overtake the entire column. Pulse before they slip past.'],
        ['Riptide','R10 S14 D6 R9 W3','Pair Fast on a rapid rifle with First on an area weapon.'],
        ['Heavy freight','T4 D7 W4 R8 T3','Mark dredgers near the end of the fast channel.'],
        ['Toxic spill','S14 W5 T3 W5 R9','Keep a slow field near the core for the last rush.'],
        ['King tide','R10 S14 R10 S14 W4 T3','A late EMP can freeze the second tide under your guns.'],
        ['Blockade','W5 T4 R9 T4 D5 W4','Strip the shield vanguard while piercing shells work on dredgers.'],
        ['From the deep','T3 R8 W5 B1 S14 T3 W4 R6','Mark the Leviathan as it leaves the current and keep firing to the final bend.']
      ]),
    corrective:region('The Corrective',4,
      'At halfway, every implant clears marks, slows and stuns. Each enemy also gains a barrier worth 20% of its max HP.',
      [0.93,0.97,0.94],
      ['Examiner','Orderly','Restrainer','Custodian','Suture bot','The Surgeon'],[
        ['Intake','D5 R4','Focus fire early to defeat examiners before the midpoint reset.'],
        ['Waiting room','R6 D6 R4','Keep a second slow behind the reset to catch orderlies.'],
        ['Suture line','S13 D6 S9','A wide blast aimed before the checkpoint can prevent multiple barriers.'],
        ['Screening','W4 R6 D8','Use arcs after recalibration to strip the new barriers.'],
        ['Restraints','T3 W3 R6 S12','Piercing rifles handle restrainers once the barrier drops.'],
        ['Second opinion','W4 T3 R6 W3 D5','Mark targets on the back half of the route for uninterrupted bonus damage.'],
        ['Compliance','R12 S14 R9 W3','Time EMP after the orderlies cross the checkpoint.'],
        ['Group therapy','T4 W4 R7 T4 D5','Use an arc on each side of the reset to keep armor under fire.'],
        ['Ward transfer','W5 T3 R8 W6 S10','Keep a blast on First for the last swarm of suture bots.'],
        ['Recalibration','S15 R10 W4 S14 R8 T3','Hold EMP until the front group receives its new barriers.'],
        ['Blank slate','T4 W5 T4 R9 W5','Double up on armor piercing and keep arcs ready for the final guards.'],
        ['Final procedure','R8 T3 W5 B1 S12 W5 R8 T3','The Surgeon also resets. Save EMP and a fresh mark for the second half.']
      ]),
    spire:region('The Overlord’s Spire',5,
      'Overlord tanks give nearby allies 25 extra armor within 170 units. These fields never stack.',
      [1.06,1.16,1.23],
      ['Ledger eye','Devotee','Overlord tank','Royal guard','Tracer','The Singularity'],[
        ['Access denied','D6 T1','A single Overlord tank escorts the patrol. A rifle ignores its armor aura.'],
        ['Identity check','R5 T1 D5 R4','Focus fire on the tank to remove protection from the rear guard.'],
        ['Transaction log','S11 T1 D6 S10','Blast tracers together. Put a rifle on Strong to isolate the tank.'],
        ['Royal escort','T2 W3 D5 R6 T1','Arcs strip the royal shields and rifles bypass armor.'],
        ['Private wealth','D6 T3 W4 S10 R5','Mark the Overlords where your guns overlap.'],
        ['Audit trail','T2 W4 D6 T3 R6 S8','Convert a cannon to Bunker buster to defeat clustered tanks.'],
        ['The faithful','R9 S14 T2 R9 W3','Keep rapid fire on Fast for devotees racing ahead of the armored rear.'],
        ['Dynasty','T4 W4 T4 R8 D5','Keep piercing guns on Strong. The tank columns protect each other.'],
        ['Total visibility','W6 T3 S12 T2 W5 R5','Use EMP on the shields and pierce the center of the formation.'],
        ['Asset freeze','S15 T3 R9 S15 T2 W5','Place a slowing arc over your densest concentration of armor piercing.'],
        ['Trillionaires','T5 W5 R9 T5 W4','Chain of command hits both Overlord columns harder.'],
        ['Master ledger','W5 T4 B1 T4 W5 R10 S12','Overlords can shield the Singularity with armor. Mark the boss and fire piercing volleys.']
      ])
  };

  // Translate compact formation orders into deterministic, previewable waves.
  // D = drone, R = runner, T = tank, W = warden, S = swarm, B = boss.
  const formation={D:[D,0.96],R:[R,0.59],T:[T,1.62],W:[W,1.13],S:[S,0.31],B:[B,1.1]};
  function operations(region) {
    if(!region.orders) return waves;
    return region.orders.map(([name,order,hint],i)=>{
      const packets=order.split(' ').map((token,j)=>{
        const [type,interval]=formation[token[0]];
        const gap=j===0?0:type===B?1.2:0.5;
        return [type,Number(token.slice(1)),interval*(i<2?1.28:1),gap];
      });
      return wave(name,hint,waves[i].scale*region.curve[i<3?0:i<9?1:2],packets);
    });
  }
  for(const r of Object.values(regions)) r.waves=operations(r);

  const toPoint = p => Array.isArray(p) ? {x:p[0],y:p[1]} : {x:p.x,y:p.y};
  const distSq = (a,b) => (a.x-b.x)**2+(a.y-b.y)**2;
  const clone = o => JSON.parse(JSON.stringify(o));
  const step=1/30;
  const staggerCooldown=27; // 0.9s at 30 Hz, shared by all artillery hitting a unit
  const raids={normal:[3,6,9,11],hard:[3,5,7,9,11]};
  // Ratings use the final core value, including any repairs earned in a draft.
  const starsFor = ({phase,lives}) => phase!=='victory'||lives<=0 ? 0 :
    lives===20 ? 3 : lives>15 ? 2 : 1;
  const bossSkills={
    tangle:['False signals','Two decoys draw fire. Splash damage clears them and Strong keeps rifles on the real boss.'],
    bazaar:['Margin call','Steals up to 40 unspent credits for a 2–5% shield. Invest before the fight or strip it with arcs.'],
    relay:['Signal jam','Silences the nearest tower for 3 seconds. EMP restores the signal immediately.'],
    foundry:['Heat sink','For 4 seconds, a quarter of incoming artillery damage becomes a shield. Mix in rifles and arcs.'],
    morgue:['Restore backup','Rebuilds the last fallen escort at half strength. Hold a second line near the core.'],
    piers:['Riptide','Surges 60% faster for 4 seconds. Time a stun or slow to blunt the rush.'],
    bliss:['Human shield','Calls two Neuralifes. The boss takes 35% less weapon damage while a Neuralife is within 160 units. Target Fast.'],
    corrective:['Recalibrate','Purges marks, slows and stuns, then rejects them for 3 seconds. Reapply marks when immunity ends.'],
    spire:['Hostile takeover','Seizes the two most expensive towers in reach for 3 seconds. EMP releases both.'],
    city:['Firewall','Restores a shield worth 5% of maximum health. Save an EMP or keep a Nodewalker in range.']
  };
  const triggers=[.7,.35];
  const score = {
    first:e=>e.distance, last:e=>-e.distance,
    strong:e=>e.hp+e.shield, fast:e=>e.speed
  };

  // Validate saved data before using it to index wave, unit or upgrade tables.
  // Older saves can omit sector, raid state and the legacy Foundry wave marker.
  function validSave(s,sector,slotCount) {
    if(!s||s.sector!=null&&s.sector!==sector||!['normal','hard'].includes(s.difficulty))return false;
    if(!['build','draft','combat','defeat','victory'].includes(s.phase))return false;
    if(!Number.isInteger(s.wave)||s.wave<1||s.wave>waves.length)return false;
    if(s.legacyWave&&(!Number.isInteger(s.legacyWave)||s.legacyWave<1||s.legacyWave>waves.length))return false;
    if(![s.credits,s.kills,s.lives,s.elapsed,s.time,s.spawned].every(Number.isFinite))return false;
    if(!Array.isArray(s.towers)||s.towers.length>slotCount||!s.towers.every(t=>
      t&&Object.hasOwn(towers,t.type)&&Number.isInteger(t.slot)&&t.slot>=0&&t.slot<slotCount&&
      Object.hasOwn(score,t.target)&&[1,2,3].includes(t.level)&&(t.level===1||[0,1].includes(t.branch))&&
      [t.kills,t.spent,t.x,t.y].every(Number.isFinite)&&(t.executes==null||Number.isSafeInteger(t.executes)&&t.executes>=0)))return false;
    if(s.charge&&(!s.towers.some(t=>t.slot===s.charge.slot)||!Number.isFinite(s.charge.ticks)))return false;
    if(!Array.isArray(s.enemies)||!s.enemies.every(e=>e&&Object.hasOwn(enemies,e.type)))return false;
    if(s.backup&&!Object.hasOwn(enemies,s.backup))return false;
    return [s.doctrines,s.choices].every(list=>Array.isArray(list)&&list.every(id=>Object.hasOwn(doctrines,id)))&&
      (s.phase!=='draft'||s.choices.length>0);
  }

  class Game {
    constructor(path,slots,emit,difficulty='normal',saved=null,sector='city') {
      this.emit=emit||(()=>{});
      this.weaponStats=new WeakMap();
      this.slots=slots.map(toPoint);
      this.segments=[];
      this.length=0;
      let p=toPoint(path[0]);
      for(const q of path.slice(1).map(toPoint)) {
        const dx=q.x-p.x, dy=q.y-p.y, length=Math.hypot(dx,dy);
        if(!length) continue;
        this.segments.push({...p,dx:dx/length,dy:dy/length,angle:Math.atan2(dy,dx),
          start:this.length,end:this.length+length});
        this.length+=length;
        p=q;
      }

      sector=saved?.sector??sector;
      if(!Object.hasOwn(regions,sector)) sector='city';
      // Existing Foundry saves can point partway through the original roster.
      // Keep that wave in the table, even across further saves.
      const legacyWave=sector==='foundry'&&saved?.phase==='combat'&&!saved.sector?saved.wave:0;
      const initial = {
        sector, legacyWave,
        phase:'build', difficulty, wave:1, credits:sector==='tangle'?400:300, lives:20, kills:0,
        time:0, elapsed:0, clock:0, serial:0, spawned:0, pulseCD:0,
        pulseMax:sector==='relay'?16:32, enemies:[], towers:[], choices:[], doctrines:[],backup:null,
        charge:null,raided:0,lastTarget:-1,deflected:0,lost:0
      };
      this.stateKeys=Object.keys(initial);
      for(const key of this.stateKeys) {
        this[key]=saved && Object.hasOwn(saved,key) ? clone(saved[key]) : initial[key];
      }
      for(const tower of this.towers){
        tower.executes??=0;
        // Earlier previews saved wave-long tower shutdowns as "wrecked".
        if(Object.hasOwn(tower,'wrecked')){
          tower.disabled=tower.wrecked;
          delete tower.wrecked;
        }
      }
      this.sector=sector;
      this.waves=regions[sector].waves.slice();
      if(this.legacyWave) this.waves[this.legacyWave-1]=waves[this.legacyWave-1];
      this.powered=root.MAPS?.[sector]?.powered??(sector==='foundry'?[1,5]:undefined);
      for(const e of this.enemies) e.sector=sector;
    }

    save() {
      return clone(Object.fromEntries(this.stateKeys.map(k=>[k,this[k]])));
    }
    get remaining() {return this.waves[this.wave-1].total-this.spawned+this.enemies.length;}
    get active() {return this.phase==='build'||this.phase==='combat';}
    get shieldSeconds() {return this.difficulty==='hard'?2:3;}
    raidWave(number=this.wave) {return raids[this.difficulty].includes(number);}
    get bossSkill() {
      const [name,detail]=bossSkills[this.sector];
      return {name,detail,triggers};
    }
    has(id) {return this.doctrines.includes(id);}
    doctrineInfo(id) {
      const d=doctrines[id];
      if(id==='emp'&&this.sector==='relay') return {...d,desc:'EMP strips all shields, deals 20% max HP and recharges in 9s.'};
      return d;
    }
    at(slot) {return this.towers.find(t=>t.slot===slot);}
    build(slot,type) {
      if(!this.active||!Number.isInteger(slot)||!this.slots[slot]||this.at(slot)||
         !Object.hasOwn(towers,type)||this.credits<towers[type].cost) return false;
      const tower={...this.slots[slot],slot,type,level:1,branch:null,
        target:type==='glitch'?'strong':'first',kills:0,executes:0,spent:towers[type].cost,
        committed:0,angle:-Math.PI/2,cd:0};
      this.towers.push(tower);
      this.credits-=tower.spent;
      this.emit({kind:'build',tower});
      return true;
    }
    refund(slot) {
      const t=this.at(slot);
      return t ? t.spent-Math.ceil(t.committed*0.25) : 0;
    }
    sell(slot) {
      const tower=this.at(slot);
      if(!this.active||!tower||tower.disabled||this.charge?.slot===slot) return false;
      const reward=this.refund(slot);
      this.credits+=reward;
      this.towers.splice(this.towers.indexOf(tower),1);
      this.emit({kind:'sell',tower,reward});
      return true;
    }
    target(slot,mode) {
      const t=this.at(slot);
      if(!this.active||!t||t.disabled||!Object.hasOwn(score,mode)) return false;
      t.target=mode;
      return true;
    }
    options(slot) {
      const t=this.at(slot);
      if(!t||t.disabled||t.level>=3) return [];
      const paths=t.level===1 ? [0,1] : [t.branch];
      return paths.map(branch=>{
        const {name,cost}=branches[t.type][branch][t.level-1];
        const {desc}=this.stats({...t,level:t.level+1,branch});
        return {branch,name,desc,cost:this.has('fund')?Math.ceil(cost*0.75):cost};
      });
    }
    upgrade(slot,branch) {
      const t=this.at(slot);
      if(!t||!this.active) return false;
      const option=this.options(slot).find(o=>o.branch===(branch??t.branch??0));
      if(!option||this.credits<option.cost) return false;
      this.credits-=option.cost;
      t.spent+=option.cost;
      t.level++;
      t.branch=option.branch;
      this.weaponStats.delete(t);
      this.emit({kind:'upgrade',tower:t});
      return true;
    }
    stats(t) {
      const s={...towers[t.type]};
      for(let i=0;i<t.level-1;i++) {
        const row=branches[t.type][t.branch][i];
        Object.assign(s,row.stats,{name:row.name,desc:row.desc});
      }
      if(this.sector==='relay'&&s.jumps) {
        s.jumps++;
        s.desc=`Arcs to ${s.jumps} targets. Slows by ${Math.round(s.slow*100)}% and deals triple shield damage.`;
        if(t.level>1) s.desc=`${s.damage} damage. Hits ${s.jumps} foes up to ${s.arcRange} units apart with ${Math.round(s.slow*100)}% slow.`;
      }
      if(this.sector==='tangle'&&t.type==='glitch') {
        s.range+=60;
        if(t.level===1) s.desc='Rifle with 60 extra range. Ignores armor and favors strong targets.';
      }
      if(this.sector==='bazaar'&&s.bounty) {
        s.bounty*=2;
        s.desc=`Marks last ${s.duration}s, amplify damage by ${Math.round(s.exposure*100)}% and pay ${s.bounty} extra credits.`;
        if(t.level>1) s.desc=s.damage+' damage. '+s.desc;
      }
      if(this.has('ghost')) s.range=Math.round(s.range*1.15);
      if(this.powered?.includes(t.slot)) s.interval/=1.3;
      if(this.has('surge')) s.interval/=1.22;
      if(this.has('revolt')&&t.level===3) s.interval/=1.45;
      if(this.has('revoltAI')) s.damage*=1.25;
      return s;
    }
    choose(id) {
      if(this.phase!=='draft'||!this.choices.includes(id)) return false;
      this.doctrines.push(id);
      this.weaponStats=new WeakMap();
      this.choices=[];
      if(id==='mint') this.credits+=230;
      if(id==='emp') this.pulseMax=this.sector==='relay'?9:18;
      if(id==='revoltAI') this.lives=Math.min(20,this.lives+5);
      this.phase='build';
      this.emit({kind:'choose',id});
      return true;
    }
    start() {
      if(this.phase!=='build') return false;
      this.phase='combat';
      this.elapsed=this.spawned=this.clock=this.pulseCD=0;
      for(const t of this.towers) t.cd=0;
      this.emit({kind:'start',wave:this.wave});
      return true;
    }
    pulse() {
      if(this.phase!=='combat'||this.pulseCD>0||!this.enemies.length) return false;
      this.pulseCD=this.pulseMax;
      this.emit({kind:'pulse'});
      for(const t of this.towers) if(t.locked)t.locked=0;
      const boosted=this.has('emp');
      for(const e of this.enemies) {
        e.shield=Math.max(0,e.shield-e.maxShield*(boosted?1:0.5));
        if(!e.immune)e.stun=Math.max(e.stun,e.type===B?0.7:2);
        e.hp-=e.maxHp*(boosted?0.20:0.12)*(e.type===B?0.5:1);
        if(e.hp<=0) this._kill(e,null);
      }
      this._bossAction();
      this._removeDead();
      return true;
    }

    // A launched charge stays attached even if the attacker is killed.
    // Choose from the closest emplacements and avoid targeting the same
    // site twice in a row. Identical replays select identical targets.
    _raid(wave) {
      if(this.charge){
        if(--this.charge.ticks<=0){
          const tower=this.at(this.charge.slot);
          this.charge=null;
          if(!tower)return;
          tower.disabled=true;
          this.lost++;
          this.emit({kind:'disable',tower});
        }
        return;
      }
      if(this.raided===this.wave||!this.raidWave()||this.spawned<Math.ceil(wave.total*.25))return;
      const enemy=this.enemies.find(e=>e.hp>0&&!e.stun&&e.type!==B);
      if(!enemy)return;
      const targets=this.towers.filter(t=>!t.disabled&&!t.locked)
        .sort((a,b)=>distSq(a,enemy)-distSq(b,enemy)).slice(0,3);
      if(!targets.length)return;
      const choices=targets.length>1?targets.filter(t=>t.slot!==this.lastTarget):targets;
      const tower=choices[(enemy.id+this.kills+this.wave)%choices.length];
      this.raided=this.wave;
      this.lastTarget=tower.slot;
      this.charge={slot:tower.slot,ticks:this.shieldSeconds*30};
      this.emit({kind:'charge',tower,enemy});
    }
    protect(slot) {
      if(this.phase!=='combat'||!this.charge||this.charge.slot!==slot)return false;
      const tower=this.at(slot);
      this.charge=null;
      this.deflected++;
      this.emit({kind:'protect',tower});
      return true;
    }
    update(dt,speed=1) {
      if(this.phase!=='combat'||!Number.isFinite(dt)||dt<=0) return;
      // Charge windows always run at 1x. Spend frame time at the speed
      // applicable to each individual tick, including the first and last.
      if(![1,2,3].includes(speed))speed=1;
      while(this.phase==='combat'&&dt>0) {
        const rate=this.charge?1:speed;
        const need=(step-this.clock)/rate;
        if(dt+1e-12<need){this.clock+=dt*rate;break;}
        dt-=need;
        this.clock=0;
        this._tick();
      }
    }
    _tick() {
      this.time+=step;
      this.elapsed+=step;
      this.pulseCD=Math.max(0,this.pulseCD-step);
      const wave=this.waves[this.wave-1];
      while(this.spawned<wave.total&&wave.roster[this.spawned].time<=this.elapsed) {
        this._spawn(wave.roster[this.spawned++].type);
      }
      for(const e of this.enemies) {
        if(e.staggerCD>0)e.staggerCD--;
        if(e.type===B&&e.skillTime>0){
          e.skillTime=Math.max(0,e.skillTime-step);
          if(!e.skillTime) e.immune=e.surge=e.heat=false;
        }
        if(!e.stun) e.distance+=step*e.speed*(e.slow>0?1-e.slowFactor:1)*(e.surge?1.6:1);
        e.slow=Math.max(0,e.slow-step);
        e.stun=Math.max(0,e.stun-step);
        e.mark=Math.max(0,e.mark-step);
        if((this.sector==='corrective'||this.sector==='piers')&&!e.halfway&&e.distance>=this.length/2) {
          e.halfway=true;
          if(this.sector==='piers') {
            e.speed/=1.5;
            e.haste=false;
          } else {
            e.slow=e.mark=e.stun=0;
            this._barrier(e,0.2);
          }
        }
        if(e.distance>=this.length) {
          this._position(e,this.length);
          this.lives=Math.max(0,this.lives-enemies[e.type].leak);
          e.hp=0;
          this.emit({kind:'leak',enemy:e});
          if(!this.lives) {
            this.charge=null;
            this.enemies=this.enemies.filter(unit=>unit.hp>0);
            this.phase='defeat';
            this.emit({kind:'defeat'});
            return;
          }
        } else this._position(e,e.distance);
      }
      if(this.sector==='spire'||this.sector==='bliss'||this.sector==='morgue') this._auras();
      this._raid(wave);
      for(const tower of this.towers) {
        if(tower.disabled)continue;
        if(tower.locked>0){
          tower.locked=Math.max(0,tower.locked-step);
          if(tower.locked)continue;
        }
        tower.cd-=step;
        if(tower.cd<=0) this._fire(tower);
      }
      this._bossAction();
      this._removeDead();
    }
    // Resolve after the current volley so reinforcements never join the
    // attack or EMP that called them in. All timers live in the save state.
    _bossAction() {
      if(!this.waves[this.wave-1].boss)return;
      const boss=this.enemies.find(e=>e.type===B&&e.hp>0);
      if(!boss)return;
      const phase=boss.phaseIndex||0;
      if(phase>=triggers.length||boss.hp>boss.maxHp*triggers[phase])return;
      boss.phaseIndex=phase+1;
      boss.skillTime=2;
      const add=(type,offset,factor)=>{
        const unit=this._spawn(type);
        unit.hp=unit.maxHp=Math.round(unit.hp*factor);
        unit.shield=unit.maxShield=Math.round(unit.shield*factor);
        unit.distance=Math.max(0,boss.distance-offset);
        unit.summoned=true;
        this._position(unit,unit.distance);
        return unit;
      };
      let detail='';
      switch(this.sector){
        case 'tangle':
          for(const gap of [0,50])add(D,gap,.26).decoy=true;
          detail='2 decoys';
          break;
        case 'bazaar': {
          const levy=Math.min(40,this.credits);
          this.credits-=levy;
          this._barrier(boss,.02+.03*levy/40);
          detail='−'+levy+' credits';
          break;
        }
        case 'relay':
        case 'spire': {
          const relay=this.sector==='relay';
          const targets=this.towers.filter(t=>!t.disabled&&distSq(t,boss)<=this.stats(t).range**2)
            .sort((a,b)=>relay?distSq(a,boss)-distSq(b,boss):b.spent-a.spent)
            .slice(0,relay?1:2);
          boss.skillTime=3;
          for(const t of targets)t.locked=boss.skillTime;
          detail=targets.length?'EMP to release':'Out of range';
          break;
        }
        case 'foundry': boss.heat=true;boss.skillTime=4;detail='Artillery absorbed';break;
        case 'morgue': {
          const type=this.backup||D;
          add(type,35,.5);
          detail=this.enemyStats(type).name;
          break;
        }
        case 'piers': boss.surge=true;boss.skillTime=4;detail='+60% speed';break;
        case 'bliss': add(R,25,.6);add(R,85,.6);detail='Target Fast';break;
        case 'corrective':
          boss.mark=boss.slow=boss.stun=0;
          boss.immune=true;boss.skillTime=3;detail='Immune';break;
        case 'city':this._barrier(boss,.05);detail='+5% shield';break;
      }
      boss.skillDetail=detail;
      this.emit({kind:'ability',enemy:boss});
    }
    _barrier(e,fraction) {
      const shield=Math.round(e.maxHp*fraction);
      e.maxShield+=shield;
      e.shield+=shield;
      this.emit({kind:'barrier',enemy:e});
    }
    _auras() {
      const allies=this.enemies;
      for(const e of allies) {
        if(!e.hp) continue;
        if(this.sector==='spire') {
          e.reinforced=allies.some(t=>t.type===T&&t!==e&&t.hp>0&&distSq(e,t)<=170**2);
        } else if(this.sector==='morgue') {
          e.reinforced=e.slow===0;
        } else if(e.type===B){
          e.protected=allies.some(t=>t.type===R&&t.hp>0&&distSq(e,t)<=160**2);
        } else if(e.type===D&&!e.maxShield&&allies.some(t=>t.type===R&&t.hp>0&&distSq(e,t)<=160**2)) {
          this._barrier(e,0.5);
        }
      }
    }
    _position(e,distance) {
      while(this.segments[e.seg].end<distance) e.seg++;
      const seg=this.segments[e.seg],delta=distance-seg.start;
      e.x=seg.x+seg.dx*delta;
      e.y=seg.y+seg.dy*delta;
      e.angle=seg.angle;
    }
    enemyStats(type,waveNumber=this.wave) {
      const scale=this.waves[waveNumber-1].scale*(this.sector==='foundry'||this.powered?.length?1.15:1);
      const meta=enemies[type], hard=this.difficulty==='hard';
      const hp=Math.round(meta.hp*scale*(hard?1.35:1));
      const shield=Math.round(meta.shield*scale*(hard?1.35:1));
      const speed=meta.speed*(hard?1.08:1)*(this.sector==='piers'?1.5:1);
      const name=regions[this.sector].names?.[[D,R,T,W,S,B].indexOf(type)]??meta.name;
      const faction=type===R?'Neuralifes':type===T?'Overlords':'The Singularity';
      let desc=meta.desc;
      if(type===D) desc=this.sector==='bliss'?'A nearby Neuralife grants a barrier once. Target Fast to cut the link.':'Light surveillance unit. Rapid fire clears patrols.';
      if(type===T&&this.sector==='spire') desc='Projects an armor field around nearby units. Glitchborn rounds ignore both layers.';
      if(type===R&&this.sector==='bliss') desc='Triggers a protective shield on every audit drone within 160 units.';
      if(type===W&&this.sector==='relay') desc='Carries a signal shield. Repeated EMP pulses strip it quickly.';
      if(type===B) desc='One breach ends the run. '+this.bossSkill.name+' at 70% and 35% HP. '+this.bossSkill.detail;
      if(type===T&&this.sector==='morgue') desc='Frost raises armor from 50% to 70% whenever the crawler is free of slows.';
      if(type===R&&this.sector==='piers') desc='The tide accelerates boarders by 50% until they reach the midpoint.';
      return {...meta,hp,shield,speed,name,desc,faction};
    }
    _spawn(type) {
      const {hp,shield,speed}=this.enemyStats(type);
      const e={
        id:++this.serial,sector:this.sector,haste:this.sector==='piers',type,hp,maxHp:hp,shield,maxShield:shield,speed,
        distance:0,seg:0,slow:0,stun:0,mark:0,slowFactor:0,bounty:0,exposure:0,owner:-1
      };
      this._position(e,0);
      this.enemies.push(e);
      return e;
    }
    _fire(t) {
      // Cache in combat only. Upgrades and new doctrines invalidate the entry.
      let s=this.weaponStats.get(t);
      if(!s) {
        s=this.stats(t);
        this.weaponStats.set(t,s);
      }
      const rank=score[t.target];
      let first=null,second=null;
      for(const e of this.enemies) {
        if(e.hp<=0||distSq(e,t)>s.range*s.range) continue;
        if(!first||rank(e)>rank(first)) {
          second=first;
          first=e;
        } else if(!second||rank(e)>rank(second)) second=e;
      }
      if(!first) {
        t.cd=0;
        return;
      }
      const hits=[first];
      if(s.dual&&second) hits.push(second);
      if(s.splash) {
        for(const e of this.enemies) {
          if(e.hp>0&&e!==first&&distSq(e,first)<=s.splash*s.splash) hits.push(e);
        }
      }
      if(s.jumps) {
        while(hits.length<s.jumps) {
          let near=null,best=s.arcRange*s.arcRange;
          for(const e of this.enemies) {
            if(e.hp<=0||hits.includes(e)) continue;
            const d=distSq(e,hits[hits.length-1]);
            if(d<=best) {near=e;best=d;}
          }
          if(!near) break;
          hits.push(near);
        }
      }
      t.angle=Math.atan2(first.y-t.y,first.x-t.x);
      t.cd+=s.interval;
      t.committed=t.spent;
      this.emit({kind:'shot',tower:t,enemy:first,hits});
      for(const e of hits) this._damage(t,s,e);
    }
    _damage(t,s,e) {
      const boss=e.type===B;
      if(!e.immune&&s.slow&&(!e.slow||s.slow*(boss?0.4:1)>=e.slowFactor)) {
        e.slow=this.sector==='morgue'?3.2:1.6;
        if(this.sector==='morgue') e.reinforced=false;
        e.slowFactor=s.slow*(boss?0.4:1);
      }
      if(!e.immune&&s.stagger&&!e.staggerCD){
        const duration=s.stagger*(boss ? .35 : 1);
        if(duration>e.stun){
          e.stun=duration;
          // Reserve the full stun, then 27 recovery ticks. EMP has its own
          // duration and cannot shorten or reset this artillery timer.
          e.staggerCD=Math.ceil(duration/step)+staggerCooldown;
        }
      }
      if(!e.immune&&s.bounty&&(!e.mark||s.exposure>e.exposure||(s.exposure===e.exposure&&s.bounty>=e.bounty))) {
        e.mark=s.duration;
        e.bounty=s.bounty;
        e.owner=t.slot;
        e.exposure=s.exposure;
      }
      let damage=s.damage;
      if(e.mark) damage*=1+e.exposure;
      if(s.ambush&&(e.slow||e.mark)) damage*=1+s.ambush;
      if(this.has('ice')&&(e.slow||e.stun)) damage*=1.3;
      if(this.has('sever')&&(boss||e.type===T)) damage*=1.55;
      if(e.protected)damage*=.65;
      const heat=e.heat&&t.type==='chain'?damage*.25:0;
      damage-=heat;
      if(e.shield>0) {
        const multiplier=t.type==='node'?3:1;
        const absorbed=Math.min(e.shield,damage*multiplier);
        e.shield-=absorbed;
        damage-=absorbed/multiplier;
      }
      const armor=enemies[e.type].armor+(e.reinforced?(this.sector==='morgue'?20:25):0);
      e.hp-=Math.max(0,damage)*(s.pierce?1:1-armor/100);
      if(heat&&e.hp>0){
        e.shield+=heat;
        e.maxShield=Math.max(e.maxShield,e.shield);
      }
      // Only a target that survived the shot can credit an execution.
      const executed=!!s.execute&&!boss&&e.hp>0&&e.hp<e.maxHp*s.execute;
      if(e.hp<=0||executed) this._kill(e,t,executed);
    }
    _kill(enemy,tower,executed=false) {
      if(this.wave===12&&this.sector==='morgue'&&!enemy.summoned&&enemy.type!==B)this.backup=enemy.type;
      const reward=enemies[enemy.type].reward;
      enemy.hp=0;
      this.kills++;
      if(tower) tower.kills++;
      if(executed) tower.executes++;
      this.credits+=reward;
      this.emit({kind:'kill',tower,enemy,reward,executed});
      if(enemy.mark) {
        const broker=this.at(enemy.owner);
        this.credits+=enemy.bounty;
        if(broker?.type==='coin') this.emit({kind:'income',tower:broker,reward:enemy.bounty});
      }
    }
    _removeDead() {
      this.enemies=this.enemies.filter(e=>e.hp>0);
      if(this.remaining>0) return;
      this.charge=null;
      for(const tower of this.towers)if(tower.disabled)tower.disabled=false;
      const wave=this.wave;
      if(wave===this.waves.length) {
        this.phase='victory';
        this.emit({kind:'victory'});
        return;
      }
      const interest=this.sector==='bazaar'?Math.min(30,Math.floor(this.credits/10)):0;
      const reward=55+5*wave+interest;
      this.credits+=reward;
      this.wave++;
      this.elapsed=this.spawned=this.pulseCD=this.clock=0;
      if(wave%3===0) {
        this.phase='draft';
        this.choices=drafts[wave/3-1].slice();
      } else this.phase='build';
      this.emit({kind:'waveclear',wave,reward,interest});
    }
  }
  root.Defense={Game,starsFor,towers,enemies,waves,doctrines,regions,validSave};
})(typeof window==='undefined'?globalThis:window);
