// ── Renderer Module ────────────────────────────────────────────────────────
const Renderer = {
  IMGS: {}, loaded: 0, total: 27,
  canvas: null, ctx: null,

  loadSprites() {
    const all = { ...PLAYER_SPRITES, ...ENEMY_SPRITES, ...BOSS_SPRITES, ...ITEM_SPRITES, ...TILE_SPRITES };
    Renderer.total = Object.keys(all).length;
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
    const img = Renderer.IMGS[key];
    if(!img || !img.width) return;
    ctx.imageSmoothingEnabled = false;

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
    const mid=W/2,t=performance.now()/1000;
    const size=Math.min(W*0.52,H*0.31), base=H*0.615;
    Renderer.clear('#0b0913');
    Renderer.glow(mid,H*0.4,H*0.62,'#392443');
    // Broken arch, sconces and rising embers around Karath.
    ctx.save();
    ctx.translate(mid,base);
    ctx.scale(size/200,size/200);
    for(let i=0;i<18;i++) {
      const a=i*Math.PI/18;
      ctx.save(); ctx.translate(0,-80); ctx.rotate(-a);
      Renderer.rect(116,-19,38,18,i%3?'#33283b':'#3a2b40');
      Renderer.rect(116,-19,3,18,'#a05647');
      ctx.restore();
    }
    for(const side of [-1,1]) {
      ctx.save(); ctx.scale(side,1);
      for(let i=0;i<6;i++) {
        Renderer.rect(115,-80+i*16,39,15,i%2?'#37293a':'#2e2231');
        Renderer.rect(115,-80+i*16,3,15,'#9b5339');
      }
      Renderer.rect(103,-48,32,6,'#995135');
      Renderer.rect(110,-42,18,6,'#5a3430');
      Renderer.glow(119,-62,74,'#ff652595');
      for(let i=0;i<6;i++) Renderer.rect(108+i*2+Math.sin(t*6+i)*2,-53-i*4,
        22-i*3,6,i<3?'#ffe386':'#ff7739');
      ctx.restore();
    }
    Renderer.glow(0,-73,136,'#b63538');
    for(let i=0;i<3;i++) Renderer.rect(-150+i*19,16-i*7,300-i*38,6,['#221a29','#392739','#674039'][i]);
    Renderer.drawSprite('karath',-100,-194+Math.sin(t*2)*3,200,200,0,'#b9453a');
    for(let i=0;i<38;i++) {
      const f=(i*0.367+t*0.16)%1;
      Renderer.rect(Math.sin(i*43)*165+Math.cos(t+i)*5,10-f*225,2,3,'#ffae57',1-f);
    }
    ctx.restore();
    Renderer.heading('D E P T H S   O F',mid,H*0.105,15,'#d3a877','monospace');
    const sizeTitle=Math.min(W*0.183,H*0.11);
    Renderer.heading('KARATH',mid,H*0.222+4,sizeTitle,'#863b31');
    Renderer.heading('KARATH',mid,H*0.222,sizeTitle);
    Renderer.roundRect(mid-104,H*0.69,208,48,5,'#f1bf78');
    Renderer.heading('NEW RUN',mid,H*0.69+30,16,'#2c1920','monospace');
    if(gs.hasSave) {
      Renderer.roundRect(mid-104,H*0.69+58,208,44,5,'#32283e');
      Renderer.heading('CONTINUE',mid,H*0.69+85,15,'#fff1d9','monospace');
    }
    const info=gs.meta.runsPlayed ? 'BEST FLOOR  '+gs.meta.bestFloor+'    /    KILLS  '+gs.meta.totalKills :
      '10 FLOORS   /   2 BOSSES';
    Renderer.text(info,mid,H*0.95,12,'#ba9daa','center');
  },

  classRects() {
    const H=Renderer.canvas.height, height=Math.min(178,(H-154)/3);
    return Object.keys(CLASSES).map((key,i)=>({key,height,top:(H-height*3-24)/2+8+i*(height+12)}));
  },

  drawClassSelect() {
    const {canvas}=Renderer,W=canvas.width,H=canvas.height;
    Renderer.clear('#0e0c18');
    const cards=Renderer.classRects();
    Renderer.heading('Choose your class',W/2,cards[0].top-30,26);
    cards.forEach(({key,top,height},i)=>{
      const cls=CLASSES[key], color=['#ffbf82','#d5a7ff','#98e5ff'][i];
      const size=Math.min(height-14,W*0.31), x=22+size, mid=top+height/2;
      Renderer.roundRect(16,top,W-32,height,8,'#211d30');
      Renderer.rect(16,top+8,3,height-16,color);
      Renderer.glow(20+size/2,mid,size*0.62,color+'42');
      Renderer.drawSprite(key,20,mid-size/2,size,size);
      Renderer.text(cls.name,x,mid-31,18,color);
      Renderer.text(cls.desc,x,mid-13,12,'#faf0ec');
      Renderer.text('HP '+cls.baseHp+'  ATK '+cls.baseAtk+'  DEF '+cls.baseDef,x,mid+5,11,'#b2a9c3');
      Renderer.text(cls.skill.name+'  /  '+cls.skill.cd+'s',x,mid+26,12,color);
      Renderer.text(cls.skill.desc,x,mid+42,11,'#f2dfe4');
    });
    Renderer.text('‹  BACK',W/2,H-24,14,'#e3c591','center');
  },

  drawHUD(gs) {
    const {canvas,ctx}=Renderer, W=canvas.width, p=gs.player;
    Renderer.rect(0,0,W,73,'#141220');
    Renderer.rect(0,72,W,1,'#4d3d51');
    Renderer.drawSprite(p.classId,6,9,50,50);
    Renderer.text('LV '+p.level+'  '+p.name,60,22,12,'#ffe2b4');
    Renderer.text(p.hp+' / '+p.maxHp, W-76,22,12,'#ffd8d8','right');
    Renderer.bar(60,29,W-136,9,p.hp,p.maxHp,p.flash?'#ffd6c9':'#ed6464','#492837');
    Renderer.bar(60,42,W-136,4,p.xp,p.xpNext,'#70d4d2','#2c3c4a');
    Renderer.text('FLOOR '+gs.floor+'   ATK '+Player.getEffectiveAtk(p)+'   DEF '+Player.getEffectiveDef(p),
      60,62,11,'#c3b9d4');
    // Two gold marks mean the next connected attack is a finisher.
    for(let i=0;i<2;i++) {
      Renderer.rect(18+i*13,60,10,4,p.chain>i?'#ffc85d':'#53445c');
    }
    const boss=gs.enemies.find(e=>e.isBoss && e.spotted && e.alive);
    if(boss) {
      const y=W<396 && gs.player.pendingPoints?133:92;
      Renderer.rect(W/2-119,y-14,238,30,'#130e19',0.94);
      const w=boss.windup;
      const caption=w?.inner ? 'DARK NOVA  ·  Safe inside' : w?.name || boss.name+(boss.inPhase2?' II':'');
      Renderer.text(caption,W/2,y,12,'#ffcb9a','center');
      Renderer.bar(W/2-110,y+6,220,5,boss.hp,boss.maxHp,'#f37557','#491b2a');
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
    const theme=Dungeon.theme(gs.floor);
    const compact=H<=520;
    const panel=compact?0:Math.min(194,Math.max(160,H*0.235));
    const bottom=H-panel, cy=gs.centerY=Math.round((73+bottom)/2);
    const tile=Math.round(Math.min(54,W/10.5,(bottom-73)/8.3));
    const ox=Math.round(W/2-p.x*tile), oy=Math.round(cy-p.y*tile);
    const sx=a=>Math.round(ox+a.x*tile), sy=a=>Math.round(oy+a.y*tile);
    Renderer.clear('#090a13');
    ctx.save();
    ctx.beginPath(); ctx.rect(0,73,W,bottom-73); ctx.clip();
    ctx.imageSmoothingEnabled=false;
    for(let y=Math.max(0,Math.floor((73-oy)/tile));y<=Math.min(49,Math.ceil((bottom-oy)/tile));y++) {
      for(let x=Math.max(0,Math.floor(-ox/tile));x<=Math.min(49,Math.ceil((W-ox)/tile));x++) {
        if(!revealed[y][x]) continue;
        const left=Math.round(ox+(x-0.5)*tile), top=Math.round(oy+(y-0.5)*tile);
        const dist=Math.hypot(x-p.x,y-p.y);
        const light=Math.max(0.17,1-dist/8);
        if(map[y][x]===T.WALL) {
          if(!Dungeon.walkable(map,x+1,y) && !Dungeon.walkable(map,x-1,y) &&
             !Dungeon.walkable(map,x,y-1) && !Dungeon.walkable(map,x,y+1)) continue;
          ctx.globalAlpha=light;
          ctx.drawImage(Renderer.IMGS.wall,left,top,tile,tile);
          Renderer.rect(left,top,tile,3,theme.trim,light);
          Renderer.rect(left,top+tile-5,tile,5,'#000',0.5);
          if((x*7+y*11)%8===0 && Dungeon.walkable(map,x,y+1)) {
            Renderer.glow(left+tile/2,top+tile/2,tile*1.5,theme.halo+'7a');
            Renderer.rect(left+tile/2-2,top+tile/2,5,10,'#522531');
            Renderer.rect(left+tile/2-3,top+tile/2-6,7,8,theme.fire);
            Renderer.rect(left+tile/2-1,top+tile/2-8+Math.sin(gs.time*11)*2,3,8,'#fff1c8');
          }
        } else {
          Renderer.rect(left,top,tile,tile,theme.stone,light);
          ctx.globalAlpha=light*0.34;
          ctx.drawImage(Renderer.IMGS.floor,left,top,tile,tile);
          ctx.globalAlpha=1;
          if(map[y][x]===T.STAIRS) {
            Renderer.drawSprite('stairs',left,top,tile,tile);
            Renderer.circle(left+tile/2,top+tile/2,tile*0.55,'#ffd083');
            Renderer.text('EXIT',left+tile/2,top-5,11,'#ffe097','center');
          }
        }
      }
    }
    Renderer.glow(W/2,cy,tile*4.8,theme.halo+'29');
    for(const item of items) {
      if(item.picked || !revealed[item.y][item.x] || Combat.distance(item,p)>6) continue;
      const x=sx(item), y=sy(item)+2*Math.sin(gs.time*3);
      Renderer.glow(x,y,tile*0.7,RARITY_COLOR[item.rarity]+'9');
      Renderer.drawSprite(item.icon,x-tile*0.38,y-tile*0.38,tile*0.76,tile*0.76);
    }
    const visible=enemies.filter(e=>e.alive && Combat.distance(e,p)<=Dungeon.VISION+0.4);
    for(const e of visible) {
      if(e.windup) Renderer.drawWarning(gs,e,e.windup,sx,sy,tile);
      if(e.mark) Renderer.drawWarning(gs,e,e.mark,sx,sy,tile);
    }
    for(const e of visible) {
      const x=sx(e),y=sy(e),size=tile*(e.isBoss?1.65:1.02);
      Renderer.drawSprite(e.sprite,x-size/2,y-size/2,size,size,e.flash?0.95:0,
        e.stun?'#9af':e.windup?'#f33':e.isBoss?'#f64':null);
      Renderer.bar(x-size/2,y-size/2-6,size,4,e.hp,e.maxHp,e.stun?'#9eeaff':'#ff7469','#401421');
      if(e.stun) Renderer.text('STUN',x,y-size/2-10,10,'#acf','center');
    }
    const lunge=p.swing>0 ? Math.sin(p.swing/0.14*Math.PI)*tile*0.14 : 0;
    const a=sx(p), b=sy(p), bob=p.walking?Math.sin(p.stride*4.83)*2:0;
    const dx=lunge?Math.cos(p.swingAngle)*lunge:0, dy=lunge?Math.sin(p.swingAngle)*lunge:0;
    Renderer.circle(a,b+tile*0.28,tile*0.34,'#7cd6df',1,1,'#09091b99');
    Renderer.drawSprite(p.classId,a-tile*0.61+dx,b-tile*0.7+bob+dy,tile*1.22,tile*1.22,
      p.flash?1:0.18,p.flash?'#f43':'#8ccfff');
    if(p.guard) Renderer.circle(a,b,tile*0.71,'#7af6ff',2,1,'#96e5ff22');
    if(p.chain===2) {
      Renderer.circle(a,b+tile*0.28,tile*0.42,'#ffc85d',2,Math.min(1,p.chainTime/1.4));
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
    ctx.restore();
    if(gs.fade>0) Renderer.rect(0,73,W,bottom-73,'#080811',gs.fade*4);
    if(!compact) {
      Renderer.rect(0,bottom,W,panel,'#141220');
      Renderer.rect(0,bottom,W,1,'#514056');
    }
    Renderer.drawHUD(gs);
    const bossActive=enemies.some(e=>e.isBoss && e.spotted && e.alive);
    if(!bossActive || W>=396) Renderer.drawMinimap(gs,W-72,81,62,62);
    if(gs.notification?.time>0 && (!compact || H>400)) {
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
      ctx.globalAlpha*=0.35;
      ctx.fillRect(-r,-r,r*2,r*2);
    } else if(f.type==='sparks') {
      for(let i=0;i<9;i++) {
        ctx.rotate(2*Math.PI/9);
        ctx.fillRect(r*u,0,4,4);
      }
    } else {
      ctx.rotate(f.angle);
      ctx.shadowColor=f.color; ctx.shadowBlur=6;
      if(f.type==='slash') {
        if(f.reverse) ctx.scale(1,-1);
        const tip=f.arc*(2*u-1);
        for(let i=0;i<5;i++) {
          ctx.lineWidth=5-i;
          ctx.beginPath();
          ctx.arc(0,0,r*0.88,tip-(i+1)*f.arc*0.16,tip-i*f.arc*0.16);
          ctx.stroke();
        }
      } else {
        ctx.fillRect(0,-1.5,r,3);
        ctx.fillRect(r-5,-5,10,10);
      }
    }
    ctx.restore();
  },
  drawMap(gs) {
    const {width:W,height:H}=Renderer.canvas;
    Renderer.clear('#100d19');
    const size=Math.min(W-32,H-166);
    const top=(H-size)/2;
    Renderer.heading(Dungeon.theme(gs.floor).name,W/2,top-42,24);
    Renderer.text('FLOOR '+gs.floor,W/2,top-16,12,'#bfaecb','center');
    Renderer.drawMinimap(gs,(W-size)/2,top,size,size);
    for(const [i,label] of ['You','Enemies','Stairs'].entries()) {
      Renderer.text(label,W/2+(i-1)*95,H-top+26,13,['#74f3ff','#ff875e','#ffdf80'][i],'center');
    }
    Renderer.text('Tap to resume',W/2,H-top+62,14,'#d1c5d9','center');
  },

  drawMinimap(gs, mx, my, mw, mh) {
    const { ctx } = Renderer;
    const { map, revealed, player: p, enemies } = gs;
    const scale = mw / 50;

    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#05000a';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = '#aaa'; ctx.lineWidth = 1;
    ctx.strokeRect(mx, my, mw, mh);

    for(let y = 0; y < 50; y++) {
      for(let x = 0; x < 50; x++) {
        if(!revealed[y][x]) continue;
        const tile = map[y][x];
        if(tile === T.WALL || tile === T.VOID) continue;
        ctx.fillStyle = tile === T.STAIRS ? '#ffdf80' : '#534e6a';
        ctx.fillRect(mx + x*scale, my + y*scale, Math.max(1, scale), Math.max(1, scale));
      }
    }

    // Enemies on minimap
    for(const en of enemies) {
      if(!en.alive || !revealed[Math.round(en.y)]?.[Math.round(en.x)]) continue;
      ctx.fillStyle = en.isBoss ? '#f44' : '#f84';
      ctx.fillRect(mx+en.x*scale,my+en.y*scale,Math.max(2,scale),Math.max(2,scale));
    }

    // Player dot
    ctx.fillStyle = '#0ff';
    ctx.fillRect(mx+p.x*scale-1,my+p.y*scale-1,scale+2,scale+2);

    ctx.globalAlpha = 1;
  },

  // ── Level Up Screen ───────────────────────────────────────────────────────
  drawLevelUp(gs) {
    const { canvas } = Renderer;
    const W = canvas.width, H = canvas.height;
    Renderer.clear('#03001a');
    const p = gs.player;

    const grd = Renderer.ctx.createRadialGradient(W/2,H*0.3,5,W/2,H*0.3,W*0.5);
    grd.addColorStop(0,'#0a0050'); grd.addColorStop(1,'#000');
    Renderer.ctx.fillStyle=grd; Renderer.ctx.fillRect(0,0,W,H);

    Renderer.text('LEVEL UP!', W/2, H*0.14, 24, '#fd0', 'center');
    Renderer.text(`Level ${p.level}`, W/2, H*0.22, 17, '#fff', 'center');
    Renderer.text(`Points: ${p.pendingPoints}`, W/2, H*0.29, 13, '#8cf', 'center');

    const opts = [
      { label: `HP  +10`, sub: `${p.maxHp} → ${p.maxHp+10}`, stat: 'hp', color: '#4f4' },
      { label: `ATK +2`,  sub: `${Player.getEffectiveAtk(p)} → ${Player.getEffectiveAtk(p)+2}`, stat: 'atk', color: '#f84' },
      { label: `DEF +1`,  sub: `${Player.getEffectiveDef(p)} → ${Player.getEffectiveDef(p)+1}`, stat: 'def', color: '#48f' },
    ];
    opts.forEach((o, i) => {
      const by = H*0.36 + i*72;
      Renderer.roundRect(W/2-115, by, 230, 58, 10, '#0a0a20');
      Renderer.ctx.strokeStyle = o.color + 'aa'; Renderer.ctx.lineWidth = 2;
      Renderer.ctx.strokeRect(W/2-114, by+1, 228, 56);
      Renderer.text(o.label, W/2, by+24, 18, o.color, 'center');
      Renderer.text(o.sub,   W/2, by+44, 12, '#888', 'center');
    });
    Renderer.text('‹  RESUME', W/2, H-28, 14, '#cda', 'center');
  },

  // ── Inventory ─────────────────────────────────────────────────────────────
  drawInventory(gs) {
    const { canvas, ctx } = Renderer;
    const W = canvas.width, H = canvas.height;
    Renderer.clear('#030010');
    const p = gs.player;

    Renderer.roundRect(8,6,W-16,34,6,'#382943');
    Renderer.text('PAUSED   /   TAP TO RESUME', W/2, 28, 15, '#ffdfac', 'center');

    // Equipment
    Renderer.text('EQUIPPED', 8, 52, 10, '#baa');
    ['weapon','armor','ring'].forEach((slot, i) => {
      const it = p.equipment[slot];
      const by = 56 + i * 28;
      ctx.fillStyle = '#080018'; ctx.fillRect(8, by, W-16, 26);
      ctx.strokeStyle = '#2a1a40'; ctx.lineWidth = 1; ctx.strokeRect(8, by, W-16, 26);
      Renderer.text(slot+':', 14, by+17, 10, '#baa');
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
      ctx.fillStyle = selected ? '#18002a' : '#070014';
      ctx.fillRect(bx, by, (W-16)/2-2, 30);
      ctx.strokeStyle = selected ? RARITY_COLOR[it.rarity] : '#1e0e30';
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeRect(bx, by, (W-16)/2-2, 30);
      const iimg = Renderer.IMGS[it.icon];
      if(iimg) { ctx.imageSmoothingEnabled=false; ctx.drawImage(iimg, bx+2, by+4, 18, 18); }
      Renderer.text(it.name, bx+24, by+17, 9, RARITY_COLOR[it.rarity]);
    });

    // Selected item detail panel
    if(sel >= 0 && sel < p.inventory.length) {
      const it = p.inventory[sel];
      const stats=['atk','def','hp'].filter(k=>it[k]).map(k=>
        k.toUpperCase()+' '+(it[k]>0?'+':'')+it[k]).join('   ');
      Renderer.text(it.name,W/2,H-92,14,RARITY_COLOR[it.rarity],'center');
      Renderer.text(RARITY_NAME[it.rarity]+'   '+stats,W/2,H-76,11,'#bbb','center');
      Renderer.text(it.desc,W/2,H-60,11,'#ddd','center');
      Renderer.roundRect(W/2-131,H-48,124,40,5,'#3c3658');
      Renderer.roundRect(W/2+7,H-48,124,40,5,'#472835');
      Renderer.text(it.type==='consumable'?'USE':'EQUIP',W/2-69,H-23,14,'#ebdcff','center');
      Renderer.text('DROP',W/2+69,H-23,14,'#ffbea8','center');
    } else {
      const finisher={warrior:'Spin and hit every foe in reach',rogue:'Pierce armor with a heavy strike',
        mage:'Chain a bolt to two more foes'}[p.classId];
      const y=Math.min(170+Math.ceil(p.inventory.length/2)*32,H-104);
      Renderer.roundRect(8,y,W-16,98,6,'#1e192d');
      Renderer.text('THIRD HIT  /  '+p.name.toUpperCase(),20,y+19,12,'#ffd28a');
      Renderer.text(finisher,20,y+37,12,'#fff3df');
      Renderer.text('Dash just before impact to ready it.',20,y+54,12,'#8aeadd');
      Renderer.text('Hold Attack and slide to Dash or Skill.',20,y+72,11,'#e7def4');
      Renderer.text('Space attack   Shift dash   Z skill',20,y+88,11,'#bbafcd');
      if(H-y>144 && p.inventory.length) {
        Renderer.text('Tap an item to inspect it',W/2,y+125,12,'#c6bcd2','center');
      }
    }
  },

  // ── Game Over ─────────────────────────────────────────────────────────────
  drawGameOver(gs) {
    const { canvas } = Renderer;
    const W = canvas.width, H = canvas.height;
    Renderer.clear('#0a0000');
    const g = Renderer.ctx.createRadialGradient(W/2,H*0.35,5,W/2,H*0.35,W*0.5);
    g.addColorStop(0,'#1a0000'); g.addColorStop(1,'#000');
    Renderer.ctx.fillStyle=g; Renderer.ctx.fillRect(0,0,W,H);

    Renderer.drawSprite('karath', W/2-40, H*0.06, 80, 80, 0.15, '#400');
    Renderer.text('YOU DIED', W/2, H*0.35, 32, '#f22', 'center');
    Renderer.text(`Reached Floor ${gs.floor}`, W/2, H*0.46, 15, '#888', 'center');
    Renderer.text(`Level ${gs.player.level}`, W/2, H*0.53, 13, '#666', 'center');
    Renderer.text(`Best Floor: ${gs.meta.bestFloor}`, W/2, H*0.64, 12, '#666', 'center');
    Renderer.text(`Total Kills: ${gs.meta.totalKills}`, W/2, H*0.70, 12, '#666', 'center');
    Renderer.roundRect(W/2-80, H*0.79, 160, 42, 8, '#200');
    Renderer.text('PLAY AGAIN', W/2, H*0.79+28, 15, '#f88', 'center');
  },

  // ── Victory ───────────────────────────────────────────────────────────────
  drawVictory(gs) {
    const { canvas } = Renderer;
    const W = canvas.width, H = canvas.height;
    Renderer.clear('#000810');
    Renderer.text('KARATH DEFEATED!', W/2, H*0.14, 22, '#fd0', 'center');
    Renderer.text('The Depths are conquered.', W/2, H*0.24, 13, '#888', 'center');
    Renderer.text(`Floor ${gs.floor}  Level ${gs.player.level}`, W/2, H*0.34, 14, '#8cf', 'center');
    Renderer.text(`Total Kills: ${gs.meta.totalKills}`, W/2, H*0.42, 13, '#8f8', 'center');
    Renderer.roundRect(W/2-80, H*0.56, 160, 42, 8, '#020830');
    Renderer.text('PLAY AGAIN', W/2, H*0.56+28, 15, '#8cf', 'center');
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
