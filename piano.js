(() => {
const el=id=>document.getElementById(id), status=el('status'), score=el('score');
let ctx, run=0, bus, timer, bank;
const samples=window.embeddedPiano||{};
async function load(){
 const data=await Promise.all(Array.from({length:17},async (_,i)=>{
   const key=['C','Ds','Fs','A'][i%4]+(4+Math.floor(i/4));
   const bytes=samples[key]?Uint8Array.from(atob(samples[key]),c=>c.charCodeAt(0)).buffer:
    await fetch('https://tonejs.github.io/audio/salamander/'+key+'.mp3').then(r=>{if(!r.ok)throw Error('Could not load '+key);return r.arrayBuffer()});
   return ctx.decodeAudioData(bytes);
 }));
 return data;
}
function parse(text){
 const parts=text.toLowerCase().replace(/\s/g,'').split(':');
 if(parts.length!==3)throw Error('Expected name:settings:notes');
 const opts={d:4,o:6,b:120};
 for(const s of parts[1].split(',').filter(Boolean)){
  if(!/^(d=(1|2|4|8|16|32|64)|o=[4-7]|b=[1-9]\d{0,2})$/.test(s))throw Error('Invalid setting '+s);
  opts[s[0]]=Number(s.slice(2));
 }
 return parts[2].split(',').map((s,i)=>{
  const m=/^(1|2|4|8|16|32|64)?([a-ghp])(#?)(\.?)([4-7]?)(\.?)$/.exec(s);
  if(!m||m[4]&&m[6]||m[2]==='p'&&m[3])throw Error('Check note '+(i+1)+' • '+s);
  const pitch=m[2]==='p'?null:12*(Number(m[5]||opts.o)+1)+({c:0,d:2,e:4,f:5,g:7,a:9,b:11,h:11})[m[2]]+Number(!!m[3]);
  return [pitch,240/opts.b/(m[1]||opts.d)*(m[4]||m[6]?1.5:1)];
 });
}
function stop(){
 ++run;clearInterval(timer);
 if(bus){const old=bus;old.gain.setTargetAtTime(0,ctx.currentTime,.006);
 for(const node of old.nodes)node.stop(ctx.currentTime+.04);
 setTimeout(()=>old.disconnect(),80);bus=null}
 status.textContent='Stopped';
}
async function play(){
 stop();const id=run;
 try{
 const melody=parse(score.value), piano=el('voice').value==='piano';
 ctx=ctx||new AudioContext();await ctx.resume();
 if(id!==run)return;
 status.textContent='Loading…';
 const buffers=piano?await (bank||(bank=load().catch(e=>{bank=null;throw e}))):null;
 if(id!==run)return;
 bus=ctx.createGain();bus.nodes=[];bus.gain.value=el('volume').value;bus.connect(ctx.destination);
 const start=ctx.currentTime+.08;
 let t=start;
 for(const [n,d] of melody){
  if(n!==null){
   const src=piano?ctx.createBufferSource():ctx.createOscillator();
   if(piano){
    const i=Math.round((n-60)/3);src.buffer=buffers[i];src.playbackRate.value=2**((n-60-i*3)/12);
   }else{src.type='triangle';src.frequency.value=440*2**((n-69)/12)}
   const g=ctx.createGain(), level=piano?.85:.22, tail=piano?.48:.012;
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+Math.min(.004,d/3));
   g.gain.setValueAtTime(level,t+d*.94);g.gain.exponentialRampToValueAtTime(.0001,t+d*.94+tail);
   src.connect(g).connect(bus);src.start(t);src.stop(t+d+tail);bus.nodes.push(src);
  }
  t+=d;
 }
 const fmt=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0');
 function update(){
  if(ctx.currentTime>=t+.5){stop();status.textContent='Finished';return}
  status.textContent='Playing  '+fmt(Math.max(0,ctx.currentTime-start))+' / '+fmt(t-start);
 }
 timer=setInterval(update,150);update();
 }catch(e){if(id===run){stop();status.textContent=e.message}}
}
el('play').onclick=play;el('stop').onclick=stop;
el('voice').onchange=()=>{if(bus)play();else stop()};
el('volume').oninput=e=>{if(bus)bus.gain.setTargetAtTime(+e.target.value,ctx.currentTime,.01)};
el('file').onchange=async e=>{const f=e.target.files[0];if(f){stop();score.value=await f.text();status.textContent=f.name}};
})();
