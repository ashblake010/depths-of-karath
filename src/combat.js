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
    e.patrol=null;
    Combat.label(gs,e,'−'+damage,color);
    if(e.hp===0) {
      e.alive=false;
      gs.meta.totalKills++;
      if(gs.run) gs.run.kills++;
      Combat.fx(gs,e,'sparks','#ffb25d',0.92);
      Sound.play('enemy_death');
      const levels=Player.gainXP(gs.player,e.xp);
      if(levels.length) {
        Sound.play('level_up');
        UI.notify(gs,'Level '+gs.player.level+'  ·  Upgrade when ready');
      }
      if(e.isWarden) Hunts.reward(gs);
      else if(e.isBoss && !gs.trial) UI.notify(gs,'Boss defeated  ·  Portal unlocked');
      else if(!levels.length) UI.notify(gs,e.name+'  ·  +'+e.xp+' XP',1.1);
    } else if(e.isBoss && !e.inPhase2 && e.hp<=e.maxHp*0.5) {
      e.inPhase2=true;
      e.phaseOpener=true;
      // The ordinary attack and the ground curse run on separate clocks.
      if(e.sprite==='karath') e.curseDelay=0;
      e.atk=Math.floor(e.atk*1.2);
      Sound.play('boss_appear');
      UI.notify(gs,e.name+'  ·  Phase II');
    }
  },

  // A held button waits for a target. An empty tap still shows the swing,
  // without using the attack timer or advancing the chain.
  attack(gs, tap=false) {
    const p=gs.player, cls=CLASSES[p.classId];
    if(p.attackCd>0 || p.dash>0) return false;
    const targets=Combat.nearby(gs,cls.reach);
    const target=targets[0];
    if(!target && !tap) return false;
    const angle=target ? Math.atan2(target.y-p.y,target.x-p.x) : p.facing;
    const mage=p.classId==='mage', warrior=p.classId==='warrior';
    const finisher=!!target && p.chain===2;
    const arc=warrior ? (finisher ? Math.PI : 1.32) : 0.72;
    const color=finisher ? '#ffbf54' : p.critNext ? '#ff9466' : mage ? '#89eaff' : '#fff1c4';
    if(mage) {
      if(target) Combat.bolt(gs,p,target,color);
      else Combat.fx(gs,p,'ring',color,0.6,0.14);
    } else {
      Combat.fx(gs,p,'slash',color,cls.reach,0.19,{angle,arc,reverse:p.chain===1});
    }
    if(!target) return true;
    Sound.play(p.critNext || finisher ? 'crit' : 'enemy_hit');
    p.attackCd=cls.interval;
    p.chain=finisher ? 0 : p.chain+1;
    p.chainTime=1.4;
    p.swing=0.14;
    p.swingAngle=angle;
    const hasWisp=p.wispRank>0;
    if(finisher && p.relics?.includes(6)) {
      p.skillCd=Math.max(0,p.skillCd-1.25);
      Combat.fx(gs,p,'ring','#d39eff',1.4,0.22);
    }
    if(finisher) Combat.fx(gs,p,'sparks',color,0.86);

    for(const e of targets) {
      const bearing=Math.atan2(e.y-p.y,e.x-p.x);
      if(Math.cos(bearing-angle)<Math.cos(arc)) continue;
      const attack=Player.getEffectiveAtk(p);
      const armor=mage ? Math.floor(e.def/2) : e.def;
      let damage=Math.max(1,attack-armor);
      if(finisher) damage+=Math.ceil(attack*(p.classId==='rogue'?0.55:0.32));
      if(p.critNext) { damage*=2; p.critNext=false; }
      const effect=p.equipment.weapon?.effect;
      if(effect==='drain') p.hp=Math.min(p.maxHp,p.hp+Math.min(3,e.hp));
      if(['burn','poison'].includes(effect)) Combat.afflict(e,effect);
      if(['stun','freeze'].includes(effect) && !e.resist) {
        Combat.stun(e,0.75);
        e.resist=2.5;
      }
      Combat.damageEnemy(gs,e,damage,color);
      if(mage) {
        if(finisher) Combat.chainBolt(gs,e,damage,color);
        break;
      }
    }
    if(hasWisp) Hunts.assist(gs,target);
    return true;
  },

  bolt(gs,from,to,color) {
    Combat.fx(gs,from,'bolt',color,Combat.distance(from,to),0.19,
      {angle:Math.atan2(to.y-from.y,to.x-from.x)});
  },

  chainBolt(gs,origin,damage,color) {
    const hit=new Set([origin]);
    let from=origin;
    for(let i=0;i<2;i++) {
      const next=gs.enemies.filter(e=>e.alive && !hit.has(e) &&
        Combat.distance(e,from)<=2.5 && Combat.distance(e,gs.player)<=Dungeon.VISION &&
        Dungeon.clearPath(gs.map,from,e))
        .sort((a,b)=>Combat.distance(a,from)-Combat.distance(b,from))[0];
      if(!next) break;
      Combat.bolt(gs,from,next,color);
      Combat.damageEnemy(gs,next,Math.ceil(damage*0.65),color);
      hit.add(next);
      from=next;
    }
  },

  stun(e,time) {
    e.stun=e.isBoss ? time*0.5 : time;
    if(e.windup?.inner) e.novaResolved=true;
    e.mark=null;
    e.windup=null;
    e.rush=null;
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

  // Lock aim before the damage window. The renderer uses this same geometry.
  prepare(e,p) {
    if(e.sprite==='knight') { Rifts.prepare(e,p); return; }
    let skill={name:e.name,dmgMult:1,effect:e.effect};
    if(e.isBoss) {
      const choices=e.skills.filter(s=>!s.phase2 || e.inPhase2);
      let roll=Math.random()*choices.reduce((total,s)=>total+s.prob,0);
      skill=choices.find(s=>(roll-=s.prob)<=0) || choices[0];
      if(e.mark && skill.name==='Dark Nova') skill=choices[0];
      if(e.phaseOpener) {
        skill=choices.find(s=>s.phase2 || s.name==='Bone Volley') || skill;
        e.phaseOpener=false;
      } else if(Combat.distance(e,p)>2.35) {
        skill=choices.find(s=>s.name==='Bone Volley' || s.name==='Soul Drain') || skill;
      }
    }
    if(Combat.canRush(e) && Combat.distance(e,p)>1.2) {
      const angle=Math.atan2(p.y-e.y,p.x-e.x);
      const length=Math.min(4,Combat.distance(e,p)+0.65);
      e.windup={...skill,x:e.x,y:e.y,angle,length,radius:0.6,time:0.57/(e.haste||1),duration:0.57/(e.haste||1)};
      return;
    }
    const nova=skill.name==='Dark Nova', stomp=skill.name==='Stomp';
    const spread=skill.name==='Bone Volley' ? skill.hits : e.sprite==='dragon' ? 3 :
      e.sprite==='lich' || skill.name==='Soul Drain' ? 1 : 0;
    const duration=(nova ? 1.05 : e.isBoss ? 0.79 : spread ? 0.68 : 0.45)/(e.haste||1);
    const origin=stomp || nova ? e : p;
    const radius=nova ? 4.25 : stomp ? 2.65 : e.isBoss ? 1.36 : 0.92;
    const angle=Math.atan2(p.y-e.y,p.x-e.x);
    const angles=Array.from({length:spread},(_,i)=>angle+(i-(spread-1)/2)*0.37);
    e.windup={...skill,x:origin.x,y:origin.y,radius,inner:nova?1.18:0,
      angles,duration,time:duration};
  },

  canRush(e) { return e.sprite==='orc' || e.sprite==='vampire'; },

  inDanger(point,zone) {
    if(zone.length) {
      const dx=point.x-zone.x, dy=point.y-zone.y;
      const along=dx*Math.cos(zone.angle)+dy*Math.sin(zone.angle);
      return along>=0 && along<=zone.length &&
        Math.abs(dx*Math.sin(zone.angle)-dy*Math.cos(zone.angle))<=zone.radius;
    }
    const d=Combat.distance(point,zone);
    return d<=zone.radius && d>=(zone.inner || 0);
  },

  // A precise dash sets up the next class finisher even if you dash out
  // of the danger area before the damage check.
  onDash(gs) {
    const p=gs.player;
    const imminent=gs.enemies.some(e=>e.alive && [e.windup,e.mark].some(w=>
      w && !w.angles?.length && w.time<=0.21 &&
      Combat.inDanger(p,w) && Dungeon.clearPath(gs.map,e,p)));
    const incoming=gs.shots.some(s=>{
      const dx=p.x-s.x, dy=p.y-s.y;
      const t=(dx*s.vx+dy*s.vy)/(s.vx**2+s.vy**2);
      return t>=0 && t<=Math.min(s.life,0.21) && Math.hypot(dx-s.vx*t,dy-s.vy*t)<=s.radius &&
        Dungeon.clearPath(gs.map,s,p);
    });
    if(imminent || incoming) {
      if(gs.run) gs.run.perfect++;
      if(p.wispRank>=2 && p.hp<p.maxHp) {
        const gained=Math.min(p.maxHp-p.hp,5);
        p.hp+=gained;
        Combat.label(gs,{x:p.x,y:p.y+0.6},'+'+gained,'#75ffe3');
      }
      p.chain=2;
      p.chainTime=2;
      p.attackCd=0;
      Combat.label(gs,p,'PERFECT','#77ffed');
      Combat.fx(gs,p,'ring','#77ffed',1.45);
    }
  },

  hitPlayer(gs,source,hit) {
    const p=gs.player;
    if(p.guard>0) { Combat.label(gs,p,'BLOCK','#7af6ff'); return; }
    if(p.invulnerable>0) return;
    if(p.relics?.includes(9) && !p.aegisCd) {
      p.aegisCd=12;
      p.invulnerable=0.3;
      Combat.fx(gs,p,'ring','#d5a2ff',1.8);
      Combat.label(gs,p,'AEGIS','#d5a2ff');
      return;
    }
    const defense=hit.ignoreArmor ? 0 : Player.getEffectiveDef(p);
    let dmg=Math.max(1,Math.floor(hit.atk*hit.dmgMult)-defense);
    if(['drain','lifedrain'].includes(hit.effect)) {
      const drain=Math.min(p.hp,Math.max(3,Math.floor(p.hp*(hit.effect==='drain'?0.1:0.15))));
      dmg+=drain;
      if(source?.alive) source.hp=Math.min(source.maxHp,source.hp+drain);
    } else if(hit.effect) Combat.afflict(p,hit.effect);
    p.hp=Math.max(0,p.hp-dmg);
    if(!p.hp && gs.run) gs.run.cause=source?.name || 'A stray projectile';
    p.invulnerable=0.26;
    p.flash=0.15;
    Combat.label(gs,p,'−'+dmg,'#ff8d87');
    Sound.play('player_hit');
  },

  strike(gs,e) {
    const p=gs.player, w=e.windup;
    if(w.length) {
      e.rush={...w,remaining:w.length};
    } else if(w.angles?.length) {
      const speed=e.isBoss ? 5.4 : 4.6;
      for(const angle of w.angles) {
        gs.shots.push({x:e.x,y:e.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
          radius:0.39,life:1.55,owner:e.id,atk:e.atk,dmgMult:w.dmgMult,effect:w.effect,
          color:e.sprite==='dragon'?'#ff943f':e.sprite==='colossus'?'#ffcd9c':'#ec86ff'});
      }
      Sound.play('attack');
    } else {
      Combat.fx(gs,w,'ring','#ff655e',w.radius,0.21);
      if(Combat.inDanger(p,w) && Dungeon.clearPath(gs.map,e,p))
        Combat.hitPlayer(gs,e,{...w,atk:e.atk});
    }
    if(w.inner) e.novaResolved=true;
    e.windup=null;
    e.recovery=(e.inPhase2 ? 0.58 : e.isBoss ? 1.05 : 0.88)/(e.haste||1);
  },

  updateShots(gs,dt) {
    for(let i=gs.shots.length-1;i>=0;i--) {
      const s=gs.shots[i];
      s.x+=s.vx*dt;
      s.y+=s.vy*dt;
      s.life-=dt;
      if(s.life>0 && Dungeon.fits(gs.map,s.x,s.y,0.09)) {
        if(Combat.distance(gs.player,s)>s.radius) continue;
        Combat.hitPlayer(gs,gs.enemies.find(e=>e.id===s.owner),s);
      }
      Combat.fx(gs,s,'sparks',s.color,0.45,0.15);
      gs.shots.splice(i,1);
    }
  },

  advanceRush(gs,e,dt) {
    const r=e.rush;
    const step=Math.min(r.remaining,10*dt);
    const x=e.x+Math.cos(r.angle)*step,y=e.y+Math.sin(r.angle)*step;
    const p=gs.player;
    if(!Dungeon.fits(gs.map,x,y)) { e.rush=null; return; }
    if(Math.hypot(x-p.x,y-p.y)<=r.radius && Dungeon.clearPath(gs.map,e,p)) {
      Combat.hitPlayer(gs,e,{...r,atk:e.atk});
      e.rush=null;
      return;
    }
    Combat.fx(gs,e,'trail','#ff7051',0.29,0.12,{angle:r.angle});
    e.x=x; e.y=y;
    r.remaining-=step;
    if(r.remaining<=0) e.rush=null;
  },

  updateCurse(gs,e,dt) {
    const p=gs.player;
    if(e.mark) {
      const mark=e.mark;
      mark.time-=dt;
      if(mark.time>0) return;
      Combat.fx(gs,mark,'sparks','#ff67ad',mark.radius);
      if(Combat.inDanger(p,mark) && Dungeon.clearPath(gs.map,e,p)) {
        Combat.hitPlayer(gs,e,{atk:e.atk,dmgMult:1.45,ignoreArmor:true,effect:'curse'});
      }
      e.mark=null;
      e.curseDelay=1.1;
      return;
    }
    e.curseDelay=Math.max(0,(e.curseDelay||0)-dt);
    if(e.curseDelay || e.windup?.inner || Combat.distance(e,p)>5 ||
      !Dungeon.clearPath(gs.map,e,p)) return;
    e.mark={x:p.x,y:p.y,radius:1.3,duration:0.88,time:0.88};
  },

  updateEnemy(gs,e,dt) {
    e.walking=false;
    Combat.tickEffects(gs,e,dt);
    if(!e.alive) return;
    for(const key of ['flash','stun','resist','recovery']) e[key]=Math.max(0,(e[key]||0)-dt);
    if(e.stun>0) return;
    if(e.novaResolved) Combat.updateCurse(gs,e,dt);
    if(e.isWarden) { Hunts.updateWarden(gs,e,dt); return; }
    if(e.rush) { Combat.advanceRush(gs,e,dt); return; }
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
      if(d>Dungeon.VISION || !Dungeon.clearPath(gs.map,e,p)) {
        Dungeon.patrol(gs,e,dt);
        return;
      }
      e.patrol=null;
      e.spotted=true;
      if(e.isBoss) Sound.play('boss_appear');
    }
    const range=e.isBoss ? 4.4 : ['lich','dragon'].includes(e.sprite) ? 4.1 :
      Combat.canRush(e) ? 3.35 : 1.15;
    const clear=d<=range && Dungeon.clearPath(gs.map,e,p);
    if(clear && !e.recovery) Combat.prepare(e,p);
    else if(!clear || (d>1.15 && (e.isBoss || Combat.canRush(e)))) {
      const speed={rat:2.65,spider:2.8,zombie:1.5,golem:1.55,vampire:2.9}[e.sprite] || 2.15;
      e.walking=true;
      Dungeon.chase(gs,e,speed*(e.haste||1)*(e.inPhase2?1.35:1)*dt);
    }
  },
};
