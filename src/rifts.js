// A gate is consumed on entry. Keep a single suspended floor, sharing the
// hero and the run clock so damage, loot and experience always carry over.
const Rifts = {
  trials:{
    2:{name:'Ember',reward:'Dashes cut through foes',hp:68,atk:9,def:1,
      waves:[['rat','rat'],['skeleton','goblin'],['knight']]},
    6:{name:'Echo',reward:'Finishers recharge Skill',hp:185,atk:17,def:5,
      waves:[['orc','wraith'],['lich','skeleton','spider'],['knight']]},
    9:{name:'Aegis',reward:'Block a hit every 12s',hp:315,atk:24,def:8,
      waves:[['vampire','lich','orc'],['dragon','demon','wraith'],['knight']]}
  },

  place({map,startX,startY,items},floor) {
    if(!Rifts.trials[floor]) return null;
    const sites=[[0,-2],[-2,0],[2,0],[0,2],[-1,-1],[1,-1],[-1,1],[1,1]]
      .map(([dx,dy])=>({x:startX+dx,y:startY+dy}))
      .filter(a=>map[a.y]?.[a.x]===T.FLOOR && Dungeon.clearPath(map,{x:startX,y:startY},a));
    return sites.find(a=>!items.some(it=>it.x===a.x && it.y===a.y)) || sites[0] || null;
  },

  near(gs) {
    return !!gs.gate && Combat.distance(gs.player,gs.gate)<=2.65 &&
      Dungeon.clearPath(gs.map,gs.player,gs.gate);
  },

  enter(gs) {
    if(gs.scene!=='dungeon' || !Rifts.near(gs) || gs.trial) return;
    const {rooms,items,enemies,shots,pin,shrine,player:p}=gs;
    // Typed rows would otherwise serialize as objects with numeric keys.
    const rows=grid=>grid.map(row=>Array.from(row));
    const home={rooms,items,enemies,shots,pin,shrine,map:rows(gs.map),revealed:rows(gs.revealed)};
    gs.trial={home,origin:{x:p.x,y:p.y},wave:0};
    const map=Array.from({length:Dungeon.MAP_H},(_,y)=>Array.from({length:Dungeon.MAP_W},
      (_,x)=>Math.hypot(x-25,y-25)<=5.25?T.FLOOR:T.WALL));
    const revealed=map.map(row=>row.map(()=>0));
    Object.assign(gs,{map,revealed,rooms:[],items:[],enemies:[],shots:[],gate:null,pin:null,shrine:null});
    Object.assign(p,{x:25,y:25,dash:0,swing:0});
    Game.ready(true);
    Rifts.queue(gs);
    Sound.play('stairs');
    Game.saveGame();
  },

  queue(gs) {
    const trial=gs.trial;
    const wave=Rifts.trials[gs.floor].waves[trial.wave++];
    trial.delay=1.2;
    const start=Math.atan2(25-gs.player.y,25-gs.player.x);
    trial.spawns=wave.map((sprite,i)=>{
      const a=start+i*2*Math.PI/wave.length;
      return {sprite,x:25+Math.round(Math.cos(a)*3.5),y:25+Math.round(Math.sin(a)*3.5)};
    });
  },

  tick(gs,dt) {
    const trial=gs.trial;
    if(gs.enemies.length) return;
    if(!trial.spawns) {
      // Don't erase hostile shots as soon as a caster dies.
      if(gs.shots.length) return;
      if(trial.wave===3) { Rifts.leave(gs,true); return; }
      Rifts.queue(gs);
    }
    if((trial.delay-=dt)>0) return;
    const spec=Rifts.trials[gs.floor];
    for(const spot of trial.spawns) {
      const knight=spot.sprite==='knight';
      const data=knight?{name:'Rift Knight',hp:spec.hp,atk:spec.atk,def:spec.def,
        xp:gs.floor*5,isBoss:true,pattern:0}:ENEMIES_DATA.find(e=>e.sprite===spot.sprite);
      const e={...data,...spot,id:'rift_'+spot.sprite+'_'+gs.enemies.length,
        maxHp:data.hp,alive:true,spotted:true,recovery:0.46};
      if(gs.run.veteran) { e.haste=1.2; e.atk=Math.ceil(e.atk*1.25); }
      // A player can run onto a warning. Avoid trapping them in a spawn.
      if(Combat.distance(e,gs.player)<0.8) {
        e.x=25+(e.x-25)*0.55;
        e.y=25+(e.y-25)*0.55;
      }
      gs.enemies.push(e);
      Combat.fx(gs,e,'sparks','#dba4ff',1.15);
    }
    trial.spawns=null;
    Sound.play(trial.wave===3?'boss_appear':'combat_start');
  },

  // Telegraph the exact same lanes and radii used by Combat.strike.
  prepare(e,p) {
    const angle=Math.atan2(p.y-e.y,p.x-e.x);
    const duration=(e.inPhase2?0.67:0.85)/(e.haste||1);
    const w=e.windup={x:e.x,y:e.y,dmgMult:1.1,angle,duration,time:duration};
    switch(e.pattern++%3) {
      case 0:
        w.name='Void charge';
        w.length=Math.min(4.7,Combat.distance(e,p)+1.25);
        w.radius=0.65;
        break;
      case 1: {
        w.name='Shard storm';
        const count=e.inPhase2?7:5;
        w.angles=Array.from({length:count},(_,i)=>angle+(i-(count-1)/2)*0.46);
        break;
      }
      case 2:
        w.name='Rift fracture';
        w.x=p.x; w.y=p.y; w.radius=e.inPhase2?1.84:1.32; w.dmgMult=1.4;
        break;
    }
  },

  leave(gs,won) {
    if(!gs.trial) return;
    const p=gs.player, {home,origin}=gs.trial;
    // Carry items dropped in the arena back to the arrival tile.
    for(const item of gs.items) if(!item.picked)
      home.items.push({...item,x:Math.round(origin.x),y:Math.round(origin.y)});
    Object.assign(gs,home,{trial:null,gate:null});
    Object.assign(p,origin,{dash:0,swing:0,invulnerable:0.85});
    Game.ready(true);
    if(won) {
      p.relics.push(gs.floor);
      const spec=Rifts.trials[gs.floor];
      Combat.fx(gs,p,'ring','#cf8aff',2.7,0.6);
      UI.notify(gs,spec.name+'  ·  '+spec.reward,4);
      Sound.play('level_up');
    } else UI.notify(gs,'Rift closed  ·  Reward forfeited');
    Game.saveGame();
  },

  dash(gs) {
    const p=gs.player;
    if(!p.relics.includes(2)) return;
    for(const e of Combat.nearby(gs,0.85)) {
      if(e.lastCut===p.dashId) continue;
      e.lastCut=p.dashId;
      Combat.fx(gs,e,'sparks','#ffa273',0.8,0.2);
      Combat.damageEnemy(gs,e,Math.ceil(Player.getEffectiveAtk(p)*0.65),'#ffc884');
    }
  }
};
