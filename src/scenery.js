// Cache small pixel-art tiles once per region. The floor stays still as
// the camera moves and the lighting pass remains cheap on mobile.
const Scenery = {
  prepare(floor) {
    const theme=Dungeon.theme(floor);
    if(Scenery.theme?.name===theme.name) return Scenery.theme;
    Scenery.theme=theme;
    Scenery.ground=Array.from({length:12},(_,i)=>Scenery.tile(theme,i,false));
    Scenery.walls=Array.from({length:8},(_,i)=>Scenery.tile(theme,i,true));
    return theme;
  },

  tile(theme,variant,wall) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=48;
    const ctx=canvas.getContext('2d');
    let seed=variant+75;
    const random=limit=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return Math.floor((seed/4294967296)*limit);
    };
    const paint=(x,y,w,h,color)=>{
      ctx.fillStyle=color;
      ctx.fillRect(x,y,w,h);
    };
    function stone(x,y,w,h) {
      paint(x,y,w-1,h-1,theme.stone);
      paint(x,y,w-1,h-1,wall?'#08091b48':'#09091b1c');
      paint(x,y,w-1,h-1,['#efe8cd07','#83687809','#0404090f'][random(3)]);
      paint(x,y,w-1,wall?2:1,wall?'#ded3db47':'#dccbd120');
      paint(x,y+1,1,h-2,'#ffffff12');
      paint(x+1,y+h-3,w-2,2,'#07061a30');
      if(random(4)===0) paint(x,y,2,2,'#151324');
      for(let i=0;i<w*h/50;i++) {
        const a=x+random(w-5)+1, b=y+random(h-4)+1;
        paint(a,b,1+random(3),1,i%3?'#08091b30':'#fff9df17');
      }
    }
    paint(0,0,48,48,wall?'#0a0a17':'#211f30');
    if(wall) {
      for(let row=0;row<3;row++) {
        for(let col=row%2?-12:0;col<48;col+=24) stone(col,row*13+5,24,13);
      }
      paint(0,0,48,4,theme.trim);
      paint(0,1,48,3,'#170f2e66');
      paint(46,0,2,4,'#0a0a17');
      paint(0,41,48,7,'#06051585');
      if(variant===3 || variant===6) {
        for(let x=2;x<45;x+=4) {
          const n=random(16);
          paint(x,3,3,n,'#294c41');
          paint(x,3,2,n*0.6,'#4b7758');
        }
      }
    } else {
      const split=variant%5===0?22:48;
      for(let y=0;y<48;y+=split) {
        const h=y===0?split:48-y;
        if(variant%4===1 || (y===0 && split!==48)) {
          stone(0,y,24,h);
          stone(24,y,24,h);
        } else stone(0,y,48,h);
        if(y>0) break;
      }
      if(variant%3===2) {
        let x=6+random(30);
        for(let y=0;y<11+random(9);y+=2) {
          x+=random(5)-2;
          paint(x,y,3,2,'#0f0e1e9e');
          paint(x+1,y+2,2,1,'#e8d7c21c');
        }
      }
      if(variant===7) {
        for(let i=0;i<13;i++) {
          const x=30+random(16),y=4+random(16);
          paint(x,y,3,3,'#181628'); paint(x,y,2,2,'#736570');
        }
      }
    }
    return canvas;
  },

  banner(x,y,tile,theme) {
    const {ctx}=Renderer;
    ctx.save();
    ctx.translate(x+tile/2,y+tile*0.12);
    ctx.scale(tile/32,tile/32);
    Renderer.rect(-10,0,20,2,'#a58261');
    Renderer.rect(-7,2,14,20,'#27132a');
    Renderer.rect(-6,2,12,18,'#702944');
    for(let i=0;i<6;i++) Renderer.rect(-6+i,20+i,12-i*2,1,'#702944');
    Renderer.rect(-5,2,1,17,'#c56055');
    Renderer.rect(4,2,1,17,'#c56055');
    Renderer.rect(-1,6,2,11,'#e6bf84');
    ctx.translate(0,10); ctx.rotate(Math.PI/4);
    Renderer.rect(-3,-3,6,6,'#ffca84');
    Renderer.rect(-2,-2,4,4,theme.stone);
    Renderer.rect(-1,-1,2,2,theme.fire);
    ctx.restore();
  },

  // Arrival seal, treasure room inlay and a distinct sigil for the two bosses.
  sigils(gs,ox,oy,tile) {
    const {ctx,canvas}=Renderer;
    for(const room of gs.rooms||[]) {
      if(![ROOM_TYPE.START,ROOM_TYPE.BOSS,ROOM_TYPE.TREASURE].includes(room.type)) continue;
      if(!gs.visible[room.cy*Dungeon.MAP_W+room.cx]) continue;
      if(gs.shrine?.x===room.cx && gs.shrine?.y===room.cy) continue;
      const x=ox+room.cx*tile, y=oy+room.cy*tile;
      if(x<-2*tile || x>canvas.width+2*tile || y<-2*tile || y>canvas.height+2*tile) continue;
      const boss=room.type===ROOM_TYPE.BOSS;
      const color=boss?'#ff6f6866':room.type===ROOM_TYPE.START?'#c3ade257':'#f8ca795e';
      const r=tile*(boss?2.75:1.27);
      ctx.save();
      ctx.translate(x,y);
      Renderer.circle(0,0,r,color,1,1,'#1411263d');
      Renderer.circle(0,0,r*0.87,color,1);
      for(let i=0;i<8;i++) {
        ctx.rotate(Math.PI/4);
        Renderer.rect(-1,r*0.83,2,r*0.19,color);
        ctx.beginPath();
        ctx.moveTo(-r*0.22,r*0.44);
        ctx.lineTo(0,r*0.8);
        ctx.lineTo(r*0.22,r*0.44);
        ctx.stroke();
        Renderer.rect(-2,r*0.32,4,4,color);
      }
      ctx.restore();
    }
  },

  exit(x,y,tile,locked,time) {
    const color=locked?'#ff745d':'#ffcf79';
    Renderer.glow(x,y,tile*1.2,color+'73');
    Renderer.circle(x,y,tile*0.56,color,2,1,'#1b1125');
    Renderer.drawSprite('stairs',x-tile*0.38,y-tile*0.38,tile*0.76,tile*0.76);
    for(let i=0;i<4;i++) {
      const a=time*0.85+i*Math.PI/2;
      Renderer.rect(x+Math.cos(a)*tile*0.56-2,y+Math.sin(a)*tile*0.56-2,4,4,color);
    }
    Renderer.heading(locked?'SEALED':'EXIT',x,y-tile*0.7,11,color,'monospace');
  }
};
