// Procedural audio: layered transients and resonances, no external audio dependency.
export class Sound {
  constructor(){this.ctx=null;this.muted=false;this.volume=.55;this.lastStep=0;this.heartbeat=0;}
  async unlock(){if(!this.ctx){this.ctx=new AudioContext();this.master=this.ctx.createGain();this.master.gain.value=this.volume;this.master.connect(this.ctx.destination);this.noiseBuffer=this.ctx.createBuffer(1,this.ctx.sampleRate*2,this.ctx.sampleRate);const b=this.noiseBuffer.getChannelData(0);for(let i=0;i<b.length;i++)b[i]=Math.random()*2-1;}if(this.ctx.state==='suspended')await this.ctx.resume();}
  setMute(mute){this.muted=mute;if(this.master)this.master.gain.setTargetAtTime(mute?0:this.volume,this.ctx.currentTime,.05);}
  tone(freq,duration,volume=.15,type='sine',endFreq=freq,delay=0){if(!this.ctx)return;const t=this.ctx.currentTime+delay,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(15,endFreq),t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+duration+.01);}
  noise(duration,volume=.2,frequency=1000,kind='bandpass',delay=0){if(!this.ctx)return;const t=this.ctx.currentTime+delay,s=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain();s.buffer=this.noiseBuffer;f.type=kind;f.frequency.value=frequency;f.Q.value=.8;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+duration);s.connect(f);f.connect(g);g.connect(this.master);s.start(t,Math.random());s.stop(t+duration);}
  metal(intensity=1){for(const f of [690,1273,2040,3211])this.tone(f,.22+Math.random()*.12,.055*intensity,'sine',f*.96);this.noise(.07,.2*intensity,3800);}
  play(e){
    if(!this.ctx||this.muted)return;
    switch(e.type){
      case 'swing':this.noise(e.heavy?.28:.18,e.heavy?.25:.15,850,'bandpass');this.noise(.12,.06,4200);break;
      case 'hit':this.noise(.12,e.critical?.7:.32,600,'lowpass');this.tone(110,.16,.26,'triangle',38);if(e.stagger)this.metal(.3);if(e.critical){this.tone(54,.5,.34,'sine',25);this.noise(.35,.4,1800);}break;
      case 'block':this.metal(1);this.tone(140,.18,.3,'triangle',60);break;
      case 'guardbreak':this.metal(1.5);this.noise(.3,.4,1700);this.tone(230,.3,.2,'sawtooth',65);break;
      case 'parry':this.metal(2);this.tone(1670,.75,.22,'sine',1150);this.tone(840,.6,.16,'sine',790);break;
      case 'parrySwing':this.noise(.23,.12,2600);break;
      case 'roll':this.noise(.35,.18,600,'lowpass');this.metal(.16);break;
      case 'land':this.tone(e.weight==='heavy'?67:100,.18,e.weight==='heavy'?.32:.12,'triangle',35);this.noise(.17,.16,700);break;
      case 'plungeLand':this.tone(65,.55,.45,'sine',22);this.noise(.4,.5,650,'lowpass');this.metal(.7);break;
      case 'cloth':this.noise(.22,.1,1800);this.metal(.2);break;
      case 'drink':this.noise(.4,.05,700);break;
      case 'heal':this.tone(450,.65,.08,'sine',900);this.tone(675,.8,.05,'sine',1350);break;
      case 'lock':this.tone(820,.06,.045,'sine',610);break;
      case 'death':this.noise(.6,.15,260,'lowpass');this.tone(100,.55,.12,'sawtooth',42);break;
      case 'defeat':this.tone(70,2,.18,'triangle',35);this.tone(105,2,.1,'sine',52);break;
      case 'victory':for(let i=0;i<4;i++)this.tone([220,277,330,440][i],1.7,.07,'sine',undefined,i*.18);break;
      case 'kickHit':this.tone(95,.18,.2,'triangle',40);this.noise(.1,.2,500);break;
      case 'element':this.noise(.3,.22,e.element==='fire'?1200:5500);break;
      case 'bleed':this.noise(.35,.5,500,'lowpass');break;
    }
  }
  update(player,clock){if(!this.ctx)return;if(player.hp>0&&player.hp/player.maxHp<.2&&clock>this.heartbeat){this.tone(50,.12,.23);this.tone(45,.13,.16,'sine',40,.17);this.heartbeat=clock+.86;}if(player.speed>1&&clock>this.lastStep&&['idle','guard'].includes(player.state)){this.noise(.085,.08,550,'lowpass');this.tone(140,.06,.04,'triangle',60);this.lastStep=clock+(player.speed>3?.28:.43);}}
}
