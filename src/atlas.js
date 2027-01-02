// The full map and corner map share the same rendering and exploration data.
const Atlas = {
  box() {
    const {width:w,height:h}=Renderer.canvas;
    const size=Math.min(w-28,h-214);
    return {left:(w-size)/2,top:(h-size-52)/2,size};
  },

  draw(gs) {
    const {width:w,height:h}=Renderer.canvas;
    const {left,top,size}=Atlas.box();
    const mid=w/2, bottom=top+size;
    Renderer.clear('#0d0c16');
    Renderer.glow(mid,h/2,size*0.94,'#30273f');
    Renderer.text('FLOOR '+gs.floor+'   /   PAUSED',mid,top-48,11,'#ddbc86','center');
    Renderer.heading(gs.trial?Rifts.trials[gs.floor].name+' Rift':Dungeon.theme(gs.floor).name,mid,top-16,24);
    Atlas.grid(gs,left,top,size,true);
    const keys=[['You','#94eaff'],['Foes','#ff9066']];
    if(!gs.trial) keys.push(['Exit','#ffd076']);
    if(gs.gate) keys.push(['Rift','#db89ff']);
    if(gs.shrine && !gs.shrine.cleared) keys.push(['Warden','#74ffd3']);
    keys.forEach(([name,color],i)=>{
      const x=mid+(i-(keys.length-1)/2)*Math.min(82,w/4.4);
      Renderer.text(name,x,bottom+20,12,color,'center');
    });
    const shrine=gs.shrine;
    let info=gs.player.wispRank ? 'Wisp rank '+gs.player.wispRank+' / 3' : 'The gold portal leads down';
    if(shrine && !shrine.cleared) info='Optional hunt  ·  '+shrine.name;
    if(gs.gate) info='Violet gate  ·  Tap Enter Rift nearby';
    if(gs.trial) info='Wave '+gs.trial.wave+' / 3  ·  Bag to abandon';
    Renderer.text(info,mid,bottom+44,12,'#a4e6da','center');
    const help=shrine && !shrine.cleared?'Tap the diamond to track the Warden':'Tap a known path to mark a route';
    Renderer.text(gs.ui.mapHint || help,mid,bottom+64,12,'#e5dcea','center');
    const x=gs.pin?mid+71:mid;
    Renderer.roundRect(x-65,h-55,130,44,6,'#efbf79');
    Renderer.heading('RESUME',x,h-28,14,'#321e26','monospace');
    if(gs.pin) {
      Renderer.roundRect(mid-136,h-55,130,44,6,'#372d46');
      Renderer.text('CLEAR PIN',mid-71,h-28,13,'#e8dfea','center');
    }
  },

  grid(gs,left,top,size,full=false) {
    const {ctx}=Renderer;
    const scale=size/Dungeon.MAP_W;
    const sx=x=>left+(x+0.5)*scale, sy=y=>top+(y+0.5)*scale;
    const {map,revealed,player:p}=gs;
    ctx.save();
    ctx.fillStyle='#090811ec';
    ctx.fillRect(left,top,size,size);
    ctx.strokeStyle='#544762'; ctx.lineWidth=1;
    ctx.strokeRect(left,top,size,size);
    // Reuse static terrain while markers move. Crossing a tile refreshes
    // the visibility array, which also invalidates this cache.
    if(Atlas.vision!==gs.visible || Atlas.size!==size) {
      const layer=Atlas.layer??=document.createElement('canvas');
      layer.width=layer.height=size;
      const paint=layer.getContext('2d');
      Atlas.exit=null;
      Atlas.size=size;
      Atlas.vision=gs.visible;
      for(let y=0;y<Dungeon.MAP_H;y++) {
        for(let x=0;x<Dungeon.MAP_W;x++) {
          if(!revealed[y][x] || map[y][x]===T.WALL || map[y][x]===T.VOID) continue;
          if(map[y][x]===T.STAIRS) Atlas.exit={x,y};
          paint.fillStyle=gs.visible[y*Dungeon.MAP_W+x]?'#85738b':'#494059';
          paint.fillRect(x*scale,y*scale,Math.ceil(scale),Math.ceil(scale));
        }
      }
    }
    ctx.drawImage(Atlas.layer,left,top);
    const exit=Atlas.exit;
    const marker=(point,r,color,shape='square')=>{
      ctx.save();
      ctx.translate(sx(point.x),sy(point.y));
      if(shape==='diamond') ctx.rotate(Math.PI/4);
      Renderer.rect(-r-1,-r-1,2*r+2,2*r+2,'#100e1d');
      Renderer.rect(-r,-r,2*r,2*r,color);
      ctx.restore();
    };
    if(gs.route?.length) {
      ctx.strokeStyle='#ffdc95';
      ctx.lineWidth=full?2:1;
      ctx.beginPath(); ctx.moveTo(sx(p.x),sy(p.y));
      for(const cell of gs.route) ctx.lineTo(sx(cell.x),sy(cell.y));
      ctx.stroke();
      if(!gs.pin.hunt) marker(gs.pin,full?4:1.5,'#ffe9bd','diamond');
    }
    if(gs.gate) marker(gs.gate,full?5:1.8,'#db89ff','diamond');
    if(exit) marker(exit,full?5:2,'#ffca6d');
    if(full) {
      for(const item of gs.items) {
        if(!item.picked && revealed[item.y][item.x]) marker(item,2,'#caabf7');
      }
    }
    for(const e of gs.enemies) {
      if(!e.alive || e.isWarden || !gs.visible[Math.round(e.y)*Dungeon.MAP_W+Math.round(e.x)]) continue;
      marker(e,full?(e.isBoss?5:2.6):1.2,e.isBoss?'#ff5260':'#ff9066');
    }
    if(gs.shrine && !gs.shrine.cleared) {
      const altar=gs.shrine;
      Renderer.circle(sx(altar.x),sy(altar.y),full?10:4,'#74ffd3',1);
      marker(altar,full?4:1.7,'#74ffd3','diamond');
    }
    marker(p,full?4:1.7,'#94eaff');
    ctx.restore();
  },

  trail(gs,sx,sy,tile) {
    const {ctx}=Renderer;
    for(let i=0;i<Math.min(6,gs.route.length);i++) {
      const to=gs.route[i];
      if(!gs.visible[to.y*Dungeon.MAP_W+to.x]) break;
      const from=i===0?gs.player:gs.route[i-1];
      const end=to.x===gs.pin.x && to.y===gs.pin.y;
      const x=sx(to), y=sy(to);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.atan2(to.y-from.y,to.x-from.x));
      ctx.globalAlpha=0.68+0.28*Math.sin(gs.time*5-i);
      ctx.strokeStyle='#ffe3a2'; ctx.lineWidth=2;
      ctx.beginPath();
      const r=Math.round(tile*0.115);
      ctx.moveTo(-r,-r); ctx.lineTo(r,0); ctx.lineTo(-r,r);
      if(end) { ctx.lineTo(-r*3,0); ctx.closePath(); }
      ctx.stroke();
      ctx.restore();
    }
  }
};
