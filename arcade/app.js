(function(){
'use strict';
const $=id=>document.getElementById(id);
const canvas=$('field'),ctx=canvas.getContext('2d',{alpha:false});
const catalog=globalThis.ArcadeModes;
const hues=['#66f5c6','#68c9ff','#ffbf71','#ff8eb9','#b79cff','#faff86','#ff8b79','#a0eaff'];
const key='laser-lab.arcade.settings.1', recordKey='laser-lab.arcade.records.1';
const read=k=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const stored=read(key),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const config={brightness:clamp(Number(stored.brightness)||60,5,100), difficulty:['easy','normal','hard'].includes(stored.difficulty)?stored.difficulty:'normal', duration:[30,60,90].includes(stored.duration)?stored.duration:60, sound:stored.sound===true};
const multipliers={easy:.78,normal:1,hard:1.28};
const W=1000,H=600;
let chosen=null,game=null,screen='list',settings=false,hostPaused=false,last=null,Wpx,Hpx,dpr,view;
let run={},bits=[],banner=null,audio=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const dots=Array.from({length:90},(_,i)=>({x:(i*739.37)%1000,y:(i*257.71)%600,r:.65+(i%7)*.23}));
function resize(){
 const rect=canvas.getBoundingClientRect();
 Wpx=rect.width;Hpx=rect.height;dpr=Math.max(1,Math.min(1.75,devicePixelRatio||1));
 canvas.width=Math.round(Wpx*dpr);canvas.height=Math.round(Hpx*dpr);
 const s=Math.max(.01,Math.min(Wpx/1000,(Hpx-(Wpx<620?85:63))/600));
 view={s,x:(Wpx-W*s)/2,y:(Hpx-H*s)/2+7};
}
window.addEventListener('resize',resize);
resize();
function text(value,x,y,size,color='#e7f3ff'){
 ctx.font='750 '+size+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(String(value),x,y+1);
}
function ring(x,y,r,color='#89f3ff',part=1){
 ctx.beginPath();ctx.arc(x,y,r,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(part,0,1));ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
}
function ellipse(x,y,rx,ry,color){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1.6;ctx.stroke();
}
function box(x,y,w,h,color,fill=true){
 ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w,h,Math.min(12,w/7,h/7));if(fill){ctx.fillStyle=color;ctx.fill()}else{ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()}
}
function line(x1,y1,x2,y2,c,w=1.5){
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.stroke();
}
function dot(x,y,r,c,label){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();ring(x,y,r-4,'#ffffff6b');
 if(label!==undefined)text(label,x,y,Math.round(r*.92),['#22364e','#4166a9','#446579'].includes(c)?'#eff7ff':'#06121c');
}
function poly(x,y,r,n,c,a){
 ctx.beginPath();for(let i=0;i<n;i++){const t=a+i*2*Math.PI/n,rx=x+Math.cos(t)*r,ry=y+Math.sin(t)*r;i?ctx.lineTo(rx,ry):ctx.moveTo(rx,ry)}
 ctx.closePath();ctx.fillStyle=c;ctx.fill();ctx.strokeStyle='#ffffff63';ctx.lineWidth=2;ctx.stroke();
}
const g={text,ring,ellipse,box,line,dot,poly,tile(x,y,w,h,c,t,fg){box(x,y,w,h,c);box(x,y,w-6,h-6,'#ffffff32',false);text(t,x,y,Math.round(h*.36),fg)}};
function background(stamp){
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.fillStyle='#070d18';ctx.fillRect(0,0,Wpx,Hpx);
 ctx.translate(view.x,view.y);ctx.scale(view.s,view.s);
 const hue=hues[chosen?.c??0];
 const grad=ctx.createRadialGradient(500,312,35,500,312,575);
 grad.addColorStop(0,hue+'16');grad.addColorStop(1,'#080e1900');
 ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 const drift=reduced?0:stamp*.006;
 dots.forEach((o,i)=>{const x=(o.x+drift*(1+i%3))%1000;ctx.fillStyle=i%4?'#7691b949':hue+'7c';ctx.fillRect(x,o.y,o.r,o.r)});
 for(let i=0;i<10;i++)line(500+(i-4.5)*50,527,500+(i-4.5)*110,595,'#25354a80',1);
 [528,540,557,582].forEach(y=>line(25,y,975,y,'#25354a80',1));
 line(35,560,965,560,hue+'37',1);
}
function sound(freq,type='sine',len=.12){
 if(!config.sound||!audio||audio.state!=='running')return;
 const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime;
 o.type=type;o.frequency.value=freq;v.gain.setValueAtTime(.052,t);v.gain.exponentialRampToValueAtTime(.001,t+len);
 o.connect(v);v.connect(audio.destination);o.start();o.stop(t+len);
}
function enableAudio(){
 if(!config.sound)return;
 try{const Audio=window.AudioContext||window.webkitAudioContext;if(!audio&&Audio)audio=new Audio();if(audio?.state==='suspended')audio.resume().catch(()=>{})}catch{}
}
function note(message){banner={message,life:1.45}}
function ok(value,x,y,c){
 run.hits++;run.streak++;
 const delta=Math.round(value*(1+Math.min(.6,(run.streak-1)*.06)));
 run.points+=delta;
 bits.push({x,y,c,delta,life:.78});
 sound(420+Math.min(550,35*run.streak),'triangle');
}
function miss(){run.misses++;run.streak=0}
function penalty(value){miss();run.points=Math.max(0,run.points-value);sound(149,'triangle')}
function bonus(value,message){run.points+=value;note('+'+value+'  '+message);sound(880)}
function makeGame(){
 run={points:0,hits:0,misses:0,streak:0,left:config.duration,level:config.difficulty,duration:config.duration};
 bits=[];banner=null;game=chosen.create({speed:multipliers[config.difficulty],ok,miss,penalty,bonus,note});last=null;
}
function status(){
 $('score').textContent=run.points||0;$('time').textContent=Math.ceil(run.left??config.duration);
 $('streak').textContent=run.streak||0;
}
function show(next){
 screen=next;
 $('menu').hidden=next!=='list';$('dialog').hidden=next!=='brief'&&next!=='done';
 $('metrics').hidden=next==='list'||next==='brief';
 $('modeLabel').textContent=chosen?.n||'10 ИГР';
 $('exit').textContent=next==='list'?'Выход':'К списку';
 $('instructions').textContent=next==='round'?chosen.s:next==='list'?'Выбери игру':'Настройки доступны перед стартом';
}
function record(){
 const records=read(recordKey);
 const id=chosen.id+'-'+run.level+'-'+run.duration;
 const best=Math.max(Number(records[id])||0,run.points);records[id]=best;write(recordKey,records);
 return best;
}
function finish(){
 const best=record();
 show('done');$('dialogTag').textContent='РАУНД ЗАВЕРШЁН';$('dialogTitle').textContent=chosen.n;
 $('dialogText').textContent=run.points+' очков · '+run.hits+' успешных действий';
 $('records').textContent='Рекорд для этих настроек: '+best;
 $('start').textContent='Сыграть ещё';status();$('start').focus({preventScroll:true});
}
function select(mode){
 if(!mode)return;
 chosen=mode;makeGame();show('brief');
 $('dialogTag').textContent=mode.s.toUpperCase();$('dialogTitle').textContent=mode.n;
 $('dialogText').textContent=mode.d;$('records').textContent='';
 $('start').textContent='Начать';$('start').focus({preventScroll:true});
}
function list(){
 chosen=null;game=null;bits=[];banner=null;show('list');
}
function closeSettings(){
 settings=false;$('settings').hidden=true;last=null;$('options').focus({preventScroll:true});
}
function apply(){
 $('brightness').value=config.brightness;$('brightnessValue').value=config.brightness+'%';
 $('difficulty').value=config.difficulty;$('duration').value=config.duration;
 $('sound').textContent='Звук: '+(config.sound?'вкл.':'выкл.');$('sound').setAttribute('aria-pressed',String(config.sound));
 write(key,config);
}
function openSettings(){
 settings=true;$('settings').hidden=false;last=null;$('brightness').focus({preventScroll:true});
}
function exit(){
 if(screen!=='list'){list();return}
 if(window.parent!==window)window.parent.postMessage({type:'laser-game-exit'},location.origin);
 else if(location.protocol!=='file:')location.href='../game/';
}
function hitNormalized(x,y){
 if(screen!=='round'||settings||hostPaused||!game||!Number.isFinite(x)||!Number.isFinite(y))return;
 const sx=(x*Wpx-view.x)/view.s,sy=(y*Hpx-view.y)/view.s;
 if(sx<32||sx>W-32||sy<75||sy>535)return;
 game.hit(sx,sy);status();
}
document.getElementById('cards').replaceChildren(...catalog.map(mode=>{
 const button=document.createElement('button');button.className='card';button.dataset.mode=mode.id;button.style.setProperty('--accent',hues[mode.c]);
 const icon=document.createElement('span');icon.className='glyph';icon.textContent=mode.g;icon.setAttribute('aria-hidden','true');
 const title=document.createElement('b');title.textContent=mode.n;
 const sub=document.createElement('small');sub.textContent=mode.s;
 button.append(icon,title,sub);button.onclick=()=>select(mode);return button;
}));
$('back').onclick=list;$('exit').onclick=exit;
$('start').onclick=()=>{enableAudio();makeGame();show('round');status();$('start').blur();sound(600)};
$('options').onclick=()=>settings?closeSettings():openSettings();$('resume').onclick=closeSettings;
$('brightness').oninput=e=>{config.brightness=+e.target.value;apply()};
document.querySelectorAll('[data-light]').forEach(b=>b.onclick=()=>{config.brightness=+b.dataset.light;apply()});
$('difficulty').onchange=e=>{config.difficulty=e.target.value;apply()};
$('duration').onchange=e=>{config.duration=+e.target.value;apply()};
$('sound').onclick=()=>{config.sound=!config.sound;apply();enableAudio();sound(600)};
canvas.addEventListener('pointerdown',e=>{if(e.button===0)hitNormalized(e.clientX/Wpx,e.clientY/Hpx)});
window.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(settings){closeSettings();return}if(screen==='round'){
 if(window.parent!==window)window.parent.postMessage({type:'laser-game-pause-request'},location.origin);
 else openSettings();
}else if(screen!=='list')list()});
document.addEventListener('visibilitychange',()=>{last=null});
globalThis.ArcadeInput={
 activate:hitNormalized, pause(value){hostPaused=value;last=null},
 status(message){$('source').textContent=message}
};
$('exit').hidden=location.protocol==='file:';
apply();show('list');
function frame(stamp){
 const playing=screen==='round'&&!settings&&!hostPaused&&!document.hidden;
 const dt=playing&&last!==null?Math.min(.08,(stamp-last)/1000):0;last=playing?stamp:null;
 if(playing){
  const step=Math.min(run.left,dt);run.left-=step;game.update(step);
  bits=bits.filter(o=>(o.life-=step)>0);
  if(banner&&(banner.life-=step)<=0)banner=null;
  status();if(run.left<=0)finish();
 }
 background(stamp);
 if(game&&screen!=='list'){
  game.draw(g);
  if(screen==='round'){
   for(const b of bits){ctx.globalAlpha=clamp(b.life/.78,0,1);const t=1-b.life/.78;
    if(!reduced){ring(b.x,b.y,10+t*45,b.c);ring(b.x,b.y,3+t*25,b.c,.54)}
    text('+'+b.delta,b.x,b.y-22-t*40,24,b.c);
   }
   ctx.globalAlpha=1;
   if(banner){box(500,548,410,35,'#0e2036');text(banner.message,500,548,18,'#d7fcec')}
  }
 }
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='rgba(0,0,0,'+(1-config.brightness/100)+')';ctx.fillRect(0,0,Wpx,Hpx);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
