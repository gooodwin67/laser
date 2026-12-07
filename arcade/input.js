import { activateHostControl, activateLaserControl, hostBlocksLaserInput, isLocalLaserLab, onHostGamePause } from '../laser-ui.js';

const arcade=globalThis.ArcadeInput;
let browserAt=0,browserRunning=false,localOpen=false,retry,closed=false;
const refresh=()=>arcade.status(Date.now()-browserAt<3500&&browserRunning
  ? 'Камера · Web Laser Lab'
  : localOpen?'Ввод · Windows Laser Core':'Мышь или касание');

function activate(message){
  if(document.hidden||hostBlocksLaserInput())return;
  const {x,y}=message,allow=message.activateControls!==false;
  if(typeof x!=='number'||typeof y!=='number'||!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)return;
  if(!activateHostControl(x,y,allow)&&!activateLaserControl(x,y,document,allow))arcade.activate(x,y);
}

onHostGamePause(arcade.pause);
let channel;
try{
  channel=new BroadcastChannel('laser-lab-shots-v1');
  channel.onmessage=({data})=>{
    if(data?.source!=='web')return;
    if(data.type==='detector-status'){browserAt=Date.now();browserRunning=data.running===true;refresh()}
    else if(data.type==='shot')activate(data);
  };
}catch{}
let socket;
function connect(){
  if(closed)return;
  try {socket=new WebSocket('ws://127.0.0.1:8765')}catch{return}
  socket.addEventListener('open',()=>{localOpen=true;refresh()});
  socket.addEventListener('message',({data})=>{
    if(browserRunning&&Date.now()-browserAt<3500)return;
    try{const m=JSON.parse(data);if(m?.type==='shot')activate(m)}catch{}
  });
  socket.addEventListener('close',()=>{localOpen=false;refresh();if(!closed)retry=setTimeout(connect,2500)});
}
if(isLocalLaserLab())connect();
const tick=setInterval(refresh,1000);
addEventListener('pagehide',event=>{
  if(event.persisted)return;
  closed=true;clearTimeout(retry);clearInterval(tick);channel?.close();socket?.close();
});
