// ── Player Module ──────────────────────────────────────────────────────────
const Player={
  create(classId){
    const cls=CLASSES[classId];
    return{
      classId,name:cls.name,symbol:cls.symbol,
      maxHp:cls.baseHp, hp:cls.baseHp,
      baseAtk:cls.baseAtk, baseDef:cls.baseDef,
      atk:cls.baseAtk, def:cls.baseDef,
      xp:0, level:1, xpNext:30,
      pendingPoints:0, bonusHp:0,
      skillCd:0,
      statusEffects:{},
      tempBuffs:{atk:0,def:0,atkTime:0,defTime:0},
      equipment:{weapon:null,armor:null,ring:null},
      inventory:[],       // max 15 items
      x:1, y:1,
      guard:0,
      critNext:false,
    };
  },

  // recalculate atk/def from base + equipment
  recalcStats(p){
    let a=p.baseAtk, d=p.baseDef, h=0;
    const slots=['weapon','armor','ring'];
    for(const s of slots){
      const it=p.equipment[s];
      if(!it) continue;
      if(it.atk) a+=it.atk;
      if(it.def) d+=it.def;
      if(it.hp)  h+=it.hp;
    }
    p.atk=a; p.def=d;
    // ring hp bonus stored separately; maxHp = base + ring bonus + level bonuses
    const cls=CLASSES[p.classId];
    const levelHpBonus=(p.level-1)*10;
    p.maxHp=cls.baseHp + levelHpBonus + p.bonusHp + h;
    p.hp=Math.min(p.hp,p.maxHp);
  },

  gainXP(p,amount){
    p.xp+=amount;
    const msgs=[];
    while(p.xp>=p.xpNext){
      p.xp-=p.xpNext;
      p.level++;
      p.xpNext=Math.floor(p.xpNext*1.4);
      p.pendingPoints+=3;
      Player.recalcStats(p);
      p.hp=Math.min(p.hp+20,p.maxHp); // heal a bit on level up
      msgs.push(`Level ${p.level}!`);
    }
    return msgs;
  },

  allocPoint(p,stat){
    if(p.pendingPoints<=0) return false;
    if(stat==='hp'){
      p.bonusHp+=10;
      p.hp+=10;
    } else if(stat==='atk'){
      p.baseAtk+=2;
    } else if(stat==='def'){
      p.baseDef+=1;
    }
    Player.recalcStats(p);
    p.pendingPoints--;
    return true;
  },

  equip(p,item){
    // unequip old
    const slot=item.type==='weapon'?'weapon':item.type==='armor'?'armor':'ring';
    if(p.equipment[slot]){
      p.inventory.push(p.equipment[slot]);
    }
    p.equipment[slot]=item;
    p.inventory.splice(p.inventory.indexOf(item),1);
    Player.recalcStats(p);
    return `Equipped ${item.name}`;
  },

  healing(item) {
    return {heal_20:20,heal_40:40,heal_full:Infinity}[item.effect] || 0;
  },

  potions(p) {
    return p.inventory.filter(i=>Player.healing(i)>0)
      .sort((a,b)=>Player.healing(a)-Player.healing(b));
  },

  useConsumable(p,item){
    const e=item.effect;
    let msg='';
    if(Player.healing(item) && p.hp===p.maxHp) return {msg:'Full health  ·  Potion kept'};
    if(e==='heal_20'){  const h=Math.min(20,p.maxHp-p.hp); p.hp+=h; msg=`Healed ${h} HP.`; }
    else if(e==='heal_40'){ const h=Math.min(40,p.maxHp-p.hp); p.hp+=h; msg=`Healed ${h} HP.`; }
    else if(e==='heal_full'){ const h=p.maxHp-p.hp; p.hp=p.maxHp; msg=`Healed ${h} HP.`; }
    else if(e==='cure_poison'){ delete p.statusEffects.poison; msg='Cured poison!'; }
    else if(e==='reset_skill'){ p.skillCd=0; msg='Skill cooldown reset!'; }
    else if(e==='bomb_30'){ msg='Bomb detonated!'; }
    else if(e==='flee'){ msg='Smoke cover!'; }
    else if(e==='buff_atk'){ p.tempBuffs.atk=5; p.tempBuffs.atkTime=8; msg='+5 ATK for 8 seconds!'; }
    else if(e==='buff_def'){ p.tempBuffs.def=5; p.tempBuffs.defTime=8; msg='+5 DEF for 8 seconds!'; }
    else if(e==='xp_50'){ const lvMsgs=Player.gainXP(p,50); msg='Gained 50 XP! '+lvMsgs.join(' '); }
    else msg=`Used ${item.name}.`;
    p.inventory.splice(p.inventory.indexOf(item),1);
    return {msg};
  },

  addToInventory(p,item){
    if(p.inventory.length>=15) return false;
    p.inventory.push(item);
    return true;
  },

  getEffectiveAtk(p){ return p.atk + p.tempBuffs.atk; },
  getEffectiveDef(p){ return p.def + p.tempBuffs.def; },
};
