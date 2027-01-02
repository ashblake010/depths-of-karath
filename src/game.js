const Game = {
  gs:null,
  lastTime:null,
  accumulator:0,

  init() {
    const canvas=Game.canvas=Renderer.canvas=document.getElementById('gc');
    Renderer.ctx=canvas.getContext('2d');
    Sound.init();
    UI.init();
    let meta={}, hasSave=false;
    try {
      meta=JSON.parse(localStorage.getItem('dok_meta') || '{}') || {};
      hasSave=!!localStorage.getItem('dok_save');
    } catch { /* Private browsing may disable storage. */ }
    Game.gs={
      scene:'title', player:null, floor:1, enemies:[], items:[], ui:{}, hasSave,
      meta:{runsPlayed:0,bestFloor:0,totalKills:0,...meta},
      effects:[], time:0, fade:0, autosave:0,
    };
    Game.setState('title');
    window.addEventListener('resize',Game.resize);
    Renderer.loadSprites();
    requestAnimationFrame(Game.loop);
  },

  resize() {
    Game.redraw=true;
    const canvas=Game.canvas;
    const playing=Game.gs.scene==='dungeon';
    const w=Math.min(innerWidth,playing ? 960 : 520);
    const h=innerHeight;
    const scale=Math.max(1,320/w,(playing?300:520)/h);
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
    for(const el of [canvas,UI.overlay]) {
      el.style.width=w+'px';
      el.style.height=h+'px';
    }
  },

  setState(scene) {
    UI.reset();
    Game.gs.scene=scene;
    if(scene==='map') Game.gs.ui.mapHint=null;
    Game.accumulator=0;
    Game.lastTime=null;
    UI.overlay.hidden=scene!=='dungeon';
    if(scene==='dungeon') UI.sync(Game.gs.player);
    Game.resize();
  },

  loop(now) {
    requestAnimationFrame(Game.loop);
    const gs=Game.gs;
    if(Renderer.loaded<Renderer.total) { Renderer.drawLoading(); return; }
    // Static menus only need repainting after input or a viewport change.
    if(!Game.redraw && gs.scene!=='dungeon' && gs.scene!=='title') return;
    const elapsed=Game.lastTime===null ? 0 : Math.min(0.1,(now-Game.lastTime)/1000);
    Game.lastTime=now;
    if(gs.scene==='dungeon' && !document.hidden) {
      // Bounded substeps keep dash collisions consistent even on slow devices.
      Game.accumulator+=elapsed;
      while(Game.accumulator>=1/60 && gs.scene==='dungeon') {
        Game.accumulator-=1/60;
        Game.step(gs,1/60);
      }
      if(gs.scene==='dungeon') UI.sync(gs.player);
    }
    const draw={
      title:Renderer.drawTitle, classSelect:Renderer.drawClassSelect, dungeon:Renderer.drawDungeon,
      map:Atlas.draw, inventory:Renderer.drawInventory, levelUp:Renderer.drawLevelUp,
      gameOver:Renderer.drawResult, victory:Renderer.drawResult,
    };
    draw[gs.scene](gs);
    Game.redraw=false;
  },

  step(gs,dt) {
    const p=gs.player;
    gs.time+=dt;
    gs.fade=Math.max(0,gs.fade-dt);
    if(gs.notification) gs.notification.time-=dt;
    gs.effects=gs.effects.filter(f=>(f.time-=dt)>0);
    for(const key of ['skillCd','attackCd','dashCd','invulnerable','guard','flash','swing','chainTime','wispCd','aegisCd'])
      p[key]=Math.max(0,p[key]-dt);
    if(!p.chainTime) p.chain=0;
    for(const stat of ['atk','def']) {
      const buffs=p.tempBuffs;
      if(buffs[stat+'Time']>0 && (buffs[stat+'Time']-=dt)<=0) buffs[stat]=0;
    }
    if(p.equipment.ring?.effect==='regen' && (p.regenTime-=dt)<=0) {
      p.hp=Math.min(p.hp+1,p.maxHp);
      p.regenTime=1;
    }
    Combat.tickEffects(gs,p,dt);
    const dir=UI.direction();
    if(dir.x || dir.y) p.facing=Math.atan2(dir.y,dir.x);
    const speed=CLASSES[p.classId].speed;
    const x=p.x, y=p.y;
    if(p.dash>0) {
      Dungeon.move(gs,p,Math.cos(p.dashAngle)*14*dt,Math.sin(p.dashAngle)*14*dt,true);
      Rifts.dash(gs);
      p.dash=Math.max(0,p.dash-dt);
      Combat.fx(gs,p,'trail','#8aeaff',0.48,0.18,{angle:p.dashAngle});
    } else Dungeon.move(gs,p,dir.x*speed*dt,dir.y*speed*dt);
    const moved=Math.hypot(x-p.x,y-p.y);
    p.walking=moved>0;
    p.stride+=moved;
    if(p.stride>=1.3) {
      p.stride=0;
      if(!p.dash) Sound.play('step');
    }

    const changed=Dungeon.explore(gs);
    if(changed) Game.pickup(gs);
    if(UI.attackBuffer>0 || UI.attackPointer!==null || UI.keys.has('attack')) {
      const used=Combat.attack(gs,UI.attackBuffer>0);
      UI.attackBuffer=used ? 0 : Math.max(0,UI.attackBuffer-dt);
    }
    Combat.updateShots(gs,dt);
    if(p.hp<=0) { Game.finish('gameOver'); return; }
    for(const e of gs.enemies) {
      if(e.alive) Combat.updateEnemy(gs,e,dt);
      if(p.hp<=0) { Game.finish('gameOver'); return; }
    }
    gs.enemies=gs.enemies.filter(e=>e.alive);
    if(gs.trial) Rifts.tick(gs,dt);
    if(gs.map[gs.tileY][gs.tileX]===T.STAIRS) {
      if(gs.enemies.some(e=>e.isBoss)) {
        if(changed) UI.notify(gs,'Defeat the boss to descend');
      } else {
        Sound.play('stairs');
        if(gs.floor===10) Game.finish('victory');
        else Game.enterFloor(gs.floor+1);
        return;
      }
    }
    if((gs.autosave+=dt)>=2) Game.saveGame();
  },

  pickup(gs) {
    const item=gs.items.find(i=>!i.picked && i.x===gs.tileX && i.y===gs.tileY);
    if(!item) return;
    if(!Player.addToInventory(gs.player,item)) { UI.notify(gs,'Bag full'); return; }
    item.picked=true;
    Sound.play('pickup');
    UI.notify(gs,'Found '+item.name);
  },

  quickHeal() {
    const gs=Game.gs, p=gs.player;
    const missing=p.maxHp-p.hp;
    if(missing<=0) { UI.notify(gs,'Already at full health',1); return; }
    const potions=Player.potions(p);
    const item=potions.find(it=>Player.healing(it)>=missing) || potions.at(-1);
    if(!item) { UI.notify(gs,'No healing potions',1); return; }
    const before=p.hp;
    Player.useConsumable(p,item);
    Combat.label(gs,p,'+'+(p.hp-before),'#80ffae');
    Combat.fx(gs,p,'ring','#85fdb5',1.2);
    Sound.play('pickup');
  },

  handleInput(action) {
    Sound.resume();
    const gs=Game.gs, p=gs.player;
    if(gs.scene==='map') {
      if(action==='map' || action==='back') Game.resume();
      return;
    }
    if(gs.scene==='inventory' || gs.scene==='levelUp') {
      if(['inv','back','level'].includes(action)) Game.resume();
      return;
    }
    if(gs.scene!=='dungeon') return;
    if(action==='inv' || action==='back') Game.pause();
    if(action==='map') Game.setState('map');
    if(action==='level' && p.pendingPoints) Game.setState('levelUp');
    if(action==='rift') Rifts.enter(gs);
    if(action==='heal') Game.quickHeal();
    if(action==='attack') UI.attackBuffer=0.16;
    if(action==='skill') Combat.skill(gs);
    if(action==='dash' && !p.dashCd) {
      const dir=UI.direction();
      Combat.onDash(gs);
      p.dashAngle=dir.x||dir.y ? Math.atan2(dir.y,dir.x) : p.facing;
      p.dashId++;
      p.dash=0.15;
      p.invulnerable=0.29;
      p.dashCd=1.45;
      Sound.play('flee');
    }
  },

  compactLayout(w,h) { return h<=520 && (w>520 || h<450); },

  handleTap(x,y) {
    Game.redraw=true;
    if(Renderer.loaded<Renderer.total) return;
    Sound.resume();
    const gs=Game.gs, W=Game.canvas.width, H=Game.canvas.height;
    const hit=(cx,top,width,height)=>Math.abs(x-cx)<=width/2 && y>=top && y<top+height;
    switch(gs.scene) {
      case 'title':
        if(hit(W/2,H*0.69,208,48)) Game.setState('classSelect');
        else if(gs.hasSave && hit(W/2,H*0.69+58,208,44)) Game.loadGame();
        break;
      case 'classSelect':
        if(y>=H-53) {
          if(x<W/3) Game.setState('title');
          else gs.ui.veteran=x>=2*W/3;
          break;
        }
        Renderer.classRects().forEach(({key,top,height})=>{
          if(hit(W/2,top,W-32,height)) Game.selectClass(key);
        });
        break;
      case 'dungeon':
        if((hit(W-41,81,62,62) && (W>=396 || !gs.enemies.some(e=>e.isBoss && e.spotted && e.alive))) ||
           (gs.shrine && !gs.shrine.cleared && !gs.player.pendingPoints && !Game.compactLayout(W,H) && hit(65,78,116,40))) {
          Game.setState('map');
        }
        break;
      case 'map': {
        const {left,top,size}=Atlas.box();
        if(x>=left && x<left+size && y>=top && y<top+size) {
          const dx=(x-left)*Dungeon.MAP_W/size;
          const dy=(y-top)*Dungeon.MAP_H/size;
          const shrine=gs.shrine;
          const tracking=shrine && !shrine.cleared &&
            Math.hypot(dx-shrine.x-0.5,dy-shrine.y-0.5)*size/Dungeon.MAP_W<=13;
          const placed=tracking?Dungeon.trackHunt(gs):Dungeon.pinAt(gs,Math.floor(dx),Math.floor(dy));
          if(!placed) { gs.ui.mapHint='Choose a connected, explored path'; break; }
        } else if(gs.pin && hit(W/2-71,H-55,130,44)) {
          gs.pin=null;
          Dungeon.route(gs);
        }
        Game.resume();
        break;
      }
      case 'inventory': {
        if(y<48) {
          if(x<W*0.27) Sound.toggle();
          else if(x>W*0.73) {
            if(Game.saveGame()) Game.setState('title');
            else gs.ui.saveFailed=true;
          } else Game.resume();
          break;
        }
        const sel=gs.ui.inventorySelect;
        if(gs.trial && sel<0 && hit(W/2,H-53,254,44)) {
          Rifts.leave(gs,false);
          break;
        }
        if(sel>=0 && hit(W/2+69,H-48,124,40)) {
          // Leave dropped gear on the ground so it can be retrieved later.
          const [item]=gs.player.inventory.splice(sel,1);
          const dropped={...item,picked:false,x:gs.tileX,y:gs.tileY};
          const slot=gs.items.findIndex(i=>i.picked);
          if(slot<0) gs.items.push(dropped);
          else gs.items[slot]=dropped;
          gs.ui.inventorySelect=-1;
          Game.saveGame();
          break;
        }
        const apply=sel>=0 && hit(W/2-69,H-48,124,40);
        if(!apply && (y<154 || y>=410)) break;
        const index=apply ? sel : Math.floor((y-154)/32)*2+(x>=W/2 ? 1:0);
        const item=gs.player.inventory[index];
        if(!item) break;
        if(gs.ui.inventorySelect!==index) { gs.ui.inventorySelect=index; break; }
        if(item.type==='consumable') Combat.useItem(gs,item);
        else UI.notify(gs,Player.equip(gs.player,item));
        Sound.play('pickup');
        Game.resume();
        break;
      }
      case 'levelUp':
        ['hp','atk','def'].forEach((stat,i)=>{
          if(hit(W/2,H*0.36+i*72,230,58)) {
            Player.allocPoint(gs.player,stat);
            Game.saveGame();
            if(!gs.player.pendingPoints) Game.resume();
          }
        });
        if(y>H-54) Game.resume();
        break;
      case 'gameOver':
      case 'victory':
        if(hit(W/2,H*0.83,202,46)) Game.setState('classSelect');
        break;
    }
  },

  pause() {
    if(Game.gs?.scene!=='dungeon') return;
    Game.gs.ui.inventorySelect=-1;
    Game.gs.ui.saveFailed=false;
    Game.setState('inventory');
    Game.saveGame();
  },

  resume() {
    Game.setState('dungeon');
    Game.saveGame();
  },

  selectClass(classId) {
    const gs=Game.gs;
    gs.player=Player.create(classId);
    gs.meta.runsPlayed++;
    gs.run={kills:0,perfect:0,veteran:!!gs.ui.veteran};
    gs.player.inventory.push({...ITEMS_DATA.find(i=>i.id==='c01')});
    gs.time=0;
    Game.enterFloor(1);
  },

  enterFloor(floor) {
    const gs=Game.gs;
    const dungeon=Dungeon.generate(floor);
    const {map,revealed,rooms,enemies,items,startX,startY}=dungeon;
    gs.trial=null;
    gs.gate=Rifts.place(dungeon,floor);
    gs.shrine=Hunts.place(dungeon,floor);
    if(gs.run.veteran) {
      for(const e of enemies) {
        e.haste=1.2;
        e.atk=Math.ceil(e.atk*1.25);
      }
    }
    gs.pin=null;
    Object.assign(gs,{floor,map,revealed,rooms,enemies,items,shots:[]});
    Object.assign(gs.player,{x:startX,y:startY,dash:0,invulnerable:0.6,chain:0,chainTime:0,swing:0});
    Game.ready(true);
    Game.pickup(gs);
    UI.notify(gs,floor===1?'Hold Attack  ·  Dash out of red circles':
      'Floor '+floor+'  ·  '+Dungeon.theme(floor).name,3);
    Game.saveGame();
  },

  ready(transition=false) {
    const gs=Game.gs;
    const p=gs.player;
    gs.tileX=gs.tileY=null;
    gs.effects=[];
    gs.shots??=[];
    gs.run??={kills:0,perfect:0};
    gs.fade=0.25;
    gs.notification=null;
    Object.assign(p,{flash:0,stride:0,walking:false});
    for(const key of ['facing','dash','dashCd','attackCd','guard','invulnerable','chain','chainTime','swing','wispRank','wispCd']) p[key]??=0;
    p.relics??=[];
    p.dashId??=0;
    p.aegisCd??=0;
    p.regenTime??=1;
    p.bonusHp??=0;
    Dungeon.explore(gs);
    // Keep held movement and attack contacts when crossing a threshold.
    if(transition && gs.scene==='dungeon') UI.sync(p);
    else Game.setState('dungeon');
  },

  finish(scene) {
    const gs=Game.gs;
    gs.meta.bestFloor=Math.max(gs.meta.bestFloor,gs.floor);
    if(scene==='victory' && !gs.run.partial) {
      const key=gs.run.veteran?'veteranTime':'classicTime';
      gs.meta[key]=Math.min(gs.meta[key] || Infinity,gs.time);
    }
    gs.hasSave=false;
    Game.setState(scene);
    if(scene==='gameOver') Sound.play('game_over');
    try {
      localStorage.removeItem('dok_save');
      localStorage.setItem('dok_meta',JSON.stringify(gs.meta));
    } catch { /* Storage is optional. */ }
  },

  saveGame() {
    const gs=Game.gs;
    if(!gs || !['dungeon','levelUp','inventory','map'].includes(gs.scene)) return;
    gs.autosave=0;
    const {player,floor,map,revealed,rooms,enemies,items}=gs;
    try {
      localStorage.setItem('dok_save',JSON.stringify({version:6,trial:gs.trial,gate:gs.gate,player,floor,rooms,enemies,items,shots:gs.shots,
        shrine:gs.shrine,pin:gs.pin,run:gs.run,time:gs.time,
        map:map.map(r=>Array.from(r)),revealed:revealed.map(r=>Array.from(r))}));
      localStorage.setItem('dok_meta',JSON.stringify(gs.meta));
      gs.hasSave=true;
      gs.storageWarning=false;
      return true;
    } catch {
      if(!gs.storageWarning) UI.notify(gs,'Storage unavailable  ·  Run unsaved');
      gs.storageWarning=true;
      return false;
    }
  },

  loadGame() {
    const gs=Game.gs;
    try {
      const {version,player,floor,map,revealed,rooms,enemies,items,shots=[],
        trial=null,gate=null,shrine=null,pin=null,run=null,time=0}=JSON.parse(localStorage.getItem('dok_save'));
      if(!version) {
        // Translate old action counts into seconds on the first resume.
        for(const status of Object.values(player.statusEffects)) {
          status.ticks=status.turns;
          status.next=1;
        }
        delete player.statusEffects.regen;
        player.guard=player.blocking?1.6:0;
        for(const stat of ['atk','def']) player.tempBuffs[stat+'Time']=player.tempBuffs[stat+'Turns']*2;
        for(const it of [...items,...player.inventory]) {
          const data=ITEMS_DATA.find(d=>d.id===it.id);
          if(data) it.desc=data.desc;
        }
      }
      Object.assign(gs,{player,floor,map,revealed,rooms,enemies,items,shots,trial,gate,shrine,pin,time,
        run:run || {kills:0,perfect:0,partial:true}});
      gs.ui.veteran=!!run?.veteran;
      Game.ready();
    } catch {
      gs.hasSave=false;
      Game.setState('classSelect');
    }
  },
};
