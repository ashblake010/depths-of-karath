// ── Renderer Module ────────────────────────────────────────────────────────
const Renderer = {
  IMGS: {}, loaded: 0, total: 27,
  canvas: null, ctx: null,

  loadSprites() {
    const all = { ...PLAYER_SPRITES, ...ENEMY_SPRITES, ...BOSS_SPRITES, ...ITEM_SPRITES, ...TILE_SPRITES };
    Renderer.total = Object.keys(all).length;
    Art.load();
    for(const [k, b64] of Object.entries(all)) {
      const img = new Image();
      img.onload  = () => {
        if(!(k in TILE_SPRITES)) Renderer.IMGS[k]=Renderer.cutout(img);
        Renderer.loaded++;
      };
      img.onerror = () => { Renderer.loaded++; };
      img.src = 'data:image/png;base64,' + b64;
      Renderer.IMGS[k] = img;
    }
  },

  // ── Utility ────────────────────────────────────────────────────────────────
  clear(color = '#000') {
    const { ctx, canvas } = Renderer;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  },

  text(txt, x, y, size = 14, color = '#fff', align = 'left') {
    const { ctx } = Renderer;
    ctx.font = `${size}px monospace`; ctx.fillStyle = color; ctx.textAlign = align;
    ctx.fillText(String(txt), x, y); ctx.textAlign = 'left';
  },

  rect(x, y, w, h, color, alpha = 1) {
    const { ctx } = Renderer;
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  },

  roundRect(x, y, w, h, r, color) {
    const { ctx } = Renderer;
    ctx.fillStyle = color; ctx.beginPath();
    ctx.roundRect(x, y, w, h, r); ctx.fill();
  },

  bar(x, y, w, h, val, max, fg, bg = '#222') {
    Renderer.rect(x, y, w, h, bg);
    if(max > 0) Renderer.rect(x, y, Math.max(0, Math.floor(w * (val / max))), h, fg);
  },

  // ── Sprite drawing with pixel-perfect rendering ───────────────────────────
  drawSprite(key, dx, dy, dw, dh, flashAlpha = 0, glowColor = null) {
    const { ctx } = Renderer;
    const img = Art.frames[key] || Renderer.IMGS[key];
    if(!img || !img.width) return;
    ctx.imageSmoothingEnabled = !!Art.frames[key];

    // Glow/shadow under sprite
    if(glowColor) {
      ctx.shadowColor  = glowColor;
      ctx.shadowBlur   = 8;
    }

    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;

    if(flashAlpha>0) {
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=flashAlpha;
      ctx.drawImage(img,dx,dy,dw,dh);
      ctx.restore();
    }
  },

  // Fade the near-black matte around the original sprite artwork once at load.
  cutout(img) {
    const sprite=document.createElement('canvas');
    sprite.width=img.width; sprite.height=img.height;
    const ctx=sprite.getContext('2d');
    ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,img.width,img.height);
    const d=pixels.data;
    for(let i=0;i<d.length;i+=4) {
      const light=Math.max(d[i],d[i+1],d[i+2]);
      d[i+3]*=Math.min(1,Math.max(0,(light-12)/16));
      d[i]*=1.38; d[i+1]*=1.38; d[i+2]*=1.38;
    }
    ctx.putImageData(pixels,0,0);
    return sprite;
  },

  heading(text,x,y,size,color='#ffe6b4',face='serif') {
    const {ctx}=Renderer;
    ctx.textAlign='center';
    ctx.fillStyle=color;
    ctx.font='bold '+size+'px '+face;
    ctx.fillText(text,x,y);
    ctx.textAlign='left';
  },

  glow(x,y,r,color) {
    const {ctx}=Renderer;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color); g.addColorStop(1,'transparent');
    ctx.fillStyle=g; ctx.fillRect(x-r,y-r,r*2,r*2);
  },

  drawTitle(gs) {
    const {canvas,ctx}=Renderer, W=canvas.width,H=canvas.height;
    const mid=W/2, t=performance.now()/1000;
    Art.backdrop(W,H,t);
    const size=Math.min(W*0.185,H*0.114), base=H*0.164;
    ctx.save();
    ctx.shadowColor='#060417'; ctx.shadowBlur=6;
    Renderer.heading('D E P T H S   O F',mid,base-size*0.83,Math.round(size*0.23),'#ffe7aa');
    Renderer.heading('KARATH',mid,base+4,size,'#351122');
    Renderer.heading('KARATH',mid,base+2,size,'#893f23');
    ctx.shadowBlur=0;
    Renderer.heading('KARATH',mid,base,size,Art.gradient(base-size*0.65,size*0.65,
      '#fffada','#ffe49a','#cf8136','#ffe8a0'));
    const y=base+size*0.32;
    Renderer.heading('R I F T   T R I A L S',mid,y,Math.round(size*0.18),'#a7fff0','monospace');
    for(const side of [-1,1]) {
      Renderer.rect(mid+side*size*1.5-size*0.29,y-4,size*0.58,1,'#cea25c');
      Renderer.heading('◆',mid+side*size*1.86,y,9,'#ffe1a4');
    }
    ctx.restore();
    const top=H*0.69;
    Art.plate(mid-104,top,208,48,Art.gradient(top,48,'#ffedb1','#e9aa56','#c77933'),'#ffe29a');
    Renderer.heading('NEW RUN',mid,top+30,18,'#331a17');
    for(const s of [-1,1]) Renderer.heading('◆',mid+s*80,top+28,12,'#8a431e');
    if(gs.hasSave) {
      Art.plate(mid-104,top+58,208,44,'#0b1524ef','#dbb678');
      Renderer.heading('CONTINUE',mid,top+86,16,'#fff1cc');
    }
    const info=gs.meta.runsPlayed ? 'BEST FLOOR  '+gs.meta.bestFloor+'    /    KILLS  '+gs.meta.totalKills :
      '10 FLOORS   /   3 RIFTS   /   3 WARDENS';
    Renderer.text(info,mid,H*0.95,11,'#e4cfb7','center');
  },

  classRects() {
    const H=Renderer.canvas.height, height=Math.min(178,(H-154)/3);
    return Object.keys(CLASSES).map((key,i)=>({key,height,top:(H-height*3-24)/2+8+i*(height+12)}));
  },

  drawClassSelect(gs) {
    const {canvas}=Renderer,W=canvas.width,H=canvas.height;
    Art.backdrop(W,H,0,true);
    const cards=Renderer.classRects();
    Renderer.heading('Choose your class',W/2,cards[0].top-36,26);
    const mode=gs.ui.veteran?'Veteran  ·  Faster foes, harder hits':'Classic  ·  Standard difficulty';
    Renderer.text(mode,W/2,cards[0].top-12,12,'#c8bad5','center');
    cards.forEach(({key,top,height},i)=>{
      const cls=CLASSES[key], color=['#ffbf82','#d5a7ff','#98e5ff'][i];
      const size=Math.min(height-14,W*0.31), x=22+size, mid=top+height/2;
      Art.plate(16,top,W-32,height,Art.gradient(top,height,'#292237ef','#10101eee'),color+'95');
      Renderer.rect(16,top+8,3,height-16,color);
      Renderer.glow(20+size/2,mid,size*0.62,color+'42');
      Renderer.drawSprite(key,20,mid-size/2,size,size);
      Renderer.heading(cls.name,x+cls.name.length*5,mid-29,20,color);
      Renderer.text(cls.desc,x,mid-13,12,'#faf0ec');
      Renderer.text('HP '+cls.baseHp+'  ATK '+cls.baseAtk+'  DEF '+cls.baseDef,x,mid+5,11,'#b2a9c3');
      Renderer.text(cls.skill.name+'  /  '+cls.skill.cd+'s',x,mid+26,12,color);
      Renderer.text(cls.skill.desc,x,mid+42,11,'#f2dfe4');
    });
    for(const [i,label] of ['‹ BACK','CLASSIC','VETERAN'].entries()) {
      const selected=i===(gs.ui.veteran?2:1);
      Renderer.roundRect(i*W/3+5,H-51,W/3-10,42,6,selected?'#f1bf78':'#342940');
      Renderer.heading(label,(i+0.5)*W/3,H-25,13,selected?'#291d26':'#e3cfe5','monospace');
    }
  },

  drawHUD(gs) {
    const {canvas,ctx}=Renderer, W=canvas.width, p=gs.player;
    Renderer.rect(0,0,W,73,Art.gradient(0,73,'#292439','#100e20'));
    Renderer.glow(30,33,32,'#e8995c70');
    Renderer.rect(0,72,W,1,'#ae814f');
    Renderer.drawSprite(p.classId,6,9,50,50);
    Renderer.text('LV '+p.level+'  '+p.name,60,22,12,'#ffe2b4');
    Renderer.text(p.hp+' / '+p.maxHp, W-76,22,12,'#ffd8d8','right');
    Renderer.bar(60,29,W-136,9,p.hp,p.maxHp,p.flash?'#ffd6c9':Art.gradient(29,9,'#ffab8d','#f34148','#a51d38'),'#492837');
    Renderer.bar(60,42,W-136,4,p.xp,p.xpNext,'#70d4d2','#2c3c4a');
    Renderer.text('FLOOR '+gs.floor+'   ATK '+Player.getEffectiveAtk(p)+'   DEF '+Player.getEffectiveDef(p),
      60,62,11,'#c3b9d4');
    // Two gold marks mean the next connected attack is a finisher.
    for(let i=0;i<2;i++) {
      Renderer.rect(18+i*13,60,10,4,p.chain>i?'#ffc85d':'#53445c');
    }
    const boss=gs.enemies.find(e=>e.isBoss && e.spotted && e.alive);
    if(boss) {
      const y=W<462 && gs.player.pendingPoints?133:92;
      Renderer.rect(W/2-119,y-14,238,30,'#130e19',0.94);
      const w=boss.windup;
      const caption=w?.inner ? 'DARK NOVA  ·  Safe inside' : w?.name || boss.name+(boss.inPhase2?' II':'');
      Renderer.text(caption,W/2,y,12,'#ffcb9a','center');
      Renderer.bar(W/2-110,y+6,220,5,boss.hp,boss.maxHp,'#f37557','#491b2a');
    }
    if(gs.trial && !boss) {
      const wave=gs.trial.wave;
      const label=gs.trial.spawns?'INCOMING':gs.enemies.length+' LEFT';
      const x=p.pendingPoints?112:10;
      Art.plate(x,82,134,28,'#190f29df','#9466c9');
      Renderer.text('RIFT '+wave+'/3  '+label,x+67,100,11,'#e9c3ff','center');
    }
    const statuses=Object.keys(p.statusEffects);
    if(p.guard>0) statuses.push('guard');
    if(p.critNext) statuses.push('crit');
    if(statuses.length) {
      ctx.save();
      ctx.shadowBlur=3; ctx.shadowColor='#000';
      Renderer.heading(statuses.join(' ').toUpperCase(),W/2,gs.centerY-34,11,'#bafaca','monospace');
      ctx.restore();
    }
  },

  circle(x,y,r,color,width=2,portion=1,fill=null) {
    const {ctx}=Renderer;
    ctx.beginPath();
    ctx.arc(x,y,r,-Math.PI/2,2*Math.PI*portion-Math.PI/2);
    if(fill) { ctx.fillStyle=fill; ctx.fill(); }
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
  },

  drawDungeon(gs) {
    const {canvas,ctx}=Renderer, W=canvas.width,H=canvas.height;
    const {player:p,map,revealed,enemies,items}=gs;
    const theme=Scenery.prepare(gs.trial?10:gs.floor);
    const compact=Game.compactLayout(W,H);
    const panel=compact?0:H<=520?140:Math.min(194,Math.max(165,H*0.235));
    const bottom=H-panel, cy=gs.centerY=Math.round((73+bottom)/2);
    const tile=Math.round(Math.min(54,W/10.5,(bottom-73)/8.3));
    const ox=Math.round(W/2-p.x*tile), oy=Math.round(cy-p.y*tile);
    const sx=a=>Math.round(ox+a.x*tile), sy=a=>Math.round(oy+a.y*tile);
    const fixtures=[];
    let exit=null;
    Renderer.clear(gs.trial?'#110824':'#060712');
    Renderer.glow(W/2,cy,tile*7,gs.trial?'#8a45ef9a':theme.halo+'24');
    ctx.save();
    ctx.beginPath(); ctx.rect(0,73,W,bottom-73); ctx.clip();
    ctx.imageSmoothingEnabled=false;
    for(let y=Math.max(0,Math.floor((73-oy)/tile));y<=Math.min(49,Math.ceil((bottom-oy)/tile));y++) {
      for(let x=Math.max(0,Math.floor(-ox/tile));x<=Math.min(49,Math.ceil((W-ox)/tile));x++) {
        if(!revealed[y][x]) continue;
        const left=Math.round(ox+(x-0.5)*tile), top=Math.round(oy+(y-0.5)*tile);
        const dist=Math.hypot(x-p.x,y-p.y);
        const lit=gs.visible[y*Dungeon.MAP_W+x];
        const light=lit ? Math.max(0.26,1.08-dist/7.7) : 0.16;
        const hash=(x*37+y*17+x*y*13+gs.floor*11);
        if(map[y][x]===T.WALL) {
          const south=Dungeon.walkable(map,x,y+1);
          const west=Dungeon.walkable(map,x-1,y), east=Dungeon.walkable(map,x+1,y);
          const north=Dungeon.walkable(map,x,y-1);
          if(!south && !west && !east && !north) continue;
          ctx.globalAlpha=Math.min(1,light*1.25);
          const rise=Math.ceil(tile*0.3);
          const extra=south?rise:0;
          ctx.drawImage(Scenery.walls[hash%8],left,top-extra,tile,tile+extra);
          ctx.fillStyle=theme.trim;
          ctx.fillRect(left,top-extra,tile,2);
          ctx.fillStyle='#06051988';
          ctx.fillRect(left,top-extra+2,tile,Math.round(tile*0.15));
          ctx.globalAlpha=1;
          if(lit) {
            const corner=south && (!Dungeon.walkable(map,x-1,y+1) || !Dungeon.walkable(map,x+1,y+1));
            const kind=corner?0:south && x%4===0?1:south && x%2===0?2:
              (west || east) && y%5===0?1:north && x%5===0?3:-1;
            if(kind>=0) fixtures.push({x:left+tile/2,y:top+tile/2,kind,light});
          }
        } else {
          ctx.globalAlpha=Math.min(1,light);
          ctx.drawImage(Scenery.ground[hash%12],left,top,tile,tile);
          ctx.globalAlpha=1;
          if(map[y-1]?.[x]===T.WALL) Renderer.rect(left,top,tile,Math.ceil(tile/5),'#080716',0.32);
          if(map[y][x-1]===T.WALL) Renderer.rect(left,top,Math.ceil(tile/9),tile,'#080716',0.2);
          if(lit && map[y][x]===T.STAIRS) exit={x,y};
        }
      }
    }
    Scenery.dressing(gs,fixtures,tile,theme);
    Scenery.sigils(gs,ox,oy,tile);
    Art.motes(W,73,bottom-73,gs.time,theme.halo,gs.trial?60:24);
    Renderer.glow(W/2,cy,tile*4.8,theme.halo+'29');
    if(gs.shrine && gs.visible[gs.shrine.y*Dungeon.MAP_W+gs.shrine.x]) {
      Renderer.drawShrine(gs,sx(gs.shrine),sy(gs.shrine),tile);
    }
    if(exit) Scenery.exit(sx(exit),sy(exit),tile,enemies.some(e=>e.isBoss && e.alive),gs.time);
    Scenery.rift(gs,sx,sy,tile);
    Atlas.trail(gs,sx,sy,tile);
    for(const item of items) {
      if(item.picked || !gs.visible[item.y*Dungeon.MAP_W+item.x]) continue;
      const x=sx(item), y=sy(item)+2*Math.sin(gs.time*3);
      Renderer.glow(x,y,tile*0.7,RARITY_COLOR[item.rarity]+'9');
      Renderer.drawSprite(item.icon,x-tile*0.38,y-tile*0.38,tile*0.76,tile*0.76);
    }
    const visible=enemies.filter(e=>e.alive && Combat.distance(e,p)<=Dungeon.VISION+0.4 &&
      (gs.visible[Math.round(e.y)*Dungeon.MAP_W+Math.round(e.x)] || Dungeon.clearPath(map,p,e)));
    for(const e of visible) {
      if(e.windup) Renderer.drawWarning(gs,e,e.windup,sx,sy,tile);
      if(e.mark) Renderer.drawWarning(gs,e,e.mark,sx,sy,tile);
    }
    for(const e of visible) {
      const x=sx(e),y=sy(e)+(e.walking?Math.sin(gs.time*14+e.x)*1.8:Math.sin(gs.time*3+e.x));
      const size=tile*(e.isBoss?1.95:e.isWarden?1.58:1.15);
      if(e.isWarden) {
        Renderer.glow(x,y,tile,'#57eec86b');
        Renderer.heading(e.name,x,y-size/2-13,11,'#a1ffe5','monospace');
      }
      let key=e.sprite;
      if(e.isWarden && Art.frames['warden'+gs.floor]) key='warden'+gs.floor;
      if(key==='knight' && !Art.frames.knight) key='karath';
      const facesRight=e.isWarden || e.isBoss;
      Art.actor(key,x,y,size,(p.x>e.x)!==facesRight,e.flash?0.95:0,
        e.stun?'#9af':e.windup?'#f33':e.isBoss?'#f64':null);
      if(!e.isBoss) Renderer.bar(x-size/2,y-size/2-6,size,4,e.hp,e.maxHp,e.stun?'#9eeaff':e.isWarden?'#75ffdc':'#ff7469','#401421');
      if(e.stun) Renderer.text('STUN',x,y-size/2-10,10,'#acf','center');
    }
    const lunge=p.swing>0 ? Math.sin(p.swing/0.14*Math.PI)*tile*0.14 : 0;
    const a=sx(p), b=sy(p), bob=p.walking?Math.sin(p.stride*4.83)*2:0;
    const dx=lunge?Math.cos(p.swingAngle)*lunge:0, dy=lunge?Math.sin(p.swingAngle)*lunge:0;
    Renderer.circle(a,b+tile*0.28,tile*0.34,'#7cd6df',1,1,'#09091b99');
    Art.actor(p.classId,a+dx,b-tile*0.1+bob+dy,tile*1.39,
      Math.cos(p.swing?p.swingAngle:p.facing)<0,p.flash?1:0,p.flash?'#f43':'#8ccfff');
    if(p.relics.includes(9) && !p.aegisCd) Renderer.circle(a,b,tile*0.76,'#d6a6ff',1.6,1,'#9a52ff19');
    if(p.guard) Renderer.circle(a,b,tile*0.71,'#7af6ff',2,1,'#96e5ff22');
    if(p.chain===2) {
      Renderer.circle(a,b+tile*0.28,tile*0.42,'#ffc85d',2,Math.min(1,p.chainTime/1.4));
    }
    if(p.wispRank) {
      const wisp=Hunts.companion(gs);
      Renderer.drawWisp(gs,sx(wisp),sy(wisp),tile);
    }
    for(const shot of gs.shots) {
      const x=sx(shot),y=sy(shot);
      Renderer.glow(x,y,tile*0.57,shot.color);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.atan2(shot.vy,shot.vx));
      Renderer.rect(-tile*0.63,-2,tile*0.65,4,shot.color,0.72);
      ctx.rotate(Math.PI/4);
      Renderer.rect(-6,-6,12,12,shot.color);
      Renderer.rect(-3,-3,6,6,'#fff4d3');
      ctx.restore();
    }
    for(const f of gs.effects) Renderer.drawEffect(f,sx(f),sy(f),tile);
    // Preserve the playable center while showing threats outside a short
    // viewport. Only already visible foes can trigger an edge marker.
    for(const e of visible) {
      if(!e.windup && !e.rush) continue;
      const x=sx(e), y=sy(e);
      if(x>=0 && x<=W && y>=73 && y<=bottom) continue;
      const edgeX=Math.max(15,Math.min(W-15,x));
      const edgeY=Math.max(87,Math.min(bottom-15,y));
      Renderer.circle(edgeX,edgeY,10,'#ffa177',1.5,1,'#8f162a');
      Renderer.heading('!',edgeX,edgeY+5,15,'#fff1cd');
    }
    if(p.flash) {
      const rim=ctx.createRadialGradient(W/2,cy,tile*1.4,W/2,cy,Math.min(W,bottom-73)*0.62);
      rim.addColorStop(0,'#ff263d00'); rim.addColorStop(1,'#ff273b52');
      Renderer.rect(0,73,W,bottom-73,rim,Math.min(1,p.flash/0.15));
    }
    ctx.restore();
    if(gs.fade>0) Renderer.rect(0,73,W,bottom-73,'#080811',gs.fade*4);
    if(!compact) {
      Renderer.rect(0,bottom,W,panel,Art.gradient(bottom,panel,'#282137','#110f1e','#090814'));
      Renderer.rect(0,bottom,W,1,'#b18150');
    }
    Renderer.drawHUD(gs);
    const bossActive=enemies.some(e=>e.isBoss && e.spotted && e.alive);
    if(!bossActive || W>=396) Atlas.grid(gs,W-72,81,62);
    if(gs.shrine && !gs.shrine.cleared && !p.pendingPoints && !bossActive && !compact) {
      Renderer.roundRect(9,82,112,26,6,'#0b1920e6');
      Renderer.text('◇  Hunt Warden',65,99,11,'#83ffde','center');
    }
    if(Rifts.near(gs) && !compact && !gs.storageWarning) {
      const spec=Rifts.trials[gs.floor];
      Art.plate(W/2-143,bottom-53,286,44,'#1c102feb','#c495ec');
      Renderer.heading('Optional rift   ·   3 waves',W/2,bottom-35,14,'#fff2d6');
      Renderer.text(spec.name+'  /  '+spec.reward,W/2,bottom-19,11,'#eac1ff','center');
    } else if(gs.notification?.time>0 && !compact) {
      const y=bottom-22;
      const width=Math.min(W-16,gs.notification.text.length*7.4+30);
      Renderer.roundRect((W-width)/2,y-16,width,28,6,'#0d0b18ee');
      Renderer.text(gs.notification.text,W/2,y+3,Math.min(12,(W-30)/(gs.notification.text.length*0.61)),'#ffdb98','center');
    }
  },

  drawWarning(gs,e,w,sx,sy,tile) {
    const {ctx}=Renderer;
    const progress=1-w.time/w.duration;
    if(w.length) {
      ctx.save();
      ctx.translate(sx(e),sy(e));
      ctx.rotate(w.angle);
      const width=w.radius*tile, length=w.length*tile;
      Renderer.rect(0,-width,length,2*width,'#fb433d',0.3);
      Renderer.rect(0,-width,length*progress,3,'#ffd08b');
      Renderer.rect(0,width-3,length*progress,3,'#ffd08b');
      ctx.strokeStyle='#fff2d9'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(length-10,-8); ctx.lineTo(length,0);
      ctx.lineTo(length-10,8); ctx.stroke();
      ctx.restore();
      return;
    }
    if(w.angles?.length) {
      ctx.save();
      ctx.translate(sx(e),sy(e));
      for(const angle of w.angles) {
        const dx=Math.cos(angle), dy=Math.sin(angle);
        let length=0;
        while(length<7 && Dungeon.fits(gs.map,e.x+dx*length,e.y+dy*length,0.09)) length+=0.12;
        ctx.save();
        ctx.rotate(angle);
        const width=tile*0.78;
        Renderer.rect(0,-width/2,length*tile,width,'#ff5151',0.14+0.12*progress);
        ctx.setLineDash([5,4]);
        ctx.lineWidth=2; ctx.strokeStyle='#ff9486';
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(length*tile,0); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      Renderer.circle(sx(e),sy(e),tile*(e.isBoss?0.88:0.63),'#ffe19d',3,progress);
      return;
    }
    const x=sx(w),y=sy(w),r=w.radius*tile;
    if(w===e.mark) {
      Renderer.circle(x,y,r,'#ff6aab',2,1,'#dd216a66');
      Renderer.circle(x,y,r*(1-progress),'#ffc5e1',2);
      Renderer.heading('MOVE',x,y-r-7,12,'#ffafd5','monospace');
      return;
    }
    if(w.inner) {
      ctx.fillStyle='#ff355e52';
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.arc(x,y,w.inner*tile,0,Math.PI*2,true);
      ctx.fill('evenodd');
      Renderer.circle(x,y,w.inner*tile,'#84ffdf',2,1,'#49ffe125');
      Renderer.circle(x,y,r,'#ff6781',1);
    } else Renderer.circle(x,y,r,'#ff655f',1,1,'#fa31394f');
    Renderer.circle(x,y,r,'#ffcf96',3,progress);
    Renderer.text('!',x,y-r-4,14,'#ffb498','center');
  },

  drawEffect(f,x,y,tile) {
    const {ctx}=Renderer, u=1-f.time/f.duration, r=tile*f.radius;
    ctx.save();
    ctx.translate(x,y);
    ctx.globalAlpha=Math.min(1,(1-u)*2);
    ctx.strokeStyle=ctx.fillStyle=f.color;
    if(f.type==='label') {
      ctx.shadowColor='#090511'; ctx.shadowBlur=4;
      Renderer.heading(f.text,0,-tile*0.72-u*26,15,f.color,'monospace');
    } else if(f.type==='ring') {
      Renderer.circle(0,0,r*(0.18+0.82*u),f.color,4-3*u,1,f.color+'24');
    } else if(f.type==='trail') {
      ctx.globalAlpha*=0.47*(1-u);
      ctx.rotate(f.angle);
      ctx.fillRect(-r*2,-1,r*3,3);
      for(const side of [-1,1]) ctx.fillRect(-r,side*r*0.67,r*1.7,2);
    } else if(f.type==='sparks') {
      for(let i=0;i<9;i++) {
        ctx.rotate(2*Math.PI/9);
        ctx.fillRect(r*u,0,3+(i%3)*3*(1-u),2.5);
      }
    } else {
      ctx.rotate(f.angle);
      ctx.shadowColor=f.color; ctx.shadowBlur=6;
      if(f.type==='slash') {
        if(f.reverse) ctx.scale(1,-1);
        const tip=f.arc*(2*u-1);
        // A tapered sweep with a bright leading edge and trailing sparks.
        const tail=tip-Math.min(1.85,f.arc*(0.3+u));
        ctx.beginPath();
        ctx.arc(0,0,r*0.93,tail,tip);
        for(let i=0;i<=8;i++) {
          const a=tip+(tail-tip)*i/8;
          const radius=r*(0.72+0.21*i/8);
          ctx.lineTo(radius*Math.cos(a),radius*Math.sin(a));
        }
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0,0,r*0.94,tail,tip);
        ctx.strokeStyle='#fff9ce'; ctx.lineWidth=2; ctx.stroke();
        ctx.rotate(tip);
        ctx.fillStyle='#fffbe2';
        ctx.fillRect(r*0.82,-2,r*0.21,3);
        ctx.fillRect(r*0.91,-5,2,10);
      } else {
        ctx.beginPath(); ctx.moveTo(0,0);
        for(let i=1;i<8;i++) ctx.lineTo(r*i/8,Math.sin(i*4+u*12)*4);
        ctx.lineTo(r,0); ctx.lineWidth=4; ctx.stroke();
        ctx.strokeStyle='#f1fbff'; ctx.lineWidth=1.5; ctx.stroke();
        ctx.translate(r,0); ctx.rotate(Math.PI/4);
        ctx.fillRect(-4,-4,8,8);
      }
    }
    ctx.restore();
  },
  drawShrine(gs,x,y,tile) {
    const {ctx}=Renderer;
    const active=!gs.shrine.cleared;
    const color=active?'#77ffdb':'#8a879f';
    ctx.save();
    ctx.translate(x,y);
    Renderer.glow(0,0,tile*2,active?'#30e0cc68':'#16122788');
    const radius=tile*1.18;
    Renderer.circle(0,0,radius,color,1,1,'#07121b70');
    Renderer.circle(0,0,radius*0.83,color,1);
    for(let i=0;i<16;i++) {
      ctx.rotate(Math.PI/8);
      const length=i%4===3?tile*0.28:tile*0.1;
      Renderer.rect(-1,radius-length,2,length,color);
      if(i%4===3) {
        Renderer.rect(-5,radius-4,10,10,'#141622');
        Renderer.rect(-3,radius-3,6,6,color);
        if(active) Renderer.glow(0,radius,tile*0.48,'#77ffdbad');
      }
    }
    if(active) {
      for(let i=0;i<10;i++) {
        const a=i*2.4+gs.time*0.5, t=(i*0.37+gs.time*0.5)%1;
        Renderer.rect(Math.cos(a)*radius,-t*tile+Math.sin(a)*radius,2,3,color,1-t);
      }
    }
    ctx.restore();
  },

  drawWisp(gs,x,y,tile) {
    const {ctx}=Renderer, n=gs.player.wispRank;
    const unit=Math.max(1.3,tile/21);
    const color=n===3?'#ffc876':'#74ffe6';
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));
    Renderer.glow(0,0,tile*0.64,color+'9a');
    ctx.scale(unit,unit);
    const flap=1+Math.sin(gs.time*12)*1.6;
    for(const side of [-1,1]) {
      ctx.save();
      ctx.scale(side,1);
      Renderer.rect(2,-flap,4,2,'#65b9d6');
      Renderer.rect(4,-flap-1,3,1,'#bafaff');
      if(n>1) Renderer.rect(3,2,2,1,color);
      ctx.restore();
    }
    Renderer.rect(-2,-3,4,6,'#112034');
    Renderer.rect(-3,-2,6,4,'#112034');
    Renderer.rect(-2,-2,4,4,color);
    Renderer.rect(-1,-3,2,6,color);
    Renderer.rect(-1.5,-1,1,1.5,'#132744');
    Renderer.rect(0.5,-1,1,1.5,'#132744');
    Renderer.rect(-1,3,2,1,'#cafff4');
    if(n===3) {
      for(const i of [-2,0,2]) Renderer.rect(i-0.5,-5,1,2,'#ffe5a3');
      Renderer.rect(-2.5,-4,5,1,'#ffc477');
    }
    ctx.restore();
  },

  // ── Level Up Screen ───────────────────────────────────────────────────────
  drawLevelUp(gs) {
    const { canvas } = Renderer;
    const W = canvas.width, H = canvas.height;
    Renderer.clear('#03001a');
    const p = gs.player;

    Art.backdrop(W,H,0,true);
    const size=Math.min(94,H*0.14);
    Renderer.glow(W/2,H*0.115,size,'#673655');
    Renderer.drawSprite(p.classId,W/2-size/2,H*0.115-size/2,size,size);
    Renderer.heading('Level '+p.level,W/2,H*0.24,24,'#ffdf9c');
    Renderer.text(p.pendingPoints+' points available',W/2,H*0.29,13,'#f5d9eb','center');

    const opts = [
      { label: `HP  +10`, sub: `${p.maxHp} → ${p.maxHp+10}`, stat: 'hp', color: '#84e4ac' },
      { label: `ATK +2`,  sub: `${Player.getEffectiveAtk(p)} → ${Player.getEffectiveAtk(p)+2}`, stat: 'atk', color: '#ffb277' },
      { label: `DEF +1`,  sub: `${Player.getEffectiveDef(p)} → ${Player.getEffectiveDef(p)+1}`, stat: 'def', color: '#8acbff' },
    ];
    opts.forEach((o, i) => {
      const by = H*0.36 + i*72;
      Art.plate(W/2-115,by,230,58,'#151222ee',o.color);
      Renderer.text(o.label, W/2, by+24, 18, o.color, 'center');
      Renderer.text(o.sub,   W/2, by+44, 12, '#e3d7e3', 'center');
    });
    Renderer.text('‹  RESUME', W/2, H-28, 14, '#cda', 'center');
  },

  // ── Inventory ─────────────────────────────────────────────────────────────
  drawInventory(gs) {
    const { canvas, ctx } = Renderer;
    const W = canvas.width, H = canvas.height;
    Art.backdrop(W,H,0,true);
    const p = gs.player;

    const saveLabel=gs.ui.saveFailed?'RETRY SAVE':'SAVE & EXIT';
    for(const [start,width,label] of [[0,0.27,Sound.enabled?'SFX ON':'SFX OFF'],
      [0.27,0.46,'RESUME'],[0.73,0.27,saveLabel]]) {
      const active=label==='RESUME';
      Renderer.roundRect(start*W+4,4,width*W-8,39,5,active?'#efbf79':'#342940');
      Renderer.heading(label,(start+width/2)*W,28,active?14:11,active?'#2c1920':'#e7d5ef','monospace');
    }

    // Equipment
    Renderer.text('EQUIPPED', 8, 54, 10, '#baa');
    Renderer.text((gs.run.veteran?'VETERAN':'CLASSIC')+'  /  '+Renderer.clock(gs.time)+'  /  WISP '+p.wispRank,
      W-10,54,10,'#8aeadd','right');
    ['weapon','armor','ring'].forEach((slot, i) => {
      const it = p.equipment[slot];
      const by = 56 + i * 28;
      ctx.fillStyle = '#181527ed'; ctx.fillRect(8, by, W-16, 26);
      ctx.strokeStyle = '#453446'; ctx.lineWidth = 1; ctx.strokeRect(8, by, W-16, 26);
      Renderer.text(slot.toUpperCase(), 14, by+17, 10, '#d1badc');
      if(it) {
        const iimg = Renderer.IMGS[it.icon];
        if(iimg) { ctx.imageSmoothingEnabled=false; ctx.drawImage(iimg, 54, by+4, 18, 18); }
        Renderer.text(it.name, 76, by+17, 11, RARITY_COLOR[it.rarity]);
        Renderer.text(`A:${it.atk||0} D:${it.def||0}`, W-15, by+17, 10, '#c6bcd2', 'right');
      } else {
        Renderer.text('—', 54, by+17, 11, '#aaa');
      }
    });

    // Bag
    const bagY = 149;
    Renderer.text(`BAG  ${p.inventory.length}/15`, 8, bagY, 10, '#baa');
    const sel = gs.ui.inventorySelect;
    p.inventory.forEach((it, i) => {
      const bx = 8 + (i%2) * ((W-16)/2);
      const by = 154 + Math.floor(i/2)*32;
      const selected = i === sel;
      ctx.fillStyle = selected ? '#382344' : '#110e20ed';
      ctx.fillRect(bx, by, (W-16)/2-2, 30);
      ctx.strokeStyle = selected ? RARITY_COLOR[it.rarity] : '#392f45';
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeRect(bx, by, (W-16)/2-2, 30);
      const iimg = Renderer.IMGS[it.icon];
      if(iimg) { ctx.imageSmoothingEnabled=false; ctx.drawImage(iimg, bx+2, by+4, 18, 18); }
      Renderer.text(it.name, bx+24, by+19, W<365?10:11, RARITY_COLOR[it.rarity]);
    });

    // Selected item detail panel
    if(sel >= 0 && sel < p.inventory.length) {
      const it = p.inventory[sel];
      Renderer.roundRect(7,H-109,W-14,59,6,'#110e20ed');
      const stats=['atk','def','hp'].filter(k=>it[k]).map(k=>
        k.toUpperCase()+' '+(it[k]>0?'+':'')+it[k]).join('   ');
      Renderer.text(it.name,W/2,H-92,14,RARITY_COLOR[it.rarity],'center');
      Renderer.text(RARITY_NAME[it.rarity]+'   '+stats,W/2,H-76,11,'#bbb','center');
      Renderer.text(it.desc,W/2,H-60,Math.min(11,(W-20)/(it.desc.length*0.61)),'#ddd','center');
      Renderer.roundRect(W/2-131,H-48,124,40,5,'#3c3658');
      Renderer.roundRect(W/2+7,H-48,124,40,5,'#472835');
      Renderer.text(it.type==='consumable'?'USE':'EQUIP',W/2-69,H-23,14,'#ebdcff','center');
      Renderer.text('DROP',W/2+69,H-23,14,'#ffbea8','center');
    } else if(gs.trial) {
      const spec=Rifts.trials[gs.floor];
      Renderer.text(spec.name+'  ·  '+spec.reward,W/2,H-75,12,'#f2c0ff','center');
      Art.plate(W/2-127,H-53,254,44,'#391f38','#ce827a');
      Renderer.heading('ABANDON RIFT  /  LOSE REWARD',W/2,H-26,13,'#ffb5ae','monospace');
    } else {
      const finisher={warrior:'Spin and hit every foe in reach',rogue:'Pierce armor with a heavy strike',
        mage:'Chain a bolt to two more foes'}[p.classId];
      const y=Math.min(170+Math.ceil(p.inventory.length/2)*32,H-104);
      Renderer.roundRect(8,y,W-16,98,6,'#1e192d');
      Renderer.text('THIRD HIT  /  '+p.name.toUpperCase(),20,y+19,12,'#ffd28a');
      Renderer.text(finisher,20,y+37,12,'#fff3df');
      if(p.relics.length) {
        p.relics.forEach((floor,i)=>{
          const {name,reward}=Rifts.trials[floor];
          Renderer.text('◆ '+name+'  ·  '+reward,20,y+54+i*16,11,'#e5b1ff');
        });
      } else {
        Renderer.text('Dash just before impact to ready it.',20,y+54,12,'#8aeadd');
        Renderer.text('Hold Attack and slide to Dash or Skill.',20,y+72,11,'#e7def4');
        Renderer.text('Space hit   Shift dash   Z skill   Q heal',20,y+88,11,'#bbafcd');
      }
      if(H-y>144 && p.inventory.length) {
        Renderer.text('Tap an item to inspect it',W/2,y+125,12,'#c6bcd2','center');
      }
    }
  },

  clock(seconds) {
    const whole=Math.floor(seconds);
    return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0');
  },

  drawResult(gs) {
    const {width:w,height:h}=Renderer.canvas;
    const won=gs.scene==='victory';
    const p=gs.player, run=gs.run, x=w/2;
    const color=won?'#ffdc8b':'#ff9588';
    const mode=run.veteran?'VETERAN':'CLASSIC';
    const best=run.veteran?gs.meta.veteranTime:gs.meta.classicTime;
    Renderer.clear('#0e0b15');
    Renderer.glow(x,h*0.24,Math.min(w*0.76,h*0.45),won?'#234650':'#562632');
    Renderer.text(mode+'   /   '+p.name.toUpperCase(),x,h*0.075,12,'#ddbcc7','center');
    const size=Math.min(128,h*0.19);
    Renderer.drawSprite(won?p.classId:'karath',x-size/2,h*0.105,size,size,0,color);
    if(p.wispRank) Renderer.drawWisp(gs,x+size*0.5,h*0.18,40);
    Renderer.heading(won?'Karath defeated':'You fell',x,h*0.365,30,color);
    const sub=won?(best?'Fastest clear  '+Renderer.clock(best):'The Depths are conquered'):
      'Fell to '+(run.cause||'the dungeon');
    Renderer.text(sub,x,h*0.415,13,'#d1becd','center');
    const stats=[['Floor',gs.floor+' / 10'],[run.partial?'Time since update':'Time',Renderer.clock(gs.time)],[run.partial?'Kills since update':'Enemies slain',run.kills],
      ['Perfect dodges',run.perfect],['Wisp rank',p.wispRank+' / 3'],['Rifts cleared',p.relics.length+' / 3']];
    const row=Math.min(38,h*0.055), top=h*0.615-row*3;
    stats.forEach(([name,value],i)=>{
      const y=top+i*row;
      Renderer.rect(x-138,y,276,row-2,i%2?'#211c2e':'#272134');
      Renderer.text(name,x-122,y+row/2+4,13,'#dbd0df');
      Renderer.text(value,x+122,y+row/2+4,14,color,'right');
    });
    Renderer.roundRect(x-101,h*0.83,202,46,6,'#efbf79');
    Renderer.heading('PLAY AGAIN',x,h*0.83+29,15,'#2b1d27','monospace');
  },

  // ── Loading ───────────────────────────────────────────────────────────────
  drawLoading() {
    const { canvas } = Renderer;
    const W = canvas.width, H = canvas.height;
    Renderer.clear('#000');
    Renderer.text('Loading...', W/2, H/2-24, 16, '#666', 'center');
    Renderer.bar(W*0.2, H/2-4, W*0.6, 12, Renderer.loaded, Renderer.total, '#446', '#111');
    Renderer.text(Math.floor(Renderer.loaded/Renderer.total*100)+'%', W/2, H/2+22, 12, '#baa', 'center');
  },
};
