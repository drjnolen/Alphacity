// A World Asunder • sector soundtrack, alternate 96 BPM score and sound design
(() => {
  'use strict';
  const TAU = Math.PI * 2, tick = 60 / (96 * 4);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const rate = interval => 2 ** (interval / 12);
  const gainFor = value => clamp(value, 0, 1) ** 1.45;
  // Most tonal samples are based on F#. Use the strongest low and midrange
  // pitch classes in each excerpt as the anchor for the effects.
  const transpose = {D:-4,E:-2,F:-1};
  const track = (name,bpm,root,bars=24) =>
    ({name,duration:bars*240/bpm,step:15/bpm,tune:transpose[root]});
  const tracks = {
    tangle: track('Drone Snipe',100,'E'),
    bazaar: track('Trading High',104,'F'),
    relay: track('Node Pulse',100,'E'),
    foundry: track('Aug Crush',100,'D'),
    morgue: track('Backroom',90,'D'),
    piers: track('Burn Rate',110,'E'),
    bliss: track('Tether',100,'E'),
    corrective: track('Rendered',104,'E'),
    spire: track('Rogue Ledger',100,'D',16),
    city: track('$CITY',90,'F',16),
    boss: track('Static God',100,'D'),
    victory: track('Airdrop',120,'E',8)
  };
  async function readClip(id,signal) {
    const encoded = window.embeddedMusic?.[id];
    if (encoded) {
      const raw = atob(encoded), bytes = new Uint8Array(raw.length);
      for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
      return bytes.buffer;
    }
    const result = await fetch('assets/'+id+'.mp3',{signal});
    if (!result.ok) throw Error('Soundtrack HTTP '+result.status);
    return result.arrayBuffer();
  }

  // Bass note followed by the upper voices, in MIDI pitches.
  const changes = [
    [30,54,57,61,68], [26,50,57,61,66], [33,52,57,59,64], [28,52,56,61,66],
    [30,54,57,64,68], [26,50,57,61,64], [35,50,57,61,66], [37,53,56,61,68],
    [26,50,57,61,66], [30,49,57,61,68], [33,52,57,61,64], [35,50,54,59,64],
    [26,54,57,61,64], [28,52,56,59,66], [30,54,57,61,68], [37,52,56,59,64]
  ];
  // Signal from below. Each group is one bar of [onset, note, length].
  const signal = [
    [[0,61,5],[6,68,3],[9,69,5],[15,68,1]],
    [[0,66,7],[10,61,3],[13,64,2]],
    [[0,64,5],[7,61,2],[10,59,5]],
    [[2,56,2],[5,59,4],[10,61,4]],
    [[3,61,3],[6,68,3],[9,69,4],[13,73,3]],
    [[0,71,3],[3,69,6],[11,66,4]],
    [[2,61,3],[6,59,3],[9,62,5]],
    [[0,61,10],[14,56,2]],
    [[0,57,5],[6,61,3],[9,66,5]],
    [[0,68,4],[4,69,4],[10,73,4]],
    [[0,76,7],[8,73,3],[11,71,3]],
    [[0,69,4],[4,66,6]],
    [[0,64,3],[3,66,4],[8,69,4],[12,66,3]],
    [[0,68,4],[6,64,3],[10,61,5]],
    [[0,61,4],[4,57,4],[8,54,7]],
    [[6,56,3],[10,59,3],[13,61,3]]
  ];

  // Build the sample bank once. No decoding, remote audio files, continuous
  // noise generators, or per-frame synthesis on the game thread.
  function* instruments(sounds) {
    let seed = 218217;
    const noise = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    };
    const {sin, exp, tanh} = Math;
    function sample(name, duration, fn, hz = 24000) {
      const a = new Float32Array(Math.floor(duration * hz));
      sounds[name] = {a, hz};
      for (let i = 0; i < a.length; i++)
        a[i] = fn(i / hz, i) * (name === 'veil' ? 1 : Math.min(1, (a.length - 1 - i) / 240));
    }

    // Velocity-sensitive FM glass, soft unison strings and a struck wire.
    yield sample('glass', 4.4, t => {
      const p = 2324.67*t + .027*sin(29*t);
      return (.64*sin(p + 1.33*exp(-6*t)*sin(2.004*p)) +
        .18*sin(1.003*p) + .16*sin(3.98*p)*exp(-4*t))*exp(-1.24*t);
    });
    yield sample('veil', 4, t => {
      // Whole cycles of each partial for a seamless bowed string loop.
      const p = TAU*185*t, q = TAU*.25*t, drift = .4*sin(2*q);
      return .24*sin(p) + .19*sin(p-2*q+drift) + .19*sin(p+3*q) +
        .12*sin(2*p-4*q) + .09*sin(2*p+drift) + .09*sin(3*p+2*q) +
        .044*sin(4*p+5*q) + .023*sin(6*p) + .019*sin(7*p-6*q);
    });
    let previous = 0;
    const wire = new Float32Array(64);
    yield sample('wire', 1.3, (t,i) => {
      const n = i % wire.length;
      const v = wire[n];
      wire[n] = i < wire.length ? noise() : .986 * (.13*v + .87*previous);
      previous = v;
      return .56*wire[n] + .38*sin(2324.67*t)*exp(-7*t);
    });
    yield sample('bass', 2.5, t => {
      const p = 290.6*t + .58*(1-exp(-90*t));
      const grit = .42*sin(p*2.01) + .24*sin(3*p) + .13*sin(p*4.02) +
        .1*sin(p*5) + .06*sin(p*7);
      return .79*tanh(1.34*sin(p) + (.52 + exp(-8*t))*grit) * exp(-.49*t);
    });
    yield sample('horn', 1.85, t => {
      const p = 1162.4*t - .19*sin(22*t)*Math.min(1,t);
      const brassy = sin(p*2.007) + .56*sin(3*p) + .3*sin(3.98*p) + .24*sin(5*p);
      return .68*tanh(.55*sin(p) + .51*sin(p*.994) + brassy*(.28 + .22*exp(-10*t)));
    });

    // Drum kit and transient layers shared with turret fire.
    let low = 0, high = 0;
    function fizz() {
      const n = noise();
      low += .61*(n-low);
      high += .2*(low-high);
      return low-high;
    }
    yield sample('kick', .69, t => {
      const p = 276*t + 6.1*(1-exp(-99*t)) + 3.3*(1-exp(-19*t));
      return .85*tanh(1.8*sin(p)*exp(-6.6*t)) + .15*noise()*exp(-295*t);
    });
    yield sample('rim', .55, t => {
      const body = sin(1162*t+2*(1-exp(-72*t)))*exp(-27*t);
      const n = fizz()*(.85*exp(-12*t) + (t>.022 ? .37*exp(-16*(t-.022)) : 0));
      return .54*body + n;
    });
    yield sample('hat', .31, t => {
      const n = noise();
      const v = n-previous;
      previous = n;
      return (.37*v + .11*sin(t*39000)*sin(t*12012))*exp(-14*t);
    }, 32000);
    yield sample('tom', .8, t =>
      .77*sin(507*t + 3.3*(1-exp(-48*t)))*exp(-7*t)+.2*fizz()*exp(-32*t));
    yield sample('wash', 1.5, t => {
      low += (.025 + .18*t*t)*(noise()-low);
      return low * t*t*.44;
    });
    yield sample('crackle', .55, t => {
      low += .38*(noise()-low);
      return .54*tanh(4.2*low) * exp(-10*t) * (.86+.14*sin(653*t));
    });
    yield sample('blast', 1.2, t => {
      low += (.019+.1*exp(-12*t))*(noise()-low);
      return .86*tanh(5*low+sin(235*t+7*(1-exp(-51*t)))*exp(-10*t))*exp(-4*t);
    });
    yield sample('rail', .33, t => {
      const p = 571*t + 28*(1-exp(-47*t));
      return .69*tanh(sin(p) + .52*sin(2.08*p)+.38*fizz())*exp(-19*t);
    });
    yield sample('arc', .43, t => {
      const p = 1162.4*t + .5*sin(92*t) + 12*(1-exp(-128*t));
      return .6*sin(p+1.65*sin(1.48*p)*exp(-9*t))*exp(-11*t)+.19*fizz()*exp(-22*t);
    });
    // Short FM key and a damped, pitched mechanical strike. The noisy
    // transient dies quickly so successive shots leave room for the drums.
    yield sample('key', .45, t => {
      const p = 2324.67*t + .23*(1-exp(-180*t));
      return (.67*sin(p+.86*exp(-39*t)*sin(2*p))+.14*sin(2.003*p))*exp(-15*t)
        + .16*fizz()*exp(-110*t);
    });
    yield sample('strike', .35, t => {
      const p = 1162.4*t+4*(1-exp(-125*t));
      return .62*tanh(sin(p)+.32*sin(3*p))*exp(-23*t)+.53*fizz()*exp(-68*t);
    });
    yield sample('sonar', 1.5, t => {
      const p = 1464*t+80*(1-exp(-8*t));
      return .73*sin(p+.42*sin(p*2))*exp(-3.45*t);
    });
  }

  function room(c, seconds) {
    const wet = c.createConvolver();
    const ir = c.createBuffer(2, Math.floor(c.sampleRate * seconds), c.sampleRate);
    for (let side=0; side<2; side++) {
      const a = ir.getChannelData(side);
      let v = 0;
      for (let i=Math.round(.018*c.sampleRate); i<a.length; i++) {
        v += .34*(Math.random()*2-1-v);
        a[i] = v*Math.exp(-6.8*i/a.length);
      }
    }
    wet.buffer = ir;
    return wet;
  }

  class AudioDirector {
    static tracks = tracks;
    constructor() {
      this.music = .65;
      this.sfx = .75;
      this.mode = 'build';
      this.track = 'city';
      this.oneShot = false;
      this.last = Object.create(null);
      this.index = 0;
      this.timer = null;
      // Prepare one instrument at a time while the player studies the map.
      // No audio context is created until a user gesture.
      this.waves = {};
      this.prepare = instruments(this.waves);
      const warm = deadline => {
        if (!this.prepare) return;
        do {
          if (this.prepare.next().done) return;
        } while (deadline && deadline.timeRemaining() > 16);
        if (window.requestIdleCallback) window.requestIdleCallback(warm, {timeout:200});
        else setTimeout(warm, 12);
      };
      setTimeout(warm, 25);
    }
    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || this.disabled) return;
      try {
        if (!this.ctx) {
          const c = new AC({latencyHint:'interactive'});
          if (c.state !== 'running') c.resume().catch(()=>{});
          this._init(c);
          this.next = c.currentTime+.045;
          this.timer = setInterval(()=>this._schedule(), 45);
          this._schedule();
        } else if (this.ctx.state !== 'running') this.ctx.resume().catch(()=>{});
      } catch (e) {
        // The game remains playable on devices without audio output.
        this.disabled = true;
        this.destroy();
        console.warn('Audio unavailable', e);
      }
    }
    _init(c) {
      this.activity = this.lastHit = 0;
      if (!this.kit) {
        while (!this.prepare.next().done) { /* Finish an early first gesture. */ }
        this.kit = {};
        for (const [key, {a, hz}] of Object.entries(this.waves)) {
          const buf = c.createBuffer(1,a.length,hz);
          buf.getChannelData(0).set(a);
          this.kit[key] = buf;
        }
        this.waves = this.prepare = null;
      }
      const bus = (volume, output) => {
        const g = c.createGain();
        g.gain.value = volume;
        g.connect(output);
        return g;
      };
      const compressor = c.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 11;
      compressor.ratio.value = 8;
      compressor.attack.value = .002;
      compressor.release.value = .17;
      compressor.connect(bus(.92, c.destination));
      this.score = bus(gainFor(this.music), compressor);
      this.clips = bus(1,this.score);
      // Keep the player's saved slider range. Trim all effects by 2 dB
      // and soften the extremes that compete with bass and cymbals.
      const warmth = c.createBiquadFilter(), edge = c.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 115;
      warmth.gain.value = -1.8;
      edge.type = 'highshelf';
      edge.frequency.value = 2900;
      edge.gain.value = -2.5;
      warmth.connect(edge);
      edge.connect(bus(10**(-2/20),compressor));
      this.fx = bus(gainFor(this.sfx), warmth);
      this.filter = c.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.Q.value = -.5;
      this.filter.frequency.value = 14500;
      const shelf = c.createBiquadFilter();
      shelf.type = 'lowshelf';
      shelf.frequency.value = 121;
      shelf.gain.value = -2.8;
      this.filter.connect(shelf);
      shelf.connect(this.score);
      this.band = bus(1,this.filter);
      this.other = bus(1,this.band);
      this.space = bus(1,this.fx);
      const hall = room(c,2.15);
      const reflection = c.createBiquadFilter();
      reflection.type = 'highpass';
      reflection.frequency.value = 235;
      hall.connect(reflection);
      reflection.connect(this.band);
      this.other.connect(bus(.35,hall));
      const chamber = room(c,.55);
      chamber.connect(this.fx);
      this.space.connect(bus(.21,chamber));
      this.echo = bus(1,this.other);
      // Dotted eighth delay, getting darker on every repeat.
      const tape = c.createDelay();
      tape.delayTime.value = tick*3;
      const tone = c.createBiquadFilter();
      tone.frequency.value = 3200;
      tape.connect(tone);
      tone.connect(bus(.32,tape));
      tone.connect(bus(.32,this.other));
      this.echo.connect(tape);
      this.ctx = c;
      this._switchClip();
      this._mixMode();
    }
    destroy() {
      clearInterval(this.timer);
      this.request?.abort();
      this.current = null;
      if (this.ctx) this.ctx.close().catch(()=>{});
      this.ctx = null;
      this.last = Object.create(null);
    }
    setMusic(v) {
      this.music = clamp(v,0,1);
      if (this.ctx) this.score.gain.setTargetAtTime(gainFor(this.music),this.ctx.currentTime,.02);
    }
    setSfx(v) {
      this.sfx = clamp(v,0,1);
      if (this.ctx) this.fx.gain.setTargetAtTime(gainFor(this.sfx),this.ctx.currentTime,.02);
    }
    _mixMode() {
      const t = this.ctx.currentTime, paused = this.mode === 'pause';
      this.filter.frequency.setTargetAtTime(paused ? 640 : 14500, t, .09);
      this.band.gain.setTargetAtTime(this.track && !this.failed ? 0 : paused ? .4 : 1, t, .075);
      this.clips.gain.setTargetAtTime(paused ? .36 : this.mode==='build' ? .52 : .72,t,.16);
    }
    _retire() {
      if (!this.current) return;
      const {player,fade} = this.current, t = this.ctx.currentTime;
      const level = fade.gain.value;
      fade.gain.cancelScheduledValues(t);
      fade.gain.setValueAtTime(level,t);
      fade.gain.linearRampToValueAtTime(0,t+.45);
      player.stop(t+.46);
      this.current = null;
    }
    async _switchClip() {
      this.request?.abort();
      this.failed = false;
      const id = this.track, c = this.ctx;
      if (!id) return this._retire();
      const request = this.request = new AbortController();
      try {
        const bytes = await readClip(id,request.signal);
        if (request.signal.aborted) return;
        const buffer = await c.decodeAudioData(bytes);
        if (request.signal.aborted) return;
        const player = c.createBufferSource(), fade = c.createGain();
        const duration = Math.round(tracks[id].duration*c.sampleRate)/c.sampleRate;
        // Both edges have matching audio guards. Centering also accounts for
        // browsers that include an extra MP3 frame when decoding.
        const start = (buffer.duration-duration)/2;
        if (start<0) throw Error('Incomplete soundtrack clip');
        player.buffer = buffer;
        player.loop = !this.oneShot;
        player.loopStart = start;
        player.loopEnd = start+duration;
        player.connect(fade);
        fade.connect(this.clips);
        const now = c.currentTime;
        fade.gain.setValueAtTime(0,now);
        fade.gain.linearRampToValueAtTime(1,now+(this.oneShot ? .06 : .4));
        if (this.oneShot) {
          fade.gain.setValueAtTime(1,now+duration-2);
          fade.gain.linearRampToValueAtTime(0,now+duration);
        }
        player.onended = () => {
          player.disconnect();
          fade.disconnect();
          if (this.current?.player===player) this.current = null;
        };
        player.start(now,start);
        this._retire();
        this.current = {id,player,fade};
      } catch (err) {
        if (request.signal.aborted) return;
        console.warn('Using the original score for '+id,err);
        this._retire();
        this.failed = true;
        this._mixMode();
        if (this.oneShot) this._ending(true);
      }
    }
    setMode(mode,sector,choice,boss) {
      const oneShot = mode==='victory';
      const id = choice==='synth'||mode==='defeat' ? null : oneShot ? 'victory' :
        Object.hasOwn(tracks,choice) ? choice : boss ? 'boss' : sector;
      const change = id!==this.track || oneShot!==this.oneShot;
      if (this.mode === mode && !change) return;
      const wasOver = this.mode === 'victory' || this.mode === 'defeat';
      const wasPaused = this.mode === 'pause';
      this.mode = mode;
      this.track = id;
      this.oneShot = oneShot;
      if (!this.ctx) return;
      if (change) this._switchClip();
      this._mixMode();
      if (mode === 'boss' && !id && !wasOver && !wasPaused) {
        // The Singularity interrupt. Keep it below the incoming wave cue.
        const at = this.ctx.currentTime+.29;
        this._note(this.other,'horn',at,.17,-.38,-12,1.26,.14,.4,7);
        this._note(this.other,'horn',at+.18,.16,.38,-5,1.19,.14,.4,7);
      }
      if (!id && (oneShot || mode === 'defeat')) this._ending(oneShot);
      if (wasOver) {
        this.next = this.ctx.currentTime+.06;
        this.index = 0;
      }
    }
    // Each note or cue is a finite-lived source. A shared effects graph lets
    // reverb tails decay naturally without giving every shot its own effect.
    _note(output, key, at, volume, pan=0, pitch=0, length=10, attack=.002, release=.014, glide=0) {
      const c = this.ctx;
      const player = c.createBufferSource();
      player.buffer = this.kit[key];
      const speed = rate(pitch);
      if (key === 'veil') player.loop = true;
      const life = player.loop ? length : Math.min(length,player.buffer.duration/speed);
      if (glide) {
        player.playbackRate.setValueAtTime(speed*rate(glide),at);
        player.playbackRate.exponentialRampToValueAtTime(speed,at+Math.min(.12,life*.45));
      } else player.playbackRate.value = speed;
      const g = c.createGain();
      const peak = at+Math.min(life*.4,attack);
      g.gain.setValueAtTime(0,at);
      g.gain.linearRampToValueAtTime(volume,peak);
      g.gain.setValueAtTime(volume,Math.max(peak+.0001,at+life-release));
      g.gain.linearRampToValueAtTime(0,at+life);
      player.connect(g);
      if (pan && c.createStereoPanner) {
        const p = c.createStereoPanner();
        p.pan.value = clamp(pan,-1,1);
        g.connect(p);
        p.connect(output);
      } else g.connect(output);
      player.start(at);
      player.stop(at+life+.001);
    }
    _schedule() {
      if (this.track && !this.failed) return;
      if (this.mode === 'defeat' || this.mode === 'victory') return;
      const now = this.ctx.currentTime;
      // Never replay a backlog of events when a hidden tab wakes.
      if (this.next < now) this.next = now+.01;
      while (this.next < now+.19) {
        if (this.music > 0) this._step(this.index,this.next);
        this.next += tick;
        this.index = (this.index+1)%1024;
      }
    }
    _step(index,t) {
      const i = index%16, bar = (index>>4)%16, cycle = index>>8;
      const chord = changes[bar], root = chord[0];
      const boss = this.mode === 'boss', combat = boss || this.mode === 'combat';
      const active = combat || this.mode === 'build';
      const swing = i%2 ? .009 : 0;
      const kick = combat && (boss ? [0,4,8,11,12,14] : bar%2 ? [0,3,7,10,14] : [0,6,10]).includes(i);
      if (!i) {
        for (let j=1;j<=4;j++) {
          const level = combat ? .092 : .128;
          this._note(this.other,'veil',t+.027*j,level,[-.42,.54,-.67,.27][j-1],
            chord[j]-54,3.12,combat ? .28 : .54,.8);
        }
        if (!combat)
          this._note(this.band,'bass',t,.23,0,root-30,2.44,.09,.7);
      }
      if (!active) return;

      // Leave space for the signal, then pass it between glass and horn.
      const melody = signal[bar].find(note=>note[0]===i);
      if (melody && (combat || cycle%2===0 || bar%4<2)) {
        const [,n,d] = melody;
        const horn = boss || (combat && bar%8>=4) || (cycle===2 && bar%4<2);
        if (horn)
          this._note(this.other,'horn',t+swing,.122,-.16,n-66,d*tick+.14,.06,.18,-.55);
        this._note(this.echo,'glass',t+swing,horn ? .121 : .184,.16,n-66,d*tick+.62,.007,.47);
      }
      const seq = cycle%2 ? [1,3,2,4,3,2,4,3] : [1,2,3,4,2,3,4,3];
      if ((combat && i%2===0) || (!combat && [3,10,14].includes(i) && bar%4!==3)) {
        const step = (i>>1)%8;
        const p = chord[seq[step]]+(boss && step%3===0 ? 24 : 12);
        this._note(this.echo, 'wire',t+swing,.129+(step%3===0 ? .058 : 0),step%2 ? .48 : -.5,p-66,.49,.001,.2);
      }
      if (bar%4===3 && i===8)
        this._note(this.other,'wash',t,combat ? .26 : .12,.21,3,1.25,.03,.12);
      if (!combat) {
        if (i===0 || i===10) this._note(this.band,'tom',t,i===0 ? .12 : .065,-.15,-6);
        if (i===8 && bar%2) this._note(this.other,'rim',t,.078,.24,-7);
        return;
      }

      if (kick) this._note(this.band,'kick',t,.394,0,0,.54,.0004,.08);
      if ((boss ? [4,12] : [8]).includes(i)) {
        this._note(this.other,'rim',t+.008,.32,.09,boss ? -1 : -3);
        this._note(this.band,'rim',t+.024,.145,-.14,4);
      }
      if (bar%4===3 && [10,12,13,15].includes(i))
        this._note(this.other,'tom',t+swing,.21,(i-13)*.24,12+10-i);
      if (i%2===0 || boss || i===15) {
        const open = i===6 || i===14;
        this._note(this.band,'hat',t+swing,open ? .129 : i%2 ? .046 : .082,
          i%4===0 ? -.24 : .24,open ? -2 : i%3+1,open ? .19 : .058,.001,.04);
      }
      if (i%2===0 || i===3 || i===11) {
        const oct = i===3 || i===11 || i===14;
        this._note(this.band,'bass',t+swing+(kick ? .045 : 0),oct ? .17 : .231,
          0,root-30+(oct ? 12 : 0),i===2 || i===10 || oct ? .132 : .248,.009,.052);
      }
      if (boss && [0,6,10].includes(i)) {
        this._note(this.other,'horn',t,.156,-.23,root-42,.49,.024,.18,1.2);
        this._note(this.other,'horn',t,.111,.23,root-35,.44,.02,.22);
      }
    }
    _ending(win) {
      const t = this.ctx.currentTime+.035;
      const notes = win ? [54,61,66,70,73,78] : [54,49,45,44,42];
      const endChord = win ? [54,58,61,66] : [49,54,57,61];
      notes.forEach((n,i)=>this._note(this.echo,'glass',t+i*(win ? .156 : .31),
        .21,(i%3-1)*.29,n-66,3,.008,.85));
      endChord.forEach((n,i)=>this._note(this.other,'veil',t+.54+i*.073,
        .19,i/3-.5,n-54,4,.49,2.4));
      this._note(this.band,'bass',t+.59,.38,0,0);
      this._note(this.other,'blast',t,.24,0,-5);
    }
    play(name, pan=0) {
      if (!this.ctx || this.sfx<=0) return;
      const t = this.ctx.currentTime+.006;
      const cooldown = {kill:.14,explode:.115,glitch:.066,node:.13,chain:.114,coin:.19,leak:.24,error:.17};
      const elapsed = t-(this.last[name] ?? -10);
      if (elapsed < (cooldown[name] || .032)) return;
      this.last[name] = t;
      const v = (Math.random()-.5)*1.9;
      const position = clamp(pan,-1,1)*.78;
      // Repeated hits soften when several towers fire together. Alert
      // levels are independent of the number of attackers on the field.
      let density = elapsed < .21 ? .73 : 1;
      if (['glitch','coin','node','chain','kill','explode'].includes(name)) {
        const recent = this.activity*Math.exp(-(t-this.lastHit)/.14);
        density /= Math.sqrt(1+.18*recent);
        this.activity = recent+1;
        this.lastHit = t;
      }
      const song = !this.failed && tracks[this.track];
      const step = song ? song.step : tick;
      const tune = song ? song.tune : 0;
      const cue = (key,vol,pitch=0,delay=0,length=4,glide=0,wet=true) =>
        this._note(wet ? this.space : this.fx,key,t+delay,vol*density,position,pitch,length,
          .002,Math.min(.065,length*.42),glide);
      // Only the follow-up notes use tempo subdivisions. Player input,
      // impacts and warnings always sound immediately.
      const note = (key,vol,pitch=0,steps=0,length=.32,glide=0,wet=true) =>
        cue(key,vol,tune+pitch,steps*step,length,glide,wet);
      switch (name) {
        case 'click':
          note('strike',.12,0,0,.065,0,false);
          break;
        case 'select':
          cue('rim',.085,-5,0,.079,0,false);
          note('strike',.11,-5,0,.074,0,false);
          break;
        case 'radio':
          cue('crackle',.105,5,0,.1);
          note('key',.135,0,.5,.09);
          note('key',.14,7,1,.11);
          note('key',.118,0,2,.088);
          cue('crackle',.06,1,2.25*step,.12);
          break;
        case 'choose':
          cue('tom',.25,-4,0,.36);
          note('wire',.30,-12,0,.46);
          note('wire',.22,-5,1,.44);
          note('glass',.20,0,2,.7);
          break;
        case 'build':
          cue('tom',.34,-2,0,.38);
          note('strike',.29,0);
          cue('rim',.205,-6,step,.15);
          note('glass',.17,-5,1,.57,-3);
          note('key',.114,0,1.5);
          break;
        case 'upgrade':
          note('arc',.16,-12,0,.28,-7);
          [0,7,12].forEach((n,i)=>note('glass',.154,n,i*.5,.66));
          note('key',.12,7,1.5);
          cue('kick',.28,0,step,.33);
          break;
        case 'sell':
          note('strike',.18,7);
          note('glass',.164,7,0,.36);
          note('key',.17,0,1,.24,5);
          break;
        case 'start':
          cue('blast',.26,-5,0,.47);
          note('sonar',.25,-16,0,.59,-5);
          note('sonar',.176,-4,1,.64,-5);
          break;
        case 'waveclear':
          [0,7,12].forEach((n,i)=>note('glass',.185,n,i,.84));
          cue('tom',.175,2,2*step,.45);
          break;
        case 'leak':
          cue('blast',.33,-2,0,.58);
          note('horn',.24,0,0,.25,3);
          note('horn',.224,-5,2,.31,1.5);
          break;
        case 'error':
          note('horn',.173,2,0,.12);
          note('horn',.17,0,1,.139);
          break;
        case 'pulse':
          note('sonar',.28,-9,0,.91,12);
          cue('blast',.32,-8,0,.6);
          note('arc',.205,7,.5,.43,-10);
          note('strike',.175,-12,1);
          note('sonar',.13,3,1.5,.58);
          break;
        case 'kill':
          cue('crackle',.12,v-8,0,.105,0,false);
          break;
        case 'explode':
          cue('blast',.27,v-2,0,.63);
          cue('crackle',.14,v+2,.046,.235);
          break;
        case 'glitch':
          cue('rail',.31,v+2,0,.16);
          cue('hat',.105,v-8,.011,.069);
          break;
        case 'node':
          note('arc',.17,v*.18,0,.095,0,false);
          cue('crackle',.108,v+1,.015,.092,0,false);
          break;
        case 'coin':
          // A fast broker can fire several times per second. Keep only
          // the dry mechanical attack, without a pitched follow-up.
          note('strike',.13,-5+v*.15,0,.064,0,false);
          break;
        case 'chain':
          cue('kick',.25,v+3,0,.24);
          cue('crackle',.227,v-6,.009,.195);
          cue('rail',.178,v-8,.017,.19);
          break;
      }
    }
  }
  window.AudioDirector = AudioDirector;
})();
