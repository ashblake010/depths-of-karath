// Seeded controller for full runs. The pilot knows the layout but moves through
// normal input, with no position, equipment, damage or cooldown overrides.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const scripts = ['data/classes','data/enemies','data/items','data/bosses',
  'src/sound','src/player','src/dungeon','src/hunts','src/rifts','src/combat','src/ui','src/game'];
const source = scripts.map(file=>fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8')).join('\n');
const engine = new Function('Math','innerWidth','innerHeight','localStorage',
  source+'\nreturn {Game, Player, Combat, UI, Dungeon, Hunts, Rifts, T};');

function seeded(seed) {
  const math=Object.create(Math);
  math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  return engine(math,390,844,{setItem(){},removeItem(){}});
}

function checkLayouts(count) {
  const {Dungeon,Hunts,Rifts}=seeded(31);
  let shrines=0,bosses=0;
  for(let i=0;i<count;i++) {
    const floor=i%10+1;
    const d=Dungeon.generate(floor);
    const {bossRoom,map,startX,startY,enemies,items}=d;
    const costs=Dungeon.distances(map,startX,startY);
    const reachable=(x,y)=>costs[y*Dungeon.MAP_W+x]>=0;
    const gate=Rifts.place(d,floor);
    assert.equal(!!gate,!!Rifts.trials[floor]);
    if(gate) {
      assert.ok(reachable(gate.x,gate.y));
      assert.ok(Rifts.near({gate,map,player:{x:startX,y:startY}}));
      assert.ok(!items.some(item=>item.x===gate.x && item.y===gate.y));
    }
    const shrine=Hunts.place(d,floor);
    assert.equal(!!shrine,!!Hunts.wardens[floor],'Missing or unexpected shrine on layout '+i);
    if(shrine) shrines++;
    assert.ok(reachable(bossRoom.cx,bossRoom.cy),'Unreachable exit on layout '+i);
    const occupied=new Set();
    for(const e of enemies) {
      const pos=e.y*Dungeon.MAP_W+e.x;
      assert.ok(reachable(e.x,e.y) && !occupied.has(pos),'Invalid spawn on layout '+i);
      occupied.add(pos);
      if(e.isBoss) bosses++;
    }
    assert.equal(enemies.filter(e=>e.isBoss).length,floor%5===0?1:0);
    for(const it of items) assert.ok(reachable(it.x,it.y),'Unreachable loot on layout '+i);
  }
  console.log('PASS',count,'layouts,',shrines,'Warden shrines,',bosses,'bosses');
}

function simulate(classId,seed,dodge,hunt=false,veteran=false,rifts=false) {
  const {Game,Player,Combat,UI,Dungeon,T}=seeded(seed);
  UI.sync=()=>{};
  UI.overlay=UI.knob=Game.canvas={style:{}};
  const gs=Game.gs={ui:{veteran},meta:{runsPlayed:0,totalKills:0,bestFloor:0},autosave:0};
  Game.selectClass(classId);
  const p=gs.player;
  let floor=0, route, lastProgress=0, dodges=0, seeking=false;
  const advances=[];
  // Compute a route back from the stairs to each tile.
  function paths() {
    const w=Dungeon.MAP_W;
    const y=gs.map.findIndex(row=>row.includes(T.STAIRS));
    const stairs=y*w+gs.map[y].indexOf(T.STAIRS);
    const exit=seeking?gs.shrine.y*w+gs.shrine.x:stairs;
    const next=new Map([[exit,exit]]);
    const queue=[exit];
    for(const cell of queue) {
      for(const n of [cell-1,cell+1,cell+w,cell-w]) {
        if((seeking && n===stairs) || next.has(n) || !Dungeon.walkable(gs.map,n%w,Math.floor(n/w))) continue;
        next.set(n,cell);
        queue.push(n);
      }
    }
    return next;
  }
  const width=Dungeon.MAP_W;
  const point=cell=>({x:cell%width,y:Math.floor(cell/width)});
  function steer() {
    const cell=gs.tileY*width+gs.tileX;
    let dest=point(route.get(cell));
    if(!Dungeon.clearPath(gs.map,p,dest,0.26)) dest=point(cell);
    const dx=dest.x-p.x, dy=dest.y-p.y;
    const len=Math.max(0.08,Math.hypot(dx,dy));
    UI.stick={x:dx/len,y:dy/len};
  }
  while(gs.scene==='dungeon') {
    if(gs.floor!==floor) {
      floor=gs.floor;
      lastProgress=gs.time;
      seeking=!!(hunt && gs.shrine && !gs.shrine.cleared);
      route=paths();
      advances.push(floor);
      assert.ok(route.has(gs.tileY*width+gs.tileX),'Disconnected floor '+floor);
    }
    if(rifts && gs.gate) Game.handleInput('rift');
    if(seeking && gs.shrine.cleared) { seeking=false; route=paths(); }
    assert.ok(gs.time-lastProgress<90,'Pilot stuck on floor '+floor+' at '+[p.x,p.y]);
    while(p.pendingPoints) Player.allocPoint(p,p.pendingPoints%3===0?'hp':'atk');
    for(const item of [...p.inventory]) {
      if(item.type==='consumable') {
        if(p.hp<p.maxHp-20 && item.effect.startsWith('heal')) Combat.useItem(gs,item);
      } else if(!p.equipment[item.type] || (item.atk||0)>(p.equipment[item.type].atk||0)) {
        Player.equip(p,item);
      }
    }
    if(gs.trial) {
      const foe=Combat.nearby(gs,12)[0];
      if(!foe || Combat.distance(p,foe)<1) UI.stick=null;
      else {
        const distance=Combat.distance(p,foe);
        UI.stick={x:(foe.x-p.x)/distance,y:(foe.y-p.y)/distance};
      }
    } else steer();
    UI.keys.add('attack');
    const nearby=Combat.nearby(gs,3);
    if(!p.skillCd && nearby.some(e=>e.windup || classId==='mage' || classId==='rogue')) Game.handleInput('skill');
    if(dodge && !p.dashCd && !p.guard && nearby.some(e=>
      [e.windup,e.mark].some(w=>w && w.time<0.2 && Combat.inDanger(p,w)))) {
      Game.handleInput('dash');
      dodges++;
    }
    for(let i=0;i<3 && gs.floor===floor && gs.scene==='dungeon';i++) Game.step(gs,1/60);
    assert.ok(Dungeon.fits(gs.map,p.x,p.y));
    assert.ok(Number.isFinite(p.hp) && p.hp>=0 && p.hp<=p.maxHp);
  }
  if(gs.scene==='victory') assert.deepEqual(advances,[1,2,3,4,5,6,7,8,9,10]);
  return {classId,scene:gs.scene,floor,level:p.level,hp:p.hp,kills:gs.meta.totalKills,dodges,seconds:Math.round(gs.time),wisp:p.wispRank,relics:p.relics.length};
}

if(require.main===module && process.argv.includes('layouts')) {
  checkLayouts(Number(process.argv[2]||100));
} else if(require.main===module) {
  for(const classId of ['warrior','rogue','mage']) {
    for(let seed=1;seed<=Number(process.argv[2]||1);seed++) {
      const result=simulate(classId,seed,!process.argv.includes('no-dash'),process.argv.includes('hunt'),process.argv.includes('veteran'),process.argv.includes('rifts'));
      console.log(seed,...Object.values(result));
    }
  }
}
module.exports={simulate};
