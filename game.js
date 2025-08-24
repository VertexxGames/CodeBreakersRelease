/* =========================
   CODE BREAKERS — GAME LOGIC
   ========================= */




const $ = sel => document.querySelector(sel);
const $$ = sel => document.querySelectorAll(sel);




const CANVAS = $('#canvas');
function resizeCanvas() {
  CANVAS.width = window.innerWidth;
  CANVAS.height = window.innerHeight;
}


window.addEventListener('resize', resizeCanvas);
resizeCanvas(); // initial sizing
const CTX = CANVAS.getContext('2d');




const UI = {
  df: $('#df'),
  lives: $('#lives'),
  shield: $('#shield'),
  waveLabel: $('#waveLabel'),
  toast: $('#toast'),
  panels: {
    menu: $('#menu'),
    modeSelect: $('#modeSelect'),
    store: $('#store'),
    ach: $('#achievements'),
    log: $('#log'),
    game: $('#game'),
  }
};




// ---------- Persistence ----------
const SAVE_KEY = 'codebreakers_save_v1';
function loadSave() {
  const blank = {
    df: 0,
    upgrades: { speed:0, damage:0, dlaser:0, tlaser:0, shield:0 },
    skins: {
      minor: false,
      champion: false,
      bw: false,
      golden: false,
      silver: false,
      ultraviolet: false
    },
    equippedSkin: 'default',
    ach: { rookie:false, waveConq:false, endlessSurv:false, bossSlayer:false, majorThreat:false, titan:false, challenge:false, collector:false },
    best: { endlessWaves:0 },
    classicCleared: {} // level -> true when cleared once
  };
  try {
    return Object.assign(blank, JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') || {});
  } catch(e){ return blank; }
}
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); }
let SAVE = loadSave();




// ---------- Costs & Scaling ----------
const COSTS = {
  speed: [50,100,200,400,800],
  damage: [50,100,200,400,800],
  dlaser: [150,300,600],
  tlaser: [300,600,1200],
  shield: [200,400,800,1600,3200]
};




const MULT = {
  speed: [0, 1.10, 1.20, 1.30, 1.40, 1.50],   // index 1..5
  damage:[0, 1.15, 1.30, 1.45, 1.60, 1.75]
};
const DLASER_SPREAD = [0, 10, 16, 20]; // px
const TLASER_SPREAD = [0, 14, 18, 22];




const MODES = { CLASSIC:'classic', ENDLESS:'endless' };
let currentMode = null;
let currentLevel = 1;
let running = false;




const PLAYER_BASE = { speed: 5, damage: 1, fireDelay: 230 };
const SHIELD_REGEN_MS = [0, 5500, 4600, 3800, 3200, 2600]; // by level




// ---------- Entities ----------
class Player {
  constructor(){
    this.w = 42; this.h = 28;
    this.x = CANVAS.width/2 - this.w/2;
    this.y = CANVAS.height - 70;
    this.lives = 3;
    this.shield = 0;
    this.shieldMax = 0;
    this.lastFire = 0;
    this.skin = SAVE.equippedSkin || 'default';
    this.auraPhase = 0;
    this.shieldTick = performance.now();
    this.updateStatsFromUpgrades();
  }
  updateStatsFromUpgrades(){
    const us = SAVE.upgrades;
    let speedMul = (MULT.speed[us.speed] || 1);
    let dmgMul = (MULT.damage[us.damage] || 1);
    // Champion skin passive boost
    if (SAVE.equippedSkin === 'champion') { speedMul *= 1.10; dmgMul *= 1.10; }
    this.speed = PLAYER_BASE.speed * speedMul;
    this.damage = PLAYER_BASE.damage * dmgMul;
    this.fireDelay = PLAYER_BASE.fireDelay;
    this.dLevel = us.dlaser; this.tLevel = us.tlaser;
    this.shieldMax = us.shield;
    if(this.shield > this.shieldMax) this.shield = this.shieldMax;
  }
  move(dx){ this.x = Math.max(8, Math.min(this.x + dx * this.speed, CANVAS.width - this.w - 8)); }
  canFire(now){ return (now - this.lastFire) > this.fireDelay; }
  fire(now){
    this.lastFire = now;
    const bullets = [];
    if(this.tLevel > 0){
      const s = TLASER_SPREAD[this.tLevel];
      bullets.push(new Bullet(this.x + this.w/2 - s, this.y-6, this.damage));
      bullets.push(new Bullet(this.x + this.w/2, this.y-10, this.damage));
      bullets.push(new Bullet(this.x + this.w/2 + s, this.y-6, this.damage));
    } else if(this.dLevel > 0){
      const s = DLASER_SPREAD[this.dLevel];
      bullets.push(new Bullet(this.x + this.w/2 - s, this.y-8, this.damage));
      bullets.push(new Bullet(this.x + this.w/2 + s, this.y-8, this.damage));
    } else {
      bullets.push(new Bullet(this.x + this.w/2, this.y-10, this.damage));
    }
    return bullets;
  }
  takeDamage(dmg){
    if(this.shield > 0){
      const s = Math.min(this.shield, dmg);
      this.shield -= s; dmg -= s;
    }
    if(dmg > 0){
      this.lives -= 1;
      if(this.lives <= 0) return true;
    }
    return false;
  }
  tickShield(now){
    if(this.shield < this.shieldMax && now - this.shieldTick > SHIELD_REGEN_MS[this.shieldMax]){
      this.shieldTick = now;
      this.shield += 1;
      if(this.shield > this.shieldMax) this.shield = this.shieldMax;
    }
  }
  draw(ctx){
  // Aura for Champion
  if(this.skin === 'champion'){
    this.auraPhase += 0.03;
    const colors = ['#ffd84a','#39a9ff','#ffffff','#ff9b3d','#4dff88','#ffe84d'];
    const c = colors[Math.floor((this.auraPhase*4)%colors.length)];
    ctx.save();
    ctx.shadowBlur = 24; ctx.shadowColor = c; ctx.globalAlpha = 0.7; ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(this.x+this.w/2, this.y+this.h/2, 34, 20, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }


  const skin = SKINS[this.skin] || SKINS.default; // <- use this.skin
  ctx.save();
  ctx.fillStyle = skin.color;
  ctx.strokeStyle = skin.outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(this.x, this.y + this.h);
  ctx.lineTo(this.x + this.w/2, this.y);
  ctx.lineTo(this.x + this.w, this.y + this.h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();


  if(this.shield > 0){
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#58e0ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(this.x+this.w/2, this.y+this.h/2, this.w*0.7, this.h*0.9, 0, 0, Math.PI*2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
 }
}
 
class Bullet {
  constructor(x,y,damage){ this.x=x; this.y=y; this.damage=damage; this.vy = -10; this.r = 3; }
  update(){ this.y += this.vy; }
  draw(ctx){ ctx.save(); ctx.fillStyle = '#9fe4ff'; ctx.beginPath(); ctx.arc(this.x,this.y,this.r,0,Math.PI*2); ctx.fill(); ctx.restore(); }
  off(){ return this.y < -10; }
}




class Enemy {
  constructor(x,y,hp,speed,type='normal'){
    this.x=x; this.y=y; this.hp=hp; this.speed=speed; this.type=type;
    this.maxHp = hp;
    this.w=36; this.h=26; this.dir=1;
    this.fireCooldown = 900 + Math.random()*1200;
    this.lastFire = performance.now();
  }
  update(dt){
    this.x += this.dir * this.speed;
    if(this.x < 10 || this.x > CANVAS.width - this.w - 10){
      this.dir *= -1; this.y += 20;
    }
  }
  tryFire(now, arr){
    if(now - this.lastFire > this.fireCooldown){
      this.lastFire = now;
      arr.push(new EnemyBullet(this.x + this.w/2, this.y + this.h));
    }
  }
  draw(ctx){
    ctx.save();
    const c = this.type==='miniboss' ? '#ffb84d' : this.type==='major' ? '#ff6b6b' : this.type==='titan' ? '#c59dff' : '#7ec3ff';
    ctx.fillStyle = c; ctx.strokeStyle = '#091427'; ctx.lineWidth = 2;
    ctx.fillRect(this.x, this.y, this.w, this.h); ctx.strokeRect(this.x, this.y, this.w, this.h);
    // hp bar
    ctx.fillStyle = '#14253f'; ctx.fillRect(this.x, this.y-8, this.w, 5);
    ctx.fillStyle = '#4df28a';
    const pct = Math.max(0, Math.min(1, this.hp / this.maxHp));
    ctx.fillRect(this.x, this.y-8, this.w * pct, 5);
    ctx.restore();
  }
}




class Barrier {
  constructor(x,y,w=70,h=24,hp=10){ this.x=x; this.y=y; this.w=w; this.h=h; this.hp=hp; this.maxHp=hp; }
  hit(){ this.hp--; return this.hp<=0; }
  draw(ctx){
    ctx.save();
    ctx.fillStyle = '#2d3f6a'; ctx.fillRect(this.x, this.y, this.w, this.h);
    ctx.fillStyle = '#83a2e6';
    const pct = Math.max(0, this.hp/this.maxHp);
    ctx.fillRect(this.x, this.y-6, this.w*pct, 4);
    ctx.restore();
  }
}




class EnemyBullet {
  constructor(x,y){ this.x=x; this.y=y; this.vy = 4 + Math.random()*2; this.r=3; }
  update(){ this.y += this.vy; }
  draw(ctx){ ctx.save(); ctx.fillStyle = '#ff9aa0'; ctx.beginPath(); ctx.arc(this.x,this.y,this.r,0,Math.PI*2); ctx.fill(); ctx.restore(); }
  off(){ return this.y > CANVAS.height+10; }
}




// ---------- Game State ----------
let player, bullets=[], enemies=[], ebullets=[], barriers=[];
let wave = 1, waveActive=false;
let keys = {};
let lastTime = 0;
let rafId = null;




// DF rewards
const REWARD = { normal:5, miniboss:25, major:75, titan:200 };




// ---------- Skins ----------
const SKINS = {
  default: { name:'Default', color:'#a4c8ff', outline:'#0a1a30', owned:true, boost:false, swatch:'linear-gradient(90deg,#5ea1ff,#a4c8ff)' },
  minor:   { name:'Yellow & Blue', color:'#7db6ff', outline:'#0a1a30', owned:false, boost:false, swatch:'linear-gradient(90deg,#ffdf3a,#49a2ff)' },
  bw:      { name:'Black & White', color:'#ffffff', outline:'#000000', owned:false, boost:false, swatch:'linear-gradient(90deg,#000,#fff)' },
  golden:  { name:'Golden', color:'#ffd84a', outline:'#4a3b00', owned:false, boost:false, swatch:'linear-gradient(90deg,#d6ab00,#ffe074)' },
  silver:  { name:'Silver', color:'#cfd8e6', outline:'#4a5666', owned:false, boost:false, swatch:'linear-gradient(90deg,#a9b5c8,#e4ecf9)' },
  ultraviolet:{ name:'Ultra Violet', color:'#c59dff', outline:'#2e1a55', owned:false, boost:false, swatch:'linear-gradient(90deg,#6a32ff,#c59dff)' },
  champion:{ name:'Champion', color:'#eaf7ff', outline:'#0f2748', owned:false, boost:true, swatch:'linear-gradient(90deg,#ffd84a,#39a9ff,#fff,#ff9b3d,#4dff88,#ffe84d)' }
};
function refreshSkinOwnershipFromSave(){
  SKINS.minor.owned = !!SAVE.skins.minor;
  SKINS.champion.owned = !!SAVE.skins.champion;
  SKINS.bw.owned = !!SAVE.skins.bw;
  SKINS.golden.owned = !!SAVE.skins.golden;
  SKINS.silver.owned = !!SAVE.skins.silver;
  SKINS.ultraviolet.owned = !!SAVE.skins.ultraviolet;
}




// ---------- Achievements ----------
const ACH_DEF = [
  { key:'rookie', name:'Rookie Breaker', cond:'Complete first wave', reward:'+10 DF', apply:()=> addDF(10) },
  { key:'waveConq', name:'Wave Conqueror', cond:'Beat 50 waves in Classic', reward:'+50 DF', apply:()=> addDF(50) },
  { key:'endlessSurv', name:'Endless Survivor', cond:'Survive 20 waves in Endless', reward:'+25 DF', apply:()=> addDF(25) },
  { key:'bossSlayer', name:'Boss Slayer', cond:'Defeat any Mini-Boss', reward:'Unlock Minor Skin', apply:()=> { SAVE.skins.minor = true; } },
  { key:'majorThreat', name:'Major Threat', cond:'Defeat a Major Boss (25,50,75)', reward:'+100 DF', apply:()=> addDF(100) },
  { key:'titan', name:'Crypto Titan Vanquisher', cond:'Defeat Wave 100 Boss', reward:'Champion Skin', apply:()=> { SAVE.skins.champion = true; } },
  { key:'challenge', name:'Challenge Accepted', cond:'Complete a challenge mission', reward:'Black & White Skin', apply:()=> { SAVE.skins.bw = true; } },
  { key:'collector', name:'Collector', cond:'Unlock many skins', reward:'Golden, Silver, Ultra Violet', apply:()=> { SAVE.skins.golden = true; SAVE.skins.silver = true; SAVE.skins.ultraviolet = true; } },
];




function tryAchieve(key){
  if(!SAVE.ach[key]){
    SAVE.ach[key] = true;
    const def = ACH_DEF.find(a=>a.key===key);
    if(def && def.apply) def.apply();
    refreshSkinOwnershipFromSave();
    buildAchievements();
    buildSkins();
    save();
    toast(`Achievement: ${def?.name || key}!`);
  }
}
function checkCollector(){
  // Trigger when player owns at least 1 non-default skin
  const owned = Object.entries(SKINS).filter(([id,s])=> id!=='default' && s.owned).length;
  if(owned >= 1) tryAchieve('collector');
}








// ---------- Currency / HUD ----------
function addDF(n){ SAVE.df += n; updateHUD(); save(); }
function updateHUD(){
  UI.df.textContent = SAVE.df|0;
  UI.lives.textContent = (player?.lives ?? 0);
  UI.shield.textContent = (player?.shield ?? 0);
}




// ---------- UI helpers ----------
function showPanel(name){
  Object.values(UI.panels).forEach(p=>p.classList.add('hidden'));
  if(name === 'menu'){ UI.panels.menu.classList.remove('hidden'); UI.panels.modeSelect.classList.add('hidden'); }
  if(name === 'store'){ UI.panels.store.classList.remove('hidden'); updateUpgradeButtons(); buildSkins(); }
  if(name === 'ach'){ UI.panels.ach.classList.remove('hidden'); buildAchievements(); }
  if(name === 'log'){ UI.panels.log.classList.remove('hidden'); }
  if(name === 'game'){ UI.panels.game.classList.remove('hidden'); }
}




// ---------- Menu wiring ----------
$('#btnPlay').onclick = ()=> {
  showPanel('menu');
  UI.panels.modeSelect.classList.remove('hidden');
};
$('#btnStore').onclick = ()=> showPanel('store');
$('#btnAchievements').onclick = ()=> showPanel('ach');
$('#btnUpdateLog').onclick = ()=> showPanel('log');




$('#backFromLog').onclick = ()=> showPanel('menu');
$('#backFromStore1').onclick = ()=> showPanel('menu');
$('#backFromStore2').onclick = ()=> showPanel('menu');
$('#backFromAch').onclick = ()=> showPanel('menu');




$('#btnClassic').onclick = ()=>{
  $('#classicLevelPicker').classList.remove('hidden');
  $('#endlessStart').classList.add('hidden');
};
$('#btnEndless').onclick = ()=>{
  $('#endlessStart').classList.remove('hidden');
  $('#classicLevelPicker').classList.add('hidden');
};
$('#btnStartClassic').onclick = ()=>{
  let level = parseInt($('#levelSelect').value || '1', 10);


  // Find the highest cleared level
  const clearedLevels = Object.keys(SAVE.classicCleared).map(l=>parseInt(l));
  const maxCleared = clearedLevels.length > 0 ? Math.max(...clearedLevels) : 0;
  const nextAllowed = maxCleared + 1;


  if(level > nextAllowed){
    toast(`You must complete level ${nextAllowed} first!`);
    level = nextAllowed;
  }


  startGame(MODES.CLASSIC, level);
};
$('#btnStartEndless').onclick = ()=> startGame(MODES.ENDLESS, 1);
$('#btnQuit').onclick = quitToMenu;




// Tabs
$$('.tab').forEach(t=>{
  t.onclick = ()=>{
    $$('.tab').forEach(x=>x.classList.remove('active'));
    t.classList.add('active');
    const tab = t.dataset.tab;
    $('#tab-upgrades').classList.toggle('hidden', tab!=='upgrades');
    $('#tab-skins').classList.toggle('hidden', tab!=='skins');
  };
});




// ---------- Store UI ----------
function updateUpgradeButtons(){
  const u = SAVE.upgrades;
  setBuy('speed', u.speed, COSTS.speed, '#buy-speed', '#lvl-speed');
  setBuy('damage', u.damage, COSTS.damage, '#buy-damage', '#lvl-damage');
  setBuy('dlaser', u.dlaser, COSTS.dlaser, '#buy-double', '#lvl-double');
  setBuy('tlaser', u.tlaser, COSTS.tlaser, '#buy-triple', '#lvl-triple');
  setBuy('shield', u.shield, COSTS.shield, '#buy-shield', '#lvl-shield');
}




function setBuy(key, lvl, costs, btnSel, lvlSel){
  const btn = $(btnSel);
  const lvlEl = $(lvlSel);
  lvlEl.textContent = lvl;
  if(lvl >= costs.length){
    btn.textContent = 'MAX';
    btn.classList.add('max');
    btn.disabled = true;
  } else {
    btn.textContent = `Buy (${costs[lvl]})`;
    btn.classList.remove('max');
    btn.disabled = false;
    btn.onclick = ()=>{
      const cost = costs[lvl];
      if(SAVE.df >= cost){
        SAVE.df -= cost;
        SAVE.upgrades[key] = lvl+1;
        if(player) player.updateStatsFromUpgrades();
        updateUpgradeButtons();
        updateHUD();
        save();
        toast('Upgrade purchased!');
      } else {
        toast('Not enough Data Fragments');
      }
    };
  }
}




function buildSkins(){
  refreshSkinOwnershipFromSave();
  const grid = $('#skinsGrid'); grid.innerHTML = '';
  Object.entries(SKINS).forEach(([id,skin])=>{
    const card = document.createElement('div'); card.className='skin-card';
    const sw = document.createElement('div'); sw.className='skin-swatch'; sw.style.background = skin.swatch;
    const title = document.createElement('h4'); title.textContent = skin.name + (id===SAVE.equippedSkin ? ' • Equipped' : '');
    const actions = document.createElement('div'); actions.className='skin-actions';
    const equip = document.createElement('button'); equip.className='equip'; equip.textContent= skin.owned ? 'Equip' : 'Locked';
    if(!skin.owned) equip.classList.add('locked');
    equip.onclick = ()=>{
  if(!skin.owned) return;
  SAVE.equippedSkin = id;
  if(player) {
    player.skin = id;           // <-- add this line
    player.updateStatsFromUpgrades();
  }
  buildSkins();
  save();
};
    actions.appendChild(equip);
    card.appendChild(sw); card.appendChild(title); card.appendChild(actions);
    grid.appendChild(card);
  });
}




function buildAchievements(){
  const grid = $('#achGrid'); grid.innerHTML = '';
  ACH_DEF.forEach(def=>{
    const card = document.createElement('div'); card.className='ach-card';
    const h = document.createElement('h4'); h.textContent = def.name;
    const cond = document.createElement('div'); cond.className='small'; cond.textContent = def.cond;
    const rew = document.createElement('div'); rew.className='small'; rew.textContent = `Reward: ${def.reward}`;
    const badge = document.createElement('div'); badge.className='badge'; badge.textContent = SAVE.ach[def.key] ? 'Unlocked' : 'Locked';
    if(SAVE.ach[def.key]) badge.classList.add('badge-owned'); else badge.classList.remove('badge-owned');
    card.appendChild(h); card.appendChild(cond); card.appendChild(rew); card.appendChild(badge);
    grid.appendChild(card);
  });
}




// ---------- Toast ----------
let toastTimer = null;
function toast(msg){
  UI.toast.textContent = msg;
  UI.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> UI.toast.classList.add('hidden'), 1600);
}




// ---------- Input ----------
window.addEventListener('keydown', e=>{
  keys[e.code] = true;
  // prevent page scroll on arrows/space
  if(['ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e=>{ keys[e.code] = false; });




// ---------- Waves ----------
function isMiniBossWave(w){ return [5,10,15,20,30,35,40,45,55,60,65,70,80,85,90,95].includes(w); }
function isMajorBossWave(w){ return [25,50,75].includes(w); }




function makeBarriers(){
  const y = CANVAS.height - 140;
  const gap = CANVAS.width/4;
  return [
    new Barrier(gap*0.5 - 60, y, 100, 26, 12),
    new Barrier(gap*1.5 - 60, y, 100, 26, 12),
    new Barrier(gap*2.5 - 60, y, 100, 26, 12),
    new Barrier(gap*3.5 - 60, y, 100, 26, 12),
  ];
}




function spawnClassicWave(level){
  enemies = []; ebullets = []; bullets = []; barriers = makeBarriers();
  const baseCount = 8 + Math.floor(level*0.6);
  const rows = 3 + Math.min(3, Math.floor(level/10));
  const speed = 0.6 + Math.min(1.5, level*0.02);
  const hp = 1 + Math.floor(level*0.1);
  wave = level;
  UI.waveLabel.textContent = `Wave ${wave}`;




  if(level === 100){
    const titan = new Enemy(CANVAS.width/2-50, 60, 160, 1.5, 'titan');
    titan.maxHp = titan.hp; enemies.push(titan);
  } else if(isMajorBossWave(level)){
    const boss = new Enemy(CANVAS.width/2-40, 60, 80 + level*1.2, 1.2, 'major');
    boss.maxHp = boss.hp; enemies.push(boss);
  } else if(isMiniBossWave(level)){
    const mb = new Enemy(CANVAS.width/2-30, 60, 30 + level*0.9, 2.4, 'miniboss');
    mb.maxHp = mb.hp; 
    enemies.push(mb);
} else {
    for(let r=0;r<rows;r++){
      for(let c=0;c<Math.min(10, Math.ceil(baseCount/rows)); c++){
        let scaledHp = Math.max(hp, 15); // 👈 enemies always have at least 100 hp
        const e = new Enemy(60 + c*70, 70 + r*48, scaledHp, speed, 'normal');
        e.maxHp = scaledHp; 
        enemies.push(e);
      }
    }
}


  waveActive = true;
}




function spawnEndlessWave(){
  enemies = []; ebullets = []; bullets = [];
  if(barriers.length === 0) barriers = makeBarriers();
  const lvl = wave;
  const count = 10 + Math.floor(lvl*0.7);
  const hp = 25 + Math.floor(lvl*2.5);
  const speed = 0.6 + Math.min(2, lvl*0.025);
  UI.waveLabel.textContent = `Endless Wave ${wave}`;
  if(lvl % 25 === 0){
    const boss = new Enemy(CANVAS.width/2-40, 60, 80 + lvl*1.5, 1.2, 'major');
    boss.maxHp = boss.hp; enemies.push(boss);
  } else if ([5,10,15,20].includes(lvl%25)){
    const mb = new Enemy(CANVAS.width/2-30, 60, 30 + lvl*1.0, 2.4, 'miniboss');
    mb.maxHp = mb.hp; enemies.push(mb);
  } else {
    for(let i=0;i<count;i++){
      const e = new Enemy(40 + (i%10)*70, 60 + Math.floor(i/10)*48, hp, speed, 'normal');
      e.maxHp = hp; enemies.push(e);
    }
  }
  waveActive = true;
}




// ---------- Collision helpers ----------
function rectsOverlap(a,b){ return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }
function circleRectHit(cx, cy, r, rx, ry, rw, rh){
  const tx = Math.max(rx, Math.min(cx, rx+rw));
  const ty = Math.max(ry, Math.min(cy, ry+rh));
  const dx = cx - tx, dy = cy - ty;
  return (dx*dx + dy*dy) <= r*r;
}




// ---------- Game start/stop ----------
function startGame(mode, level){
  currentMode = mode;
  currentLevel = level;
  player = new Player();
  bullets = []; enemies = []; ebullets = []; barriers = [];
  wave = (mode === MODES.CLASSIC ? level : 1);
  if(mode === MODES.CLASSIC) spawnClassicWave(level);
  else spawnEndlessWave();
  updateHUD();
  showPanel('game');
  running = true;
  lastTime = performance.now();
  rafId = requestAnimationFrame(loop);
}




function endClassicWaveSuccess(level){
  // Rewards
  const bonus = 5 + Math.floor(level/3);
  addDF(bonus);
  // achievements
  if(level === 1) tryAchieve('rookie');
  if(level >= 50) tryAchieve('waveConq');
  if(isMiniBossWave(level)) tryAchieve('bossSlayer');
  if(isMajorBossWave(level)) tryAchieve('majorThreat');
  if(level === 100) tryAchieve('titan');
  SAVE.classicCleared[level] = true;
  save();
  checkCollector();
  toast(`Wave ${level} cleared! +${bonus} DF`);
  quitToMenu();
}




function endEndlessWaveSuccess(){
  if(wave >= 20) tryAchieve('endlessSurv');
  if(wave > (SAVE.best.endlessWaves||0)){ SAVE.best.endlessWaves = wave; save(); }
  checkCollector();
}




function gameOver(){
  toast('Game Over');
  quitToMenu();
}




function quitToMenu(){
  running = false;
  if(rafId) cancelAnimationFrame(rafId);
  rafId = null;
  showPanel('menu');
  UI.panels.modeSelect.classList.remove('hidden');
}




// ---------- Loop ----------
function loop(now){
  const dt = now - lastTime; lastTime = now;




  // Input
  let dx=0;
  if(keys['ArrowLeft'] || keys['KeyA']) dx -= 1;
  if(keys['ArrowRight'] || keys['KeyD']) dx += 1;
  if(player) player.move(dx);




  if(player && keys['ArrowUp'] && player.canFire(now)){
    bullets.push(...player.fire(now));
}




  // Update
  CTX.clearRect(0,0,CANVAS.width,CANVAS.height);




  // Background stars
  CTX.save(); CTX.globalAlpha = 0.15; CTX.fillStyle = '#9ecbff';
  for(let i=0;i<40;i++){ CTX.fillRect((i*97 % 800), (now/20 + i*37)%600, 2, 2); }
  CTX.restore();




  // Barriers
  barriers.forEach(b=>b.draw(CTX));




  // Enemies
  enemies.forEach(e=>{
    e.update(dt);
    e.tryFire(now, ebullets);
    e.draw(CTX);
    // bottom touch => player hit
    if(e.y + e.h >= CANVAS.height - 80){
      enemiesToRemove.add(e);
      if(player.takeDamage(1)) return gameOver();
    }
  });




  // Player
  player.tickShield(now);
  player.draw(CTX);




  // Bullets
  bullets.forEach(b=>{ b.update(); b.draw(CTX); });
  ebullets.forEach(b=>{ b.update(); b.draw(CTX); });


 // Collisions: player bullets -> enemies
const enemiesToRemove = new Set();
const bulletsToRemove = new Set();
  bullets.forEach((b, bi)=>{
    enemies.forEach((e)=>{
      if(circleRectHit(b.x,b.y,b.r, e.x,e.y,e.w,e.h)){
        e.hp -= b.damage;
        bulletsToRemove.add(b);
        if(e.hp <= 0){
          enemiesToRemove.add(e);
          // DF reward
          const type = e.type;
          if(type==='titan') addDF(REWARD.titan);
          else if(type==='major') addDF(REWARD.major);
          else if(type==='miniboss') addDF(REWARD.miniboss);
          else addDF(REWARD.normal);




          // boss achievements
          if(type==='miniboss') tryAchieve('bossSlayer');
          if(type==='major') tryAchieve('majorThreat');
          if(type==='titan') tryAchieve('titan');
        }
      }
    });
    // bullets hit barrier
    barriers.forEach(br=>{
      if(circleRectHit(b.x,b.y,b.r, br.x,br.y,br.w,br.h)){
        bulletsToRemove.add(b);
        if(br.hit()){
          const idx = barriers.indexOf(br);
          if(idx>=0) barriers.splice(idx,1);
        }
      }
    });
  });




  // Collisions: enemy bullets -> player or barriers
  const ebulletsToRemove = new Set();
  ebullets.forEach(eb=>{
    if(circleRectHit(eb.x,eb.y,eb.r, player.x,player.y,player.w,player.h)){
      ebulletsToRemove.add(eb);
      if(player.takeDamage(1)) return gameOver();
    } else {
      // hit barriers
      barriers.forEach(br=>{
        if(circleRectHit(eb.x,eb.y,eb.r, br.x,br.y,br.w,br.h)){
          ebulletsToRemove.add(eb);
          if(br.hit()){
            const idx = barriers.indexOf(br);
            if(idx>=0) barriers.splice(idx,1);
          }
        }
      });
    }
  });




  // Remove flagged
  bullets = bullets.filter(b=> !bulletsToRemove.has(b) && !b.off());
  enemies = enemies.filter(e=> !enemiesToRemove.has(e));
  ebullets = ebullets.filter(b=> !ebulletsToRemove.has(b) && !b.off());




  // HUD refresh
  updateHUD();




    // Wave clear
  if(enemies.length === 0 && waveActive){
    waveActive = false;
    if(currentMode === MODES.CLASSIC){
      endClassicWaveSuccess(wave);
      return; // Classic ends, quit to menu
    } else if(currentMode === MODES.ENDLESS){
      endEndlessWaveSuccess();
      wave++; // increase wave for endless
      spawnEndlessWave();
    }
  }


  if(running) rafId = requestAnimationFrame(loop);
}




// ---------- Build UI initially ----------
function init(){
  refreshSkinOwnershipFromSave();
  updateUpgradeButtons();
  buildSkins();
  buildAchievements();
  updateHUD();
  showPanel('menu');
}
init();




// ---------- Utility: small dev key to simulate "Challenge Accepted" ----------
window.addEventListener('keydown', (e)=>{
  if(e.code === 'KeyC' && e.shiftKey){ // SHIFT+C to unlock challenge skin for testing
    tryAchieve('challenge');
  }
});