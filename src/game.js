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
      map:Renderer.drawMap, inventory:Renderer.drawInventory, levelUp:Renderer.drawLevelUp,
      gameOver:Renderer.drawGameOver, victory:Renderer.drawVictory,
    };
    draw[gs.scene](gs);
  },

  step(gs,dt) {
    const p=gs.player;
    gs.time+=dt;
    gs.fade=Math.max(0,gs.fade-dt);
    if(gs.notification) gs.notification.time-=dt;
    gs.effects=gs.effects.filter(f=>(f.time-=dt)>0);
    for(const key of ['skillCd','attackCd','dashCd','invulnerable','guard','flash','swing','chainTime'])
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
      p.dash=Math.max(0,p.dash-dt);
      Combat.fx(gs,p,'trail','#8aeaff',0.32,0.15);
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
    if(action==='attack') UI.attackBuffer=0.16;
    if(action==='skill') Combat.skill(gs);
    if(action==='dash' && !p.dashCd) {
      const dir=UI.direction();
      Combat.onDash(gs);
      p.dashAngle=dir.x||dir.y ? Math.atan2(dir.y,dir.x) : p.facing;
      p.dash=0.15;
      p.invulnerable=0.29;
      p.dashCd=1.45;
      Sound.play('flee');
    }
  },

  handleTap(x,y) {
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
        Renderer.classRects().forEach(({key,top,height})=>{
          if(hit(W/2,top,W-32,height)) Game.selectClass(key);
        });
        if(y>H-54) Game.setState('title');
        break;
      case 'dungeon':
        if(hit(W-41,81,62,62) && (W>=396 || !gs.enemies.some(e=>e.isBoss && e.spotted && e.alive))) Game.setState('map');
        break;
      case 'map':
        Game.resume();
        break;
      case 'inventory': {
        if(y<50) { Game.resume(); break; }
        const sel=gs.ui.inventorySelect;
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
        if(hit(W/2,H*(gs.scene==='victory'?0.56:0.79),160,42)) Game.setState('classSelect');
        break;
    }
  },

  pause() {
    if(Game.gs?.scene!=='dungeon') return;
    Game.gs.ui.inventorySelect=-1;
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
    gs.time=0;
    Game.enterFloor(1);
  },

  enterFloor(floor) {
    const gs=Game.gs;
    const {map,revealed,rooms,enemies,items,startX,startY}=Dungeon.generate(floor);
    Object.assign(gs,{floor,map,revealed,rooms,enemies,items,shots:[]});
    Object.assign(gs.player,{x:startX,y:startY,dash:0,invulnerable:0.6,chain:0,chainTime:0,swing:0});
    Game.ready();
    UI.notify(gs,floor===1?'Hold Attack  ·  Dash out of red circles':
      'Floor '+floor+'  ·  '+Dungeon.theme(floor).name,3);
    Game.saveGame();
  },

  ready() {
    const gs=Game.gs;
    const p=gs.player;
    gs.tileX=gs.tileY=null;
    gs.effects=[];
    gs.shots??=[];
    gs.fade=0.25;
    gs.notification=null;
    Object.assign(p,{flash:0,stride:0,walking:false});
    for(const key of ['facing','dash','dashCd','attackCd','guard','invulnerable','chain','chainTime','swing']) p[key]??=0;
    p.regenTime??=1;
    p.bonusHp??=0;
    Dungeon.explore(gs);
    Game.pickup(gs);
    Game.setState('dungeon');
  },

  finish(scene) {
    const gs=Game.gs;
    gs.meta.bestFloor=Math.max(gs.meta.bestFloor,gs.floor);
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
      localStorage.setItem('dok_save',JSON.stringify({version:4,player,floor,rooms,enemies,items,shots:gs.shots,
        map:map.map(r=>Array.from(r)),revealed:revealed.map(r=>Array.from(r))}));
      localStorage.setItem('dok_meta',JSON.stringify(gs.meta));
      gs.hasSave=true;
    } catch {
      if(!gs.storageWarning) UI.notify(gs,'Storage unavailable  ·  Run unsaved');
      gs.storageWarning=true;
    }
  },

  loadGame() {
    const gs=Game.gs;
    try {
      const {version,player,floor,map,revealed,rooms,enemies,items,shots=[]}=JSON.parse(localStorage.getItem('dok_save'));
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
      Object.assign(gs,{player,floor,map,revealed,rooms,enemies,items,shots});
      Game.ready();
    } catch {
      gs.hasSave=false;
      Game.setState('classSelect');
    }
  },
};
