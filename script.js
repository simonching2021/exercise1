'use strict';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');
const muteButton = document.getElementById('muteButton');
const scoreText = document.getElementById('score');
const healthText = document.getElementById('health');
const levelText = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayText = document.getElementById('overlayText');
const W = canvas.width, H = canvas.height;
const keys = new Set();
const stars = Array.from({length:120}, () => ({x:Math.random()*W,y:Math.random()*H,r:.5+Math.random()*1.5,s:15+Math.random()*45}));
const player = {x:W/2,y:H-55,w:46,h:42,speed:360,health:3,invulnerable:0};
let state = 'ready', lastTime = 0, elapsed = 0, spawnTimer = 0, fireTimer = 0, score = 0;
let bullets = [], enemies = [], particles = [], flashes = [];
let muted = false, audioContext = null;

function showOverlay(title, message){overlayTitle.textContent=title;overlayText.textContent=message;overlay.hidden=false;}
function updateHUD(){
  scoreText.textContent='Score: '+score;
  healthText.textContent='Health: '+('♥ '.repeat(player.health)).trim()+' '+('♡ '.repeat(3-player.health)).trim();
  levelText.textContent='Difficulty: '+(1+Math.floor(Math.min(elapsed,180)/30));
}
function startGame(){
  unlockAudio();
  player.x=W/2;player.health=3;player.invulnerable=0;
  bullets=[];enemies=[];particles=[];flashes=[];
  score=0;elapsed=0;spawnTimer=.5;fireTimer=0;keys.clear();
  state='playing';lastTime=performance.now();overlay.hidden=true;
  startButton.textContent='Restart';pauseButton.disabled=false;pauseButton.textContent='Pause';updateHUD();
}
function togglePause(){
  if(state==='playing'){
    state='paused';keys.clear();pauseButton.textContent='Resume';showOverlay('PAUSED','Press Resume or P to continue');
  }else if(state==='paused'){
    state='playing';lastTime=performance.now();pauseButton.textContent='Pause';overlay.hidden=true;
  }
}
function endGame(){
  state='over';keys.clear();pauseButton.disabled=true;pauseButton.textContent='Pause';
  showOverlay('GAME OVER','Final score: '+score+'  •  Click Restart to play again');
}
startButton.addEventListener('click',startGame);
pauseButton.addEventListener('click',togglePause);
muteButton.addEventListener('click',()=>{
  muted=!muted;muteButton.textContent=muted?'Sound: Off':'Sound: On';muteButton.setAttribute('aria-pressed',String(muted));
  if(!muted)unlockAudio();
});
window.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();
  if(['arrowleft','arrowright',' ','a','d','p'].includes(key)){
    if(['arrowleft','arrowright',' ','p'].includes(key))e.preventDefault();
    if(key==='p'&&!e.repeat){togglePause();return;}
    keys.add(key);
  }
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{keys.clear();if(state==='playing')togglePause();});

function unlockAudio(){
  if(muted)return;
  try{
    if(!audioContext){const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;audioContext=new AudioContextClass();}
    if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
  }catch(_error){audioContext=null;}
}
function sound(kind){
  if(muted||!audioContext||audioContext.state!=='running')return;
  try{
    const t=audioContext.currentTime;
    const oscillator=audioContext.createOscillator();
    const gain=audioContext.createGain();
    oscillator.type=kind==='shoot'?'square':'sawtooth';
    const duration=kind==='shoot'?.09:.23;
    oscillator.frequency.setValueAtTime(kind==='shoot'?700:210,t);
    oscillator.frequency.exponentialRampToValueAtTime(kind==='shoot'?280:55,t+duration);
    gain.gain.setValueAtTime(kind==='shoot'?.045:.095,t);
    gain.gain.exponentialRampToValueAtTime(.001,t+duration);
    oscillator.connect(gain);gain.connect(audioContext.destination);
    oscillator.start(t);oscillator.stop(t+duration);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  }catch(_error){/* Audio is optional when the browser blocks it. */}
}
function explode(x,y,color,count=16){
  for(let i=0;i<count;i++){
    const angle=Math.random()*Math.PI*2,speed=40+Math.random()*150;
    const life=.25+Math.random()*.4;
    particles.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life,maxLife:life,r:1.5+Math.random()*3,color});
  }
  flashes.push({x,y,r:12,life:.16,maxLife:.16,color});
}
function rectsOverlap(a,b){
  return Math.abs(a.x-b.x)*2<a.w+b.w && Math.abs(a.y-b.y)*2<a.h+b.h;
}
// Swept vertical collision avoids a fast bullet passing through an enemy between frames.
function bulletHitsEnemy(b,e){
  const halfW=(b.w+e.w)/2,halfH=(b.h+e.h)/2;
  if(Math.abs(b.x-e.x)>halfW)return false;
  const low=Math.min(b.prevY,b.y)-halfH,high=Math.max(b.prevY,b.y)+halfH;
  return e.y>=low&&e.y<=high;
}
function damagePlayer(){
  if(player.invulnerable>0)return;
  player.health--;player.invulnerable=1.35;
  explode(player.x,player.y,'#62e5ff',22);sound('explosion');updateHUD();
  if(player.health<=0)endGame();
}
function update(dt){
  if(state!=='playing')return;
  elapsed+=dt;
  const difficulty=Math.min(elapsed/180,1);
  for(const s of stars){s.y+=(s.s+20*difficulty)*dt;if(s.y>H){s.y=0;s.x=Math.random()*W;}}
  const direction=(keys.has('arrowright')||keys.has('d')?1:0)-(keys.has('arrowleft')||keys.has('a')?1:0);
  player.x=Math.max(player.w/2,Math.min(W-player.w/2,player.x+direction*player.speed*dt));
  player.invulnerable=Math.max(0,player.invulnerable-dt);
  fireTimer-=dt;
  if(keys.has(' ')&&fireTimer<=0){
    bullets.push({x:player.x,y:player.y-30,prevY:player.y-30,w:5,h:17});
    fireTimer=.2;sound('shoot');
  }
  spawnTimer-=dt;
  if(spawnTimer<=0){
    const size=32+Math.random()*14;
    enemies.push({x:30+Math.random()*(W-60),y:-40,w:size,h:size,speed:(65+Math.random()*45)*(1+1.15*difficulty)});
    spawnTimer=(.9+Math.random()*.45)*(1-.6*difficulty);
  }
  for(const b of bullets){b.prevY=b.y;b.y-=530*dt;}
  for(const e of enemies)e.y+=e.speed*dt;
  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i];let hit=false;
    for(let j=enemies.length-1;j>=0;j--){
      const e=enemies[j];
      if(bulletHitsEnemy(b,e)){
        explode(e.x,e.y,'#ff9475');sound('explosion');
        enemies.splice(j,1);score+=10;updateHUD();hit=true;break;
      }
    }
    if(hit||b.y+b.h/2<0)bullets.splice(i,1);
  }
  for(let i=enemies.length-1;i>=0;i--){
    const e=enemies[i];
    if(rectsOverlap({x:player.x,y:player.y,w:player.w*.76,h:player.h*.8},
                    {x:e.x,y:e.y,w:e.w*.82,h:e.h*.82})){
      explode(e.x,e.y,'#ff9475');enemies.splice(i,1);damagePlayer();
      if(state==='over')break;
    }else if(e.y-e.h/2>H)enemies.splice(i,1);
  }
  for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;}
  particles=particles.filter(p=>p.life>0);
  for(const f of flashes){f.r+=180*dt;f.life-=dt;}
  flashes=flashes.filter(f=>f.life>0);
  updateHUD();
}
function drawShip(x,y,w,h,enemy=false){
  ctx.save();ctx.translate(x,y);ctx.fillStyle=enemy?'#ff657e':'#62e5ff';ctx.beginPath();
  if(enemy){ctx.moveTo(0,h/2);ctx.lineTo(-w/2,-h/3);ctx.lineTo(-w/4,-h/2);ctx.lineTo(0,-h/4);ctx.lineTo(w/4,-h/2);ctx.lineTo(w/2,-h/3);}
  else{ctx.moveTo(0,-h/2);ctx.lineTo(w/2,h/2);ctx.lineTo(w/5,h/3);ctx.lineTo(-w/5,h/3);ctx.lineTo(-w/2,h/2);}
  ctx.closePath();ctx.fill();ctx.fillStyle=enemy?'#ffce72':'#154e86';ctx.fillRect(-w*.11,-h*.12,w*.22,h*.3);
  if(!enemy){ctx.fillStyle='#ffb86b';ctx.fillRect(-w*.12,h*.35,w*.24,9);}
  ctx.restore();
}
function draw(){
  const gradient=ctx.createLinearGradient(0,0,0,H);
  gradient.addColorStop(0,'#050b1a');gradient.addColorStop(1,'#102044');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
  for(const s of stars){ctx.fillStyle='rgba(220,240,255,.75)';ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fill();}
  if(state==='ready'){drawShip(W/2,H*.75,52,48);return;}
  if(player.health>0&&(player.invulnerable<=0||Math.floor(player.invulnerable*12)%2===0)){
    drawShip(player.x,player.y,player.w,player.h);
  }
  for(const e of enemies)drawShip(e.x,e.y,e.w,e.h,true);
  ctx.fillStyle='#fff59a';ctx.shadowColor='#ffe76a';ctx.shadowBlur=12;
  for(const b of bullets)ctx.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);
  ctx.shadowBlur=0;
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.maxLife);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}
  for(const f of flashes){ctx.globalAlpha=Math.max(0,f.life/f.maxLife)*.6;ctx.fillStyle=f.color;ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;
}
function frame(now){
  const dt=Math.min(Math.max((now-lastTime)/1000||0,0),.04);
  lastTime=now;update(dt);draw();requestAnimationFrame(frame);
}
updateHUD();requestAnimationFrame(frame);
