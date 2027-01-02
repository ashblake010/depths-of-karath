// Run with node --test tests/realtime.test.cjs. Use the browser scripts directly.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function arena(classId='warrior') {
  const storage=new Map();
  const context=vm.createContext({
    Renderer:{loaded:1,total:1},console,innerWidth:390,innerHeight:844,
    localStorage:{
      getItem:key=>storage.get(key), setItem:(key,val)=>storage.set(key,val),
      removeItem:key=>storage.delete(key),
    },
  });
  const scripts=['data/classes','data/items','data/enemies','data/bosses',
    'src/sound','src/player','src/dungeon','src/hunts','src/combat','src/ui','src/game'];
  for(const file of scripts) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'),context);
  }
  const api=vm.runInContext('({Game,UI,Combat,Dungeon,Hunts,Player,ENEMIES_DATA,BOSSES_DATA,ITEMS_DATA})',context);
  const {Game,UI,Player}=api;
  UI.sync=()=>{};
  UI.knob={style:{}};
  UI.overlay={style:{}};
  Game.canvas={style:{}};
  const grid=val=>Array.from({length:50},()=>Array(50).fill(val));
  const p=Player.create(classId);
  p.x=p.y=10;
  const gs=Game.gs={player:p,scene:'dungeon',ui:{},floor:1,meta:{totalKills:0},
    time:0,autosave:0,map:grid(1),revealed:grid(0),enemies:[],items:[]};
  Game.ready();
  function enemy(dx,dy,sprite='goblin') {
    const data=[...api.ENEMIES_DATA,...api.BOSSES_DATA].find(e=>e.sprite===sprite);
    const e={...data,maxHp:data.hp,isBoss:!!data.skills,x:p.x+dx,y:p.y+dy,alive:true};
    gs.enemies.push(e);
    return e;
  }
  function frames(n) {
    for(let i=0;i<n && gs.scene==='dungeon';i++) Game.step(gs,1/60);
  }
  return {...api,gs,p,enemy,frames,storage};
}

test('idle player is pursued and struck, without an input event',()=>{
  const {enemy,p,frames,gs}=arena();
  const e=enemy(3,0);
  frames(30);
  assert.ok(e.x<13);
  frames(64);
  assert.ok(p.hp<p.maxHp);
  assert.equal(gs.scene,'dungeon');
});

test('simultaneous held attack and movement kill once without a level-up interruption',()=>{
  const {enemy,gs,UI,p,frames}=arena();
  p.xp=25;
  enemy(1,0,'rat');
  UI.keys.add('attack');
  UI.keys.add('right');
  frames(60);
  assert.equal(gs.meta.totalKills,1);
  assert.equal(p.pendingPoints,3);
  assert.ok(p.x>11);
  assert.equal(gs.scene,'dungeon');
  UI.reset();
  const x=p.x;
  frames(10);
  assert.equal(p.x,x);
});

test('dash escapes a committed strike and stops before a solid wall',()=>{
  const {enemy,Game,UI,gs,frames,p}=arena();
  const e=enemy(-1,0);
  gs.map[10][12]=2;
  frames(2);
  assert.equal(e.windup.x,10);
  UI.keys.add('right');
  Game.handleInput('dash');
  frames(36);
  assert.ok(p.x>11 && p.x<11.25);
  assert.equal(p.hp,p.maxHp);
  assert.ok(p.dashCd>0);
});

test('wall blocks sight, basic attacks and area damage',()=>{
  const {enemy,gs,p,Game,frames}=arena('mage');
  const e=enemy(2,0);
  gs.map[10][11]=2;
  Game.handleInput('skill');
  Game.handleInput('attack');
  frames(60);
  assert.equal(p.skillCd,0);
  assert.equal(e.hp,e.maxHp);
  assert.equal(e.x,12);
});

test('each class has a timed skill, cooldown expires without attacking',()=>{
  for(const key of ['warrior','mage','rogue']) {
    const {enemy,Game,frames,p,gs}=arena(key);
    const e=enemy(1,0);
    frames(1);
    Game.handleInput('skill');
    assert.ok(p.skillCd>0);
    if(key==='warrior') { frames(34); assert.equal(p.hp,p.maxHp); }
    if(key==='rogue') { assert.ok(e.stun && p.critNext); assert.equal(e.windup,null); }
    if(key==='mage') assert.equal(e.alive,false);
    gs.enemies=[];
    frames(361);
    assert.equal(p.skillCd,0);
  }
});

test('bag pauses an attack and resume restores the exact cooldown and position',()=>{
  const {enemy,Game,p,gs,frames,UI}=arena();
  const e=enemy(1,0);
  frames(3);
  const remaining=e.windup.time;
  UI.keys.add('attack');
  Game.pause();
  frames(180);
  assert.equal(e.windup.time,remaining);
  assert.equal(UI.keys.size,0);
  p.hp=4;
  Game.loadGame();
  assert.equal(gs.player.hp,85);
  assert.equal(gs.enemies[0].windup.time,remaining);
  frames(30);
  assert.ok(gs.player.hp<85);
});

test('legacy saves transfer statuses and allocated health survives equipment changes',()=>{
  const {Game,Player,storage,gs,frames,ITEMS_DATA}=arena();
  Game.saveGame();
  const save=JSON.parse(storage.get('dok_save'));
  delete save.version;
  delete save.player.bonusHp;
  save.player.statusEffects={poison:{turns:2}};
  save.player.tempBuffs={atk:5,def:0,atkTurns:2,defTurns:0};
  storage.set('dok_save',JSON.stringify(save));
  Game.loadGame();
  frames(125);
  const p=gs.player;
  assert.equal(p.hp,77);
  assert.equal(p.statusEffects.poison,undefined);
  p.pendingPoints=1;
  Player.allocPoint(p,'hp');
  p.inventory.push(ITEMS_DATA[0]);
  Player.equip(p,p.inventory[0]);
  assert.equal(p.maxHp,95);
  frames(125);
  assert.equal(p.tempBuffs.atk,0);
});

test('bomb and smoke are consumed once, damage over time awards XP once',()=>{
  const {enemy,Combat,gs,p,frames,ITEMS_DATA}=arena();
  const e=enemy(1,0,'orc');
  function use(effect) {
    const item=ITEMS_DATA.find(it=>it.effect===effect);
    p.inventory.push(item);
    Combat.useItem(gs,item);
    assert.equal(p.inventory.length,0);
  }
  use('flee');
  assert.ok(e.stun);
  use('bomb_30');
  assert.equal(e.hp,5);
  Combat.afflict(e,'burn');
  frames(130);
  assert.equal(p.xp,25);
  assert.equal(gs.meta.totalKills,1);
});

test('boss guards stairs, changes phase, then allows descent or victory',()=>{
  for(const floor of [5,10]) {
    const {gs,p,enemy,frames,Combat,storage,Game}=arena();
    gs.floor=floor;
    gs.map[10][10]=3;
    const e=enemy(1,0,floor===5?'colossus':'karath');
    Game.saveGame();
    frames(1);
    assert.equal(gs.floor,floor);
    assert.equal(gs.scene,'dungeon');
    assert.notEqual(e.windup.name,'Dark Nova');
    Combat.damageEnemy(gs,e,e.hp/2);
    assert.ok(e.inPhase2);
    Combat.damageEnemy(gs,e,e.hp);
    frames(1);
    if(floor===5) {
      assert.equal(gs.floor,6);
      assert.ok(gs.revealed[p.y][p.x]);
    } else {
      assert.equal(gs.scene,'victory');
      assert.equal(storage.has('dok_save'),false);
    }
  }
});

test('death clears save and a later pagehide cannot resurrect it',()=>{
  const {gs,p,enemy,frames,Game,storage}=arena();
  p.hp=1;
  enemy(1,0);
  Game.saveGame();
  frames(45);
  Game.saveGame();
  assert.equal(gs.scene,'gameOver');
  assert.equal(storage.has('dok_save'),false);
});

test('drop frees a slot in a full bag, and map pauses and resumes cleanly',()=>{
  const {Game,ITEMS_DATA,p,gs,frames}=arena();
  p.inventory=Array(15).fill(ITEMS_DATA[0]);
  Game.pause();
  Game.handleTap(33,166);
  Game.handleTap(264,816);
  assert.equal(p.inventory.length,14);
  assert.equal(gs.items[0].picked,false);
  Game.resume();
  Game.handleInput('map');
  frames(60);
  assert.equal(gs.time,0);
  Game.handleInput('map');
  assert.equal(gs.scene,'dungeon');
});

test('pursuit finds a path around a blind corner',()=>{
  const {gs,enemy,Dungeon,frames,p}=arena();
  const e=enemy(4,0);
  e.spotted=true;
  for(let y=9;y<12;y++) gs.map[y][12]=2;
  gs.tileX=null;
  Dungeon.explore(gs);
  frames(330);
  assert.ok(p.hp<p.maxHp);
});

test('holding attack never wastes a cooldown, a short tap buffers across recovery',()=>{
  const {enemy,UI,p,frames,Game}=arena();
  UI.keys.add('attack');
  frames(16);
  assert.equal(p.attackCd,0);
  const e=enemy(1,0);
  frames(1);
  assert.ok(e.hp<e.maxHp);
  UI.keys.clear();
  frames(22);
  Game.handleInput('attack');
  frames(8);
  assert.equal(e.hp,0);
  assert.equal(p.chain,2);
  frames(90);
  assert.equal(p.chain,0);
});

test('Warrior finisher sweeps behind, once, and cannot pass through walls',()=>{
  const {enemy,p,Combat,gs}=arena();
  const front=enemy(0.8,0),back=enemy(-1,0);
  const hidden=enemy(0,1.6);
  gs.map[11][10]=2;
  p.chain=2;
  Combat.attack(gs);
  assert.ok(front.hp<front.maxHp && back.hp<back.maxHp);
  assert.equal(hidden.hp,hidden.maxHp);
  assert.equal(p.chain,0);
});

test('Rogue finisher pierces armor, Mage finisher jumps to two other foes at most',()=>{
  const rogue=arena('rogue');
  const golem=rogue.enemy(1,0,'golem');
  rogue.p.chain=2;
  rogue.Combat.attack(rogue.gs);
  assert.ok(golem.maxHp-golem.hp>rogue.p.atk-golem.def);
  const mage=arena('mage');
  mage.p.chain=2;
  const foes=[1,2,3,4].map(x=>mage.enemy(x,0));
  mage.Combat.attack(mage.gs);
  assert.equal(foes.filter(e=>e.hp<e.maxHp).length,3);
});

test('only late dashes through a threatened location prepare a finisher',()=>{
  for(const [wait,chain] of [[2,0],[19,2]]) {
    const {enemy,Game,p,frames}=arena();
    enemy(-1,0);
    frames(wait);
    Game.handleInput('dash');
    assert.equal(p.chain,chain);
    frames(35);
    assert.equal(p.hp,p.maxHp);
  }
});

test('Lich fires a traveling shot that can be sidestepped or blocked by terrain',()=>{
  for(const choice of ['stand','wall','dodge']) {
    const {enemy,p,frames,gs,UI}=arena();
    enemy(4,0,'lich');
    frames(45);
    assert.equal(gs.shots.length,1);
    assert.equal(p.hp,p.maxHp);
    if(choice==='wall') gs.map[10][12]=2;
    if(choice==='dodge') UI.keys.add('up');
    frames(60);
    assert.equal(p.hp<p.maxHp,choice==='stand');
    if(choice==='stand') assert.ok(p.statusEffects.curse);
    if(choice==='wall') assert.equal(gs.shots.length,0);
  }
});

test('Bone Volley splits, freezes on pause, survives reload and clears on descent',()=>{
  const {enemy,Game,gs,frames}=arena();
  const e=enemy(3,0,'colossus');
  e.skills=e.skills.filter(s=>s.name==='Bone Volley');
  frames(52);
  assert.equal(gs.shots.length,3);
  assert.equal(new Set(gs.shots.map(s=>s.vy)).size,3);
  const saved=JSON.stringify(gs.shots);
  Game.pause();
  frames(70);
  assert.equal(JSON.stringify(gs.shots),saved);
  gs.shots=[];
  Game.loadGame();
  assert.equal(JSON.stringify(gs.shots),saved);
  Game.enterFloor(6);
  assert.equal(gs.shots.length,0);
});

test('Karath opens phase two with Dark Nova, with a safe center and dangerous outer ring',()=>{
  for(const range of [0.9,2]) {
    const {enemy,p,gs,Combat,frames}=arena();
    const e=enemy(range,0,'karath');
    Combat.damageEnemy(gs,e,e.maxHp/2);
    frames(1);
    assert.equal(e.windup.name,'Dark Nova');
    assert.ok(e.windup.inner>0);
    frames(66);
    assert.equal(p.hp<p.maxHp,range>1.18);
  }
});

test('a charging orc commits to its lane and a sidestep avoids damage',()=>{
  for(const move of [true,false]) {
    const {enemy,p,UI,frames}=arena();
    const e=enemy(3,0,'orc');
    frames(10);
    assert.ok(e.windup.length>0);
    if(move) UI.keys.add('up');
    frames(52);
    assert.ok(e.x<11);
    assert.equal(p.hp===p.maxHp,move);
  }
});

test('boss floors reserve space to maneuver away from spawn',()=>{
  const {Dungeon}=arena();
  for(const floor of [5,10]) {
    for(let i=0;i<12;i++) {
      const {bossRoom:r,startX,startY,enemies}=Dungeon.generate(floor);
      assert.equal(enemies.filter(e=>e.isBoss).length,1);
      assert.ok(r.w>=9 && r.h>=9);
      assert.ok(Math.hypot(r.cx-startX,r.cy-startY)>=21);
    }
  }
});

test('the curse after Dark Nova stays where it appeared and permits a sidestep',()=>{
  for(const move of [false,true]) {
    const {enemy,p,UI,frames}=arena();
    const e=enemy(1,0,'karath');
    e.novaResolved=true;
    e.recovery=2;
    frames(1);
    assert.equal(e.mark.x,p.x);
    if(move) UI.keys.add('up');
    frames(55);
    assert.equal(e.mark,null);
    assert.equal(p.hp<p.maxHp,!move);
    assert.equal(!!p.statusEffects.curse,!move);
  }
});

test('seeded controller can take each class from spawn through both bosses to victory',()=>{
  const {simulate}=require('./run-simulation.cjs');
  for(const key of ['warrior','rogue','mage']) {
    const result=simulate(key,1,true);
    assert.equal(result.scene,'victory',key);
    assert.ok(result.kills>=2 && result.dodges>0);
  }
});

test('quick heal takes the smallest sufficient potion and keeps all items at full HP',()=>{
  const {Game,ITEMS_DATA,UI,p,gs}=arena();
  const potion=id=>({...ITEMS_DATA.find(i=>i.id===id)});
  p.inventory=[potion('c03'),potion('c01'),potion('c02')];
  Game.handleInput('heal');
  assert.equal(p.inventory.length,3);
  UI.keys.add('right');
  UI.keys.add('attack');
  p.hp-=30;
  Game.handleInput('heal');
  assert.equal(p.hp,p.maxHp);
  assert.deepEqual(p.inventory.map(it=>it.id),['c03','c01']);
  assert.equal(gs.scene,'dungeon');
  assert.ok(UI.keys.has('right') && UI.keys.has('attack'));
  p.hp-=10;
  Game.handleInput('heal');
  assert.equal(p.inventory[0].id,'c03');
  p.hp=1;
  Game.handleInput('heal');
  assert.equal(p.hp,p.maxHp);
  assert.equal(p.inventory.length,0);
});

test('a dropped item stays on the ground over save and exit',()=>{
  const {Game,ITEMS_DATA,p,gs}=arena();
  p.inventory.push({...ITEMS_DATA[0]});
  Game.pause();
  Game.handleTap(30,166);
  Game.handleTap(264,816);
  Game.handleTap(342,20);
  assert.equal(gs.scene,'title');
  Game.loadGame();
  assert.equal(gs.player.inventory.length,0);
  assert.equal(gs.items[0].picked,false);
});

test('visibility stops at the first wall and remembers earlier passages',()=>{
  const {Dungeon,gs,p}=arena();
  gs.revealed.forEach(row=>row.fill(0));
  gs.map[10][11]=2;
  gs.map[11][10]=2;
  gs.tileX=null;
  Dungeon.explore(gs);
  assert.equal(gs.revealed[10][11],1);
  assert.equal(gs.revealed[10][12],0);
  assert.equal(gs.revealed[11][11],0);
  p.x=15;
  Dungeon.explore(gs);
  assert.equal(gs.revealed[10][9],1);
  assert.equal(gs.visible[509],0);
});

test('pins follow known tiles, bypass stairs, and clear on arrival',()=>{
  const {Dungeon,gs,p}=arena();
  gs.map[10][11]=3;
  assert.equal(Dungeon.pinAt(gs,13,10),true);
  assert.equal(gs.route.length,5);
  assert.ok(gs.route.every(a=>gs.map[a.y][a.x]===1 && gs.revealed[a.y][a.x]));
  assert.equal(Dungeon.pinAt(gs,35,35),false);
  assert.equal(gs.pin.x,13);
  p.x=13;
  Dungeon.explore(gs);
  assert.equal(gs.pin,null);
  assert.equal(gs.route.length,0);
  assert.ok(Dungeon.pinAt(gs,11,10));
  assert.equal(gs.route.at(-1).x,11);
});

test('guards patrol outside sight and abandon the route on pursuit',()=>{
  const {enemy,p,frames}=arena();
  const e=enemy(8,0);
  e.patrol={x:17,y:9,w:2,h:2,corner:0,rest:0};
  frames(45);
  assert.ok(e.x<18 && e.y<10);
  assert.equal(e.spotted,undefined);
  p.x=14;
  frames(2);
  assert.equal(e.spotted,true);
  assert.equal(e.patrol,null);
});

test('a Warden grants one rank per shrine, even when the kill gives a level',()=>{
  const {gs,p,Game,Combat,Hunts}=arena();
  p.xp=29;
  for(const [i,floor] of [1,4,7].entries()) {
    Game.enterFloor(floor);
    const guard=gs.enemies.find(e=>e.isWarden);
    assert.ok(guard);
    Combat.damageEnemy(gs,guard,guard.hp);
    Hunts.reward(gs);
    assert.equal(p.wispRank,i+1);
    assert.equal(gs.shrine.cleared,true);
  }
  Game.enterFloor(10);
  assert.equal(gs.shrine,null);
  assert.equal(p.wispRank,3);
  assert.ok(p.pendingPoints);
});

test('a hunt never locks the exit and skipping one still permits a later rescue',()=>{
  const {Game,gs,p,frames,Combat}=arena();
  Game.enterFloor(1);
  assert.ok(gs.shrine);
  gs.map[p.y][p.x]=3;
  frames(1);
  assert.equal(gs.floor,2);
  assert.equal(p.wispRank,0);
  Game.enterFloor(4);
  const e=gs.enemies.find(e=>e.isWarden);
  Combat.damageEnemy(gs,e,e.hp);
  assert.equal(p.wispRank,1);
});

test('Wisp waits for player strikes, respects walls, and splits at rank three',()=>{
  const {gs,p,enemy,frames,Combat}=arena('mage');
  p.wispRank=3;
  const a=enemy(2,0,'golem'),b=enemy(3,0,'golem'),c=enemy(4,0,'golem'),d=enemy(-2,0,'golem');
  gs.map[10][9]=2;
  for(const e of gs.enemies) { e.spotted=true; e.stun=4; }
  frames(25);
  assert.ok(gs.enemies.every(e=>e.hp===e.maxHp));
  Combat.attack(gs);
  assert.ok(a.hp<b.hp && b.hp===c.hp && b.hp<b.maxHp);
  assert.equal(d.hp,d.maxHp);
  const hp=b.hp;
  frames(35);
  Combat.attack(gs);
  assert.equal(b.hp,hp);
});

test('Wisp rank two heals a perfect dodge, once and only up to max HP',()=>{
  const {p,enemy,frames,Game,gs}=arena();
  p.wispRank=2;
  p.hp-=3;
  enemy(-1,0);
  frames(19);
  Game.handleInput('dash');
  Game.handleInput('dash');
  assert.equal(p.hp,p.maxHp);
  assert.equal(gs.run.perfect,1);
});

test('Veteran state, Warden windup, elapsed time and pin survive save and exit',()=>{
  const {gs,Game,Dungeon,Hunts,frames}=arena();
  gs.ui.veteran=true;
  Game.selectClass('rogue');
  const w=gs.enemies.find(e=>e.isWarden);
  assert.ok(w.atk>Hunts.wardens[1].atk && w.haste>1);
  const p=gs.player;
  p.wispRank=1;
  p.x=w.x-1; p.y=w.y;
  frames(5);
  assert.ok(w.windup);
  assert.equal(Dungeon.pinAt(gs,w.x,w.y),true);
  const time=gs.time, windup=w.windup.time;
  Game.pause();
  Game.handleTap(340,23);
  assert.equal(gs.scene,'title');
  Game.loadGame();
  assert.equal(gs.run.veteran,true);
  assert.equal(gs.time,time);
  assert.equal(gs.player.wispRank,1);
  assert.equal(gs.pin.x,w.x);
  assert.equal(gs.route.length,1);
  assert.equal(gs.enemies.find(e=>e.isWarden).windup.time,windup);
});

test('failed save leaves the run paused and recoverable',()=>{
  const {Game,gs,storage}=arena();
  Game.pause();
  storage.set=()=>{throw Error('Quota');};
  Game.handleTap(340,24);
  assert.equal(gs.scene,'inventory');
  assert.ok(gs.ui.saveFailed);
  Game.resume();
  assert.equal(gs.scene,'dungeon');
});

test('each class can finish all three hunts in Veteran mode',()=>{
  const {simulate}=require('./run-simulation.cjs');
  for(const key of ['warrior','rogue','mage']) {
    const result=simulate(key,1,true,true,true);
    assert.equal(result.scene,'victory',key);
    assert.equal(result.wisp,3);
  }
});

test('tracking a distant Warden shows only known steps and leaves fog intact',()=>{
  const {gs,Dungeon,Hunts}=arena();
  gs.shrine={x:33,y:10,cleared:false};
  const before=JSON.stringify(gs.revealed);
  assert.ok(Dungeon.trackHunt(gs));
  assert.equal(gs.route.length,Dungeon.VISION);
  assert.ok(gs.route.every(point=>gs.revealed[point.y][point.x]));
  assert.equal(JSON.stringify(gs.revealed),before);
  Hunts.reward(gs);
  assert.equal(gs.pin,null);
  assert.equal(gs.route.length,0);
});

test('loading an older run does not record a partial time as a new best',()=>{
  const {gs,Game,storage}=arena();
  Game.saveGame();
  const save=JSON.parse(storage.get('dok_save'));
  save.version=4;
  delete save.run;
  delete save.time;
  delete save.player.wispRank;
  storage.set('dok_save',JSON.stringify(save));
  Game.loadGame();
  assert.equal(gs.player.wispRank,0);
  gs.meta.classicTime=177;
  Game.finish('victory');
  assert.equal(gs.meta.classicTime,177);
});
