// All durations use simulation seconds. Timers stop when the dungeon is paused.
const Combat = {
  distance(a,b) { return Math.hypot(a.x-b.x,a.y-b.y); },

  nearby(gs,radius) {
    const p=gs.player;
    return gs.enemies.filter(e => e.alive && Combat.distance(p,e)<=radius &&
      Dungeon.clearPath(gs.map,p,e)).sort((a,b)=>Combat.distance(p,a)-Combat.distance(p,b));
  },

  fx(gs,origin,type,color,radius=0,duration=0.32,extra={}) {
    gs.effects.push({x:origin.x,y:origin.y,type,color,radius,duration,time:duration,...extra});
  },

  label(gs,actor,text,color) {
    Combat.fx(gs,actor,'label',color,0,0.64,{text});
  },

  damageEnemy(gs,e,damage,color='#ffe3ac') {
    if(!e.alive) return;
    e.hp=Math.max(0,e.hp-damage);
    e.flash=0.11;
    e.spotted=true;
    Combat.label(gs,e,'−'+damage,color);
    if(e.hp===0) {
      e.alive=false;
      gs.meta.totalKills++;
      Combat.fx(gs,e,'sparks','#ffb25d',0.92);
      Sound.play('enemy_death');
      const levels=Player.gainXP(gs.player,e.xp);
      if(levels.length) {
        Sound.play('level_up');
        UI.notify(gs,'Level '+gs.player.level+'  ·  Upgrade when ready');
      } else if(e.isBoss) UI.notify(gs,'Boss defeated  ·  Stairs unlocked');
      else UI.notify(gs,e.name+'  ·  +'+e.xp+' XP',1.1);
    } else if(e.isBoss && !e.inPhase2 && e.hp<=e.maxHp*0.5) {
      e.inPhase2=true;
      e.atk=Math.floor(e.atk*1.2);
      Sound.play('boss_appear');
      UI.notify(gs,e.name+'  ·  Phase II');
    }
  },

  attack(gs) {
    const p=gs.player, cls=CLASSES[p.classId];
    if(p.attackCd>0 || p.dash>0) return;
    const targets=Combat.nearby(gs,cls.reach);
    const target=targets[0];
    const angle=target ? Math.atan2(target.y-p.y,target.x-p.x) : p.facing;
    const mage=p.classId==='mage';
    const arc=p.classId==='warrior' ? 1.32 : 0.72;
    p.attackCd=cls.interval;
    if(mage) {
      const range=target ? Combat.distance(p,target) : cls.reach;
      let length=0;
      while(length+0.1<range && Dungeon.walkable(gs.map,p.x+Math.cos(angle)*(length+0.1),
        p.y+Math.sin(angle)*(length+0.1))) length+=0.1;
      Combat.fx(gs,p,'bolt','#89eaff',length,0.19,{angle});
    } else Combat.fx(gs,p,'slash',p.critNext?'#ffa359':'#fff1c4',cls.reach,0.19,{angle,arc});
    Sound.play(target ? (p.critNext ? 'crit' : 'enemy_hit') : 'attack');

    for(const e of targets) {
      const bearing=Math.atan2(e.y-p.y,e.x-p.x);
      if(Math.cos(bearing-angle)<Math.cos(arc)) continue;
      let damage=Math.max(1,Player.getEffectiveAtk(p)-(mage?Math.floor(e.def/2):e.def));
      if(p.critNext) { damage*=2; p.critNext=false; }
      const effect=p.equipment.weapon?.effect;
      if(effect==='drain') p.hp=Math.min(p.maxHp,p.hp+Math.min(3,e.hp));
      if(['burn','poison'].includes(effect)) Combat.afflict(e,effect);
      if(['stun','freeze'].includes(effect) && !e.resist) {
        Combat.stun(e,0.75);
        e.resist=2.5;
      }
      Combat.damageEnemy(gs,e,damage,mage?'#93e9ff':'#ffe3ac');
      if(mage) break;
    }
  },

  stun(e,time) {
    e.stun=e.isBoss ? time*0.5 : time;
    e.windup=null;
  },

  skill(gs) {
    const p=gs.player, skill=CLASSES[p.classId].skill;
    if(p.skillCd>0) return;
    const targets=Combat.nearby(gs,3.25);
    if(skill.effect==='magic_burst' && !targets.length) {
      UI.notify(gs,'Move closer to cast',0.9);
      return;
    }
    p.skillCd=skill.cd;
    Sound.play('skill_'+p.classId);
    if(skill.effect==='block') {
      p.guard=1.6;
      Combat.fx(gs,p,'ring','#73edff',1.45);
    } else if(skill.effect==='stun_crit') {
      p.critNext=true;
      targets.forEach(e=>Combat.stun(e,1.5));
      Combat.fx(gs,p,'ring','#d1a1ff',3.25);
    } else {
      Combat.fx(gs,p,'ring','#89deff',3.25);
      for(const e of targets) Combat.damageEnemy(gs,e,
        45+Math.floor(Math.random()*16)+Math.floor(Player.getEffectiveAtk(p)/2),'#89deff');
    }
  },

  useItem(gs,item) {
    const p=gs.player;
    const targets=Combat.nearby(gs,3.5);
    if(['bomb_30','flee'].includes(item.effect) && !targets.length) {
      UI.notify(gs,'No enemies nearby  ·  Item kept');
      return;
    }
    const result=Player.useConsumable(p,item);
    UI.notify(gs,result.msg);
    if(item.effect==='bomb_30') {
      Combat.fx(gs,p,'ring','#ff994c',3.5);
      targets.forEach(e=>Combat.damageEnemy(gs,e,30));
    }
    if(item.effect==='flee') {
      targets.forEach(e=>Combat.stun(e,2));
      p.invulnerable=1;
      Combat.fx(gs,p,'ring','#c3c8ff',3.5);
    }
  },

  afflict(actor,effect) {
    const effects=actor.statusEffects ??= {};
    if(effects[effect] || (effect==='curse' && actor.equipment?.ring?.effect==='curse_immune')) return;
    effects[effect]={ticks:effect==='curse'?4:3,next:1};
  },

  tickEffects(gs,actor,dt) {
    for(const [key,status] of Object.entries(actor.statusEffects || {})) {
      status.next-=dt;
      if(status.next>0) continue;
      status.next+=1;
      if(--status.ticks<=0) delete actor.statusEffects[key];
      const dmg={poison:4,burn:5,curse:3}[key];
      if(actor===gs.player) {
        const loss=Math.min(actor.hp-1,dmg);
        actor.hp-=loss;
        if(loss>0) Combat.label(gs,actor,'−'+loss,'#c8ff86');
      } else Combat.damageEnemy(gs,actor,dmg,'#c8ff86');
      if(!actor.hp) return;
    }
  },

  // Fix the strike location at the beginning of the tell. Moving out dodges it.
  prepare(e,p) {
    let skill={name:e.name,dmgMult:1,hits:1,effect:e.effect};
    if(e.isBoss) {
      const choices=e.skills.filter(s=>!s.phase2 || e.inPhase2);
      let roll=Math.random()*choices.reduce((total,s)=>total+s.prob,0);
      skill=choices.find(s=>(roll-=s.prob)<=0) || choices[0];
    }
    const nova=skill.name==='Dark Nova';
    const duration=nova ? 1.05 : e.isBoss ? 0.79 : e.range>2 ? 0.77 : 0.45;
    e.windup={...skill,x:p.x,y:p.y,radius:nova ? 2.45 : e.isBoss ? 1.36 : 0.92,
      duration,time:duration};
  },

  strike(gs,e) {
    const p=gs.player, w=e.windup;
    Combat.fx(gs,w,'ring','#ff655e',w.radius,0.21);
    if(Combat.distance(p,w)<=w.radius && Dungeon.clearPath(gs.map,e,p)) {
      if(p.guard>0) Combat.label(gs,p,'BLOCK','#7af6ff');
      else if(!p.invulnerable) {
        let dmg=Math.max(1,Math.floor(e.atk*w.dmgMult)-(w.ignoreArmor?0:Player.getEffectiveDef(p)));
        if(['drain','lifedrain'].includes(w.effect)) {
          const drain=Math.min(p.hp,Math.max(3,Math.floor(p.hp*(w.effect==='drain'?0.1:0.15))));
          dmg+=drain;
          e.hp=Math.min(e.maxHp,e.hp+drain);
        } else if(w.effect) Combat.afflict(p,w.effect);
        p.hp=Math.max(0,p.hp-dmg);
        p.invulnerable=0.26;
        p.flash=0.15;
        Combat.label(gs,p,'−'+dmg,'#ff8d87');
        Sound.play('player_hit');
      }
    }
    if(--w.hits>0) { w.time=w.duration=0.33; }
    else {
      e.windup=null;
      e.recovery=e.inPhase2 ? 0.58 : e.isBoss ? 1.05 : 0.88;
    }
  },

  updateEnemy(gs,e,dt) {
    Combat.tickEffects(gs,e,dt);
    if(!e.alive) return;
    for(const key of ['flash','stun','resist','recovery']) e[key]=Math.max(0,(e[key]||0)-dt);
    if(e.stun>0) return;
    if(e.windup) {
      e.windup.time-=dt;
      if(e.windup.time<=0) Combat.strike(gs,e);
      return;
    }
    const p=gs.player;
    const cost=gs.distance[Math.round(e.y)*Dungeon.MAP_W+Math.round(e.x)];
    if(cost<0 || cost>12) { e.spotted=false; return; }
    const d=Combat.distance(e,p);
    if(!e.spotted) {
      if(d>Dungeon.VISION || !Dungeon.clearPath(gs.map,e,p)) return;
      e.spotted=true;
      if(e.isBoss) Sound.play('boss_appear');
    }
    e.range=e.isBoss ? 2.35 : ['lich','dragon'].includes(e.sprite) ? 4.1 : 1.15;
    if(d<=e.range && Dungeon.clearPath(gs.map,e,p)) {
      if(!e.recovery) Combat.prepare(e,p);
    } else {
      const speed={rat:2.65,spider:2.8,zombie:1.5,golem:1.55,vampire:2.9}[e.sprite] || 2.15;
      Dungeon.chase(gs,e,speed*(e.inPhase2?1.35:1)*dt);
    }
  },
};
