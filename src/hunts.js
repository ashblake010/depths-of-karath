// Optional Warden hunts. The beacon stays at the shrine even if its guard
// pursues a player. Only the companion and its rank travel between floors.
const Hunts = {
  wardens: {
    1: { name:'Briar Fang', sprite:'goblin', hp:66, atk:9, def:1, xp:22 },
    4: { name:'The Pale Archer', sprite:'skeleton', hp:156, atk:14, def:4, xp:45 },
    7: { name:'Cinder Maw', sprite:'demon', hp:265, atk:21, def:7, xp:78 }
  },

  place(dungeon,floor) {
    const spec=Hunts.wardens[floor];
    if(!spec) return null;
    const {rooms,bossRoom,map,startX,startY,enemies}=dungeon;
    // Prefer a generous side room that can be visited before stepping on
    // the stairs. Avoid flooding an existing den with extra monsters.
    const costs=Dungeon.distances(map,startX,startY,true);
    let best=null, bestScore=-Infinity;
    for(const room of rooms) {
      if(room.type===ROOM_TYPE.START || room===bossRoom) continue;
      const steps=costs[room.cy*Dungeon.MAP_W+room.cx];
      if(steps<0) continue;
      const detour=Math.hypot(room.cx-bossRoom.cx,room.cy-bossRoom.cy);
      const score=Math.min(room.w,room.h)*4+Math.min(steps,18)+Math.min(detour,18);
      if(score>bestScore) { bestScore=score; best=room; }
    }
    if(!best) return null;
    const {cx:x,cy:y}=best;
    const inside=e=>e.x>=best.x && e.y>=best.y && e.x<best.x+best.w && e.y<best.y+best.h;
    for(let i=enemies.length-1;i>=0;i--) if(inside(enemies[i])) enemies.splice(i,1);
    const shrine={x,y,name:spec.name,cleared:false};
    enemies.push({...spec,id:'warden_'+floor,x,y,maxHp:spec.hp,alive:true,
      isWarden:true,spotted:false,pattern:0});
    return shrine;
  },

  // Stay near the shrine. Alternate a telegraphed fan with a close-range
  // pulse, with a wider fan on each subsequent hunt.
  updateWarden(gs,e,dt) {
    const home=gs.shrine;
    const p=gs.player;
    if(e.windup) {
      e.windup.time-=dt;
      if(e.windup.time<=0) {
        Combat.strike(gs,e);
        e.recovery=(gs.floor===1?1.1:0.8)/(e.haste||1);
      }
      return;
    }
    const d=Combat.distance(e,p);
    const sees=d<=5 && Dungeon.clearPath(gs.map,e,p);
    if(!e.spotted && sees && Combat.distance(home,p)<4.5) {
      e.spotted=true;
      UI.notify(gs,'Warden  ·  '+e.name);
      Sound.play('combat_start');
    }
    if(!e.spotted) return;
    if(Combat.distance(home,p)>7) e.spotted=false;
    if(!e.spotted || !sees || Combat.distance(home,e)>3.3) {
      const length=Combat.distance(e,home);
      if(length>0.08) Dungeon.move(gs,e,(home.x-e.x)*dt*2/length,(home.y-e.y)*dt*2/length);
      if(length<=0.08 && !sees) e.spotted=false;
      return;
    }
    if(e.recovery>0) {
      if(d>1.3 && Combat.distance(home,e)<3 && Dungeon.clearPath(gs.map,e,p,0.26))
        Dungeon.move(gs,e,(p.x-e.x)*dt*1.9*(e.haste||1)/d,(p.y-e.y)*dt*1.9*(e.haste||1)/d);
      return;
    }
    const fan=e.pattern++%2===0;
    const duration=(fan?0.85:0.72)/(e.haste||1);
    const angle=Math.atan2(p.y-e.y,p.x-e.x);
    const count=gs.floor===1?3:gs.floor===4?5:7;
    const angles=fan ? Array.from({length:count},(_,i)=>angle+(i-(count-1)/2)*0.4) : [];
    const center=fan || d<=2 ? e : p;
    e.windup={x:center.x,y:center.y,name:fan?'Shard volley':'Rupture',
      angles,duration,time:duration,radius:d<=2?2.05:1.15,dmgMult:fan?1:1.35};
  },

  reward(gs) {
    if(!gs.shrine || gs.shrine.cleared) return;
    gs.shrine.cleared=true;
    if(gs.pin?.hunt) { gs.pin=null; gs.route=[]; }
    const p=gs.player;
    p.wispRank=Math.min(3,(p.wispRank||0)+1);
    p.wispCd=0;
    Combat.fx(gs,p,'ring','#75ffe3',2.7,0.6);
    UI.notify(gs,['','Wisp freed  ·  Fires with you','Wisp II  ·  Perfect dodges heal',
      'Wisp III  ·  Bolts split'][p.wispRank],3.5);
    Sound.play('pickup');
  },

  // Keep the visual origin on the player's side of walls.
  companion(gs) {
    const p=gs.player;
    const angle=gs.time*1.9;
    const x=p.x+0.67*Math.cos(angle), y=p.y-0.46+0.24*Math.sin(angle);
    if(Dungeon.clearPath(gs.map,p,{x,y})) return {x,y};
    return {x:p.x,y:p.y-0.23};
  },

  assist(gs,original) {
    const p=gs.player;
    if(!p.wispRank || p.wispCd>0) return;
    const from=Hunts.companion(gs);
    const enemies=Combat.nearby(gs,4.6).filter(e=>e.spotted && Dungeon.clearPath(gs.map,from,e));
    if(!enemies.length) return;
    if(enemies.includes(original)) {
      enemies.splice(enemies.indexOf(original),1);
      enemies.unshift(original);
    }
    const damage=3+Math.floor(Player.getEffectiveAtk(p)*0.18);
    for(const e of enemies.slice(0,p.wispRank===3?3:1)) {
      Combat.bolt(gs,from,e,'#76ffe2');
      Combat.damageEnemy(gs,e,damage,'#76ffe2');
    }
    p.wispCd=1.75;
  }
};
