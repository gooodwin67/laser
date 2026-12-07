(function(){
'use strict';
const W=1000,H=600, tau=Math.PI*2;
const palette=['#66f5c6','#68c9ff','#ffbf71','#ff8eb9','#b79cff','#faff86','#ff8b79','#a0eaff'];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const between=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.floor(Math.random()*a.length)];
const copyShuffle=a=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b};
const near=(x,y,o,r=o.r)=>Math.hypot(x-o.x,y-o.y)<=r;
const left=135,right=865,top=125,bottom=495;
function grid(cols,rows,dx,dy){return Array.from({length:cols*rows},(_,i)=>({x:W/2+(i%cols-(cols-1)/2)*dx,y:308+(Math.floor(i/cols)-(rows-1)/2)*dy,i}))}
function under(a,x,y,r){return [...a].reverse().find(o=>near(x,y,o,r))}
function boxUnder(a,x,y,w,h=w){return a.find(o=>Math.abs(o.x-x)<=w/2&&Math.abs(o.y-y)<=h/2)}
function room(g,caption){
 g.text(caption,500,91,20,'#cfddf1');
}
const modes = [
{
 id:'orbit', n:'Орбитальная сеть', g:'◉', c:0, s:'Связанные кольца',
 d:'Активируй все три спутника на вращающихся орбитах до того, как погаснет заряд. Порядок не важен; за полную сеть начисляется бонус.',
 create(p){
  let nodes=[],age=0,phase=between(0,tau),wave=1,charge=0;
  function reset(){charge=0;nodes=[80,142,201].map((orbit,i)=>({orbit,i,r:28-i*2,on:false}));place()}
  function place(){nodes.forEach(o=>{const a=phase+o.i*2.15+age*(.55+wave*.07)*p.speed*(o.i%2?-1:1);o.x=500+o.orbit*Math.cos(a)*1.32;o.y=308+o.orbit*Math.sin(a)*.84})}
  reset();
  return {update(dt){age+=dt;place();if(charge>0){charge-=dt;if(charge<=0){p.note('Заряд погас');p.miss();reset()}}},
   hit(x,y){const o=under(nodes,x,y);if(!o||o.on)return p.miss();o.on=true;p.ok(15,x,y,palette[o.i]);if(nodes.every(n=>n.on)){p.bonus(65,'Сеть активна');wave++;phase=between(0,tau);reset()}else if(charge<=0){charge=4.8/p.speed}},
   draw(g){room(g,charge>0?'ЗАРЯД  '+charge.toFixed(1)+' с':'АКТИВИРУЙ ТРИ СПУТНИКА');g.dot(500,308,30,'#4166a9','✦');
   nodes.forEach(o=>{g.ellipse(500,308,o.orbit*1.32,o.orbit*.84,'#263f61');g.dot(o.x,o.y,o.r,o.on?'#446579':palette[o.i],o.on?'✓':o.i+1)})}};
 }
},
{
 id:'garden', n:'Кристальный сад', g:'◆', c:4, s:'Дождись созревания',
 d:'Собирай кристаллы, когда они становятся яркими. Рано сорванный кристалл пропадает, а зрелый вскоре осыпается. Лови волну роста.',
 create(p){
  const cells=grid(4,3,155,105);let age=0;
  function seed(o,delay=0){o.born=age+delay;o.grow=between(.9,2.1)/p.speed;o.ripe=between(1.05,1.9)/p.speed;o.color=pick(palette)}
  cells.forEach(o=>seed(o,between(-.5,1.8)));
  return {update(dt){age+=dt;cells.forEach(o=>{if(age>o.born+o.grow+o.ripe)seed(o,between(.35,1.2))})},
   hit(x,y){const o=under(cells,x,y,39);if(!o||age<o.born)return p.miss();if(age>=o.born+o.grow){const value=Math.round(22+18*(1-(age-o.born-o.grow)/o.ripe));p.ok(value,x,y,o.color)}else{p.miss();p.note('Ещё растёт')}seed(o,between(.5,1.3))},
   draw(g){room(g,'СОБИРАЙ ТОЛЬКО ЯРКИЕ КРИСТАЛЛЫ');cells.forEach(o=>{const a=age-o.born,ready=a>=o.grow,r=13+clamp(a/o.grow,0,1)*18;g.ellipse(o.x,o.y+20,41,12,'#273955');if(a>=0){g.poly(o.x,o.y,r,4,ready?o.color:'#40516b',ready?.22:0);g.text(ready?'✦':'·',o.x,o.y,19,ready?'#06111a':'#9eaec3');if(ready)g.ring(o.x,o.y,37,o.color,1-(a-o.grow)/o.ripe)}})}};
 }
},
{
 id:'pairs', n:'Двойное дно', g:'▦', c:2, s:'Открой пары',
 d:'Открывай по две плитки и находи одинаковые символы. Все пары найдены — появляется новая раскладка. На память, не на скорость реакции.',
 create(p){
  const symbols=['✦','◆','✿','▲','☾','≋','⚡','✚','●'];let cells,a,b,hold,level=0;
  function reset(){a=b=null;hold=0;const cols=p.speed>1.1?6:4, rows=p.speed<.9?2:3,n=cols*rows/2;
   const values=copyShuffle([...symbols.slice(0,n),...symbols.slice(0,n)]);
   cells=grid(cols,rows,cols===6?116:150,100).map((o,i)=>({...o,k:symbols.indexOf(values[i]),done:false}));}
  reset();
  return {update(dt){if(hold>0){hold-=dt;if(hold<=0){a=b=null;if(cells.every(o=>o.done)){level++;reset()}}}},
   hit(x,y){if(hold>0)return;const o=boxUnder(cells,x,y,89,80);if(!o||o.done||o===a)return p.miss();if(!a){a=o;return}b=o;
   if(a.k===b.k){a.done=b.done=true;p.ok(35,x,y,palette[b.k%8]);hold=.24;if(cells.every(c=>c.done))p.bonus(75,'Все пары!')}else{p.miss();hold=.76/p.speed}},
   draw(g){room(g,'НАЙДИ ПАРЫ   /   ПОЛЕ '+(level+1));cells.forEach(o=>{const on=o.done||o===a||o===b,col=palette[o.k%8];g.tile(o.x,o.y,89,80,o.done?'#182740':on?col:'#3a5072',on?symbols[o.k]:'?',o.done?'#728da6':on?'#05101c':'#d7e8ff')})}};
 }
},
{
 id:'tiles', n:'Город огней', g:'▧', c:1, s:'Погаси квартал',
 d:'Нажатие переключает выбранное окно и четырёх соседей по сторонам. Погаси весь квартал. Кнопка ↻ даёт новое поле без бонуса.',
 create(p){
  const size=p.speed>1.1?4:3,cells=grid(size,size,94,83),refresh={x:790,y:307};let level=1;
  function flip(o){cells.forEach(v=>{const a=Math.abs(v.i%size-o.i%size),b=Math.abs(Math.floor(v.i/size)-Math.floor(o.i/size));if(a+b<=1)v.on=!v.on})}
  function reset(){cells.forEach(o=>o.on=false);do{copyShuffle(cells).slice(0,Math.min(cells.length,level+(p.speed<.9?0:1))).forEach(flip)}while(cells.every(o=>!o.on));}
  reset();
  return {update(){},hit(x,y){if(boxUnder([refresh],x,y,80,74)){p.miss();reset();return}const o=boxUnder(cells,x,y,84,73);if(!o)return p.miss();flip(o);
   if(cells.every(v=>!v.on)){p.ok(100+level*10,x,y,'#68c9ff');p.note('Квартал погашен');level++;reset()}},
   draw(g){room(g,'ПОГАСИ ВСЕ ОКНА   /   КВАРТАЛ '+level);cells.forEach(o=>g.tile(o.x,o.y,84,73,o.on?'#79caff':'#1b2a43',o.on?'▣':'·',o.on?'#08162c':'#8fa6c3'));g.tile(refresh.x,refresh.y,80,74,'#29405c','↻','#d9e8ff')}};
 }
},
{
 id:'harvest', n:'Фруктовый экспресс', g:'◒', c:0, s:'Управляй корзиной',
 d:'Переставляй корзину кнопками снизу: собери падающие фрукты, пропускай камни с крестиком. Во фрукты нажимать не нужно.',
 create(p){
  const lanes=grid(5,1,145,0).map(o=>({...o,y:478}));let basket=2,drops=[],spawn=.25,age=0;
  function add(){const o=pick(lanes);const bad=Math.random()<.22;drops.push({i:o.i,x:o.x,y:126,v:between(115,170)*p.speed+age*.7,r:23,bad,color:bad?'#aab0bc':pick(palette),glyph:bad?'×':pick(['●','✿','◆'])})}
  return {update(dt){age+=dt;spawn-=dt;if(spawn<=0){add();spawn=between(.42,.82)/p.speed}drops=drops.filter(o=>{o.y+=o.v*dt;if(o.y<450)return true;if(o.i===basket){if(o.bad){p.penalty(20);p.note('Камень!')}else p.ok(24,o.x,o.y,o.color)}else if(!o.bad)p.miss();return false})},
   hit(x,y){const o=boxUnder(lanes,x,y,114,70);if(o)basket=o.i;else p.miss()},
   draw(g){room(g,'ВЫБИРАЙ ПОЛОСУ КОРЗИНЫ СНИЗУ');lanes.forEach(o=>{g.line(o.x,140,o.x,441,'#20334b');g.tile(o.x,o.y,114,70,basket===o.i?'#8fffd0':'#22344e',basket===o.i?'▰':o.i+1,basket===o.i?'#06111a':'#cbdcf1')});drops.forEach(o=>g.dot(o.x,o.y,o.r,o.color,o.glyph))}};
 }
},
{
 id:'meteor', n:'Метеорный рой', g:'✹', c:6, s:'Разбей и собери',
 d:'Крупные метеоры делятся надвое. За мелкие осколки дают больше очков, но они быстро улетают. Выбирай, что разбивать первым.',
 create(p){
  let rocks=[],delay=.2,age=0;
  function add(){const fromLeft=Math.random()<.5;rocks.push({x:fromLeft?110:890,y:between(160,450),vx:(fromLeft?1:-1)*between(110,155)*p.speed,vy:between(-28,28),r:36,k:0,a:between(0,tau),life:8})}
  return {update(dt){age+=dt;delay-=dt;if(delay<=0){add();delay=Math.max(.65,1.28-age*.009)/p.speed}
   rocks=rocks.filter(o=>{o.x+=o.vx*dt;o.y+=o.vy*dt;o.a+=dt;o.life-=dt;return o.life>0&&o.x>=80&&o.x<=920&&o.y>=116&&o.y<=528})},
   hit(x,y){const o=under(rocks,x,y);if(!o)return p.miss();rocks=rocks.filter(t=>t!==o);
   p.ok(o.k?31:12,x,y,o.k?palette[2]:palette[6]);if(!o.k){for(const dir of [-1,1])rocks.push({x:o.x,y:o.y+dir*11,vx:o.vx*.6,vy:dir*between(105,145)*p.speed,r:24,k:1,a:o.a,life:1.55/p.speed})}},
   draw(g){room(g,'КРУПНЫЕ РАСКАЛЫВАЮТСЯ НА ДВА ОСКОЛКА');rocks.forEach(o=>{const col=o.k?palette[2]:palette[6];g.line(o.x,o.y,o.x-o.vx*.25,o.y-o.vy*.25,col+'70',3);g.poly(o.x,o.y,o.r,7,col,o.a);g.text(o.k?'✧':'⊙',o.x,o.y,21,'#10101b')})}};
 }
},
{
 id:'beat', n:'Пульс', g:'♫', c:3, s:'Попади в ритм',
 d:'Ноты спускаются по четырём дорожкам. Нажми площадку снизу, когда нота коснётся её кольца. Чем точнее момент, тем больше очков.',
 create(p){
  const lanes=grid(4,1,164,0).map(o=>({...o,y:462})),patterns=[[0,2,1,3],[0,1,2,3,2,1],[3,1,2,0],[1,1,3,0,2,0]];
  let queue=[],age=0,next=1.6,step=0,pattern=pick(patterns);
  const approach=1.2/p.speed,windowSize=.24/p.speed;
  return {update(dt){age+=dt;
   while(next-age<approach){queue.push({i:pattern[step++],t:next});if(step>=pattern.length){pattern=pick(patterns);step=0}next+=.54/p.speed}
   queue=queue.filter(n=>{if(age-n.t<=windowSize)return true;p.miss();return false})},
   hit(x,y){const lane=under(lanes,x,y,48);if(!lane)return p.miss();
   const note=queue.filter(n=>n.i===lane.i).sort((a,b)=>Math.abs(age-a.t)-Math.abs(age-b.t))[0];if(!note||Math.abs(age-note.t)>windowSize)return p.miss();
   queue=queue.filter(n=>n!==note);const perfect=Math.abs(age-note.t)<windowSize*.44;p.ok(perfect?42:22,x,y,palette[lane.i+2]);p.note(perfect?'Точно!':'В такт')},
   draw(g){room(g,'НАЖИМАЙ КОЛЬЦО, КОГДА НОТА ДОЙДЁТ');lanes.forEach(o=>{g.line(o.x,140,o.x,o.y,'#283956',66);g.dot(o.x,o.y,43,'#233650');g.ring(o.x,o.y,40,palette[o.i+2])});
   queue.forEach(n=>{const o=lanes[n.i],y=o.y-(n.t-age)/approach*300;if(y<121||y>493)return;g.dot(o.x,y,23,palette[n.i+2],'♪')})}};
 }
},
{
 id:'pinball', n:'Грави-понг', g:'⇄', c:7, s:'Обойди борта',
 d:'Сфера отскакивает от краёв. Активируй цветной портал — он станет ловушкой для сферы. Смена портала в нужный момент даёт длинную серию.',
 create(p){
  const gates=[{x:160,y:232},{x:840,y:232},{x:160,y:396},{x:840,y:396}].map((o,i)=>({...o,i,r:44}));
  let orb,active=-1;function reset(){const dir=Math.random()<.5?-1:1,dy=Math.random()<.5?-1:1;orb={x:500,y:300,vx:dir*between(203,277)*p.speed,vy:dy*between(117,181)*p.speed,r:16}}reset();
  return {update(dt){orb.x+=orb.vx*dt;orb.y+=orb.vy*dt;
   if(orb.y<151||orb.y>477){orb.y=clamp(orb.y,151,477);orb.vy*=-1}
   if(orb.x<160||orb.x>840){
    const target=gates[(orb.x<160?0:1)+(orb.y<314?0:2)];
    if(target.i===active){
     p.ok(45,target.x,target.y,palette[target.i]);p.note('Портал поймал сферу!');active=-1;reset();
    }else{orb.x=clamp(orb.x,160,840);orb.vx*=-1;p.miss()}
   }},
   hit(x,y){const o=under(gates,x,y,51);if(!o)return p.miss();active=o.i},
   draw(g){room(g,'ВКЛЮЧИ ПОРТАЛ НА ПУТИ СФЕРЫ');g.box(500,314,680,326,'#263756',false);
   gates.forEach(o=>{const col=palette[o.i];g.line(o.x,o.y-73,o.x,o.y+73,o.i===active?col:col+'73',5);g.dot(o.x,o.y,o.r,o.i===active?col:'#22364e',o.i===active?'◉':o.i+1);g.ring(o.x,o.y,48,col)});
   g.line(orb.x,orb.y,orb.x-orb.vx*.13,orb.y-orb.vy*.13,'#c6faff75',4);g.dot(orb.x,orb.y,orb.r,'#d7fbff','·')}};
 }
},
{
 id:'spectrum', n:'Спектр', g:'✿', c:2, s:'Форма важнее цвета',
 d:'Найди плитку, на которой совпали и цвет, и знак образца. Остальные совпадают лишь частично. После попадания поле перемешивается.',
 create(p){
  const cells=grid(5,2,137,121),glyphs=['✦','◆','✿','▲','☾'];let correct,shape,col,age=0;
  function reset(){shape=Math.floor(Math.random()*glyphs.length);col=Math.floor(Math.random()*5);correct=pick(cells);
   cells.forEach((o,i)=>{o.s=i%2===0?shape:(shape+1+i%4)%5;o.c=i%2!==0?col:(col+1+i%4)%5});correct.s=shape;correct.c=col;age=0}
  reset();
  return {update(dt){age+=dt;if(age>5.4/p.speed){p.miss();reset()}},
   hit(x,y){const o=boxUnder(cells,x,y,94,89);if(o!==correct){p.miss();return}p.ok(25+Math.ceil((5.4/p.speed-age)*5),x,y,palette[col]);reset()},
   draw(g){g.text('ОБРАЗЕЦ',431,108,17,'#cfddf1');g.dot(514,108,28,palette[col],glyphs[shape]);g.ring(514,108,34,palette[col],1-age*p.speed/5.4);cells.forEach(o=>g.tile(o.x,o.y,94,89,palette[o.c],glyphs[o.s],'#081423'))}};
 }
},
{
 id:'stars', n:'Созвездие', g:'✧', c:4, s:'Соедини звёзды',
 d:'Соединяй звёзды от 1 до последнего числа. При ошибке готовые линии остаются, но серия сбрасывается. Каждый рисунок новый.',
 create(p){
  const anchors=grid(5,3,155,109);let nodes,index,wave=0;
  function reset(){index=0;const n=Math.min(11, (p.speed<.9?4:p.speed>1.1?7:5)+wave);nodes=copyShuffle(anchors).slice(0,n).map(o=>({...o,x:o.x+between(-26,26),y:o.y+between(-16,16),r:29}));}
  reset();
  return {update(){},hit(x,y){const o=under(nodes,x,y);if(o!==nodes[index]){p.miss();return}index++;p.ok(13,x,y,palette[4]);if(index>=nodes.length){p.bonus(40+nodes.length*5,'Рисунок готов');wave++;reset()}},
   draw(g){room(g,'СЛЕДУЮЩАЯ ЗВЕЗДА   '+(index+1)+' / '+nodes.length);
   for(let i=1;i<index;i++)g.line(nodes[i-1].x,nodes[i-1].y,nodes[i].x,nodes[i].y,'#b79cff',4);
   nodes.forEach((o,i)=>{g.dot(o.x,o.y,o.r,i<index?'#435578':i===index?'#d6c6ff':'#8e9aca',i+1);if(i===index)g.ring(o.x,o.y,36,'#d6c6ff')})}};
 }
}];
if(typeof module!=='undefined'&&module.exports)module.exports=modes;
else globalThis.ArcadeModes=modes;
})();
