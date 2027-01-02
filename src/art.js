// Each WebP sheet has square, padded cells in reading order. Extract them
// once so the world renderer can mirror and light each frame independently.
const Art = {
  frames:{},
  sheets:{
    cover:[1,'cover'],
    cast:[3,'warrior rogue mage warden1 warden4 warden7 colossus karath knight'],
    props:[4,'column torch banner barrels statue soul crystals bones basalt furnace ruby chest obelisk violet exit gate'],
    mobs:[4,'rat goblin skeleton spider zombie orc wraith vampire demon lich dragon golem']
  },

  load() {
    for(const [file,[columns,names]] of Object.entries(Art.sheets)) {
      Renderer.total++;
      const image=new Image();
      image.onerror=()=>Renderer.loaded++;
      image.onload=()=>{
        if(columns===1) Art.frames[file]=image;
        else names.split(' ').forEach((key,i)=>{
          const cell=image.width/columns, frame=document.createElement('canvas');
          frame.width=frame.height=cell;
          frame.getContext('2d').drawImage(image,(i%columns)*cell,Math.floor(i/columns)*cell,
            cell,cell,0,0,cell,cell);
          Art.frames[key]=frame;
        });
        Renderer.loaded++;
      };
      image.src='assets/art/'+file+'.webp';
    }
  },

  gradient(top,height,...colors) {
    const g=Renderer.ctx.createLinearGradient(0,top,0,top+height);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  },

  // Darken the menu areas separately so the bridge and the king stay lit.
  backdrop(w,h,t,dim=false) {
    const {ctx}=Renderer, image=Art.frames.cover;
    Renderer.clear('#080913');
    ctx.save();
    if(image) {
      // Preserve the artwork's proportions in landscape. Frame the sides
      // with the keep's banners when a full-bleed crop would hide the hero.
      const scale=Math.min(1.26,Math.max(1,w*image.height/(image.width*h)));
      const width=h*scale*image.width/image.height, left=(w-width)/2;
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(image,left,-(scale-1)*h*0.64,width,h*scale);
      if(left>0) {
        for(const side of [1,-1]) {
          ctx.save();
          if(side<0) { ctx.translate(w,0); ctx.scale(-1,1); }
          const fade=ctx.createLinearGradient(left,0,left+width*0.16,0);
          fade.addColorStop(0,'#080913'); fade.addColorStop(1,'#08091300');
          Renderer.rect(left,0,width*0.16,h,fade);
          if(left>68) {
            const size=Math.min(left*0.94,h*0.23);
            Renderer.glow(left/2,h*0.55,size*1.5,'#772d33aa');
            Renderer.drawSprite('banner',(left-size)/2,h*0.18,size,size);
            Renderer.drawSprite('torch',(left-size)/2,h*0.57,size,size,0,'#fa7a3a');
          }
          ctx.restore();
        }
      }
    } else {
      Renderer.glow(w/2,h*0.45,w*0.62,'#166363');
      Renderer.drawSprite('karath',w*0.2,h*0.23,w*0.6,w*0.6);
    }
    if(dim) Renderer.rect(0,0,w,h,'#090a16d9');
    else {
      Renderer.rect(0,0,w,h*0.24,Art.gradient(0,h*0.24,'#050316f5','#080615b8','#09071600'));
      Renderer.rect(0,h*0.65,w,h*0.35,Art.gradient(h*0.65,h*0.35,'#03031500','#0a0816ca','#060712'));
      Renderer.glow(w/2,h*0.33,w*0.28,'rgba(69,255,218,'+(0.09+Math.sin(t*3)*0.05)+')');
      Art.motes(w,0,h,t,'#68ffeb',44);
    }
    ctx.restore();
  },

  motes(w,top,height,time,tint,count) {
    const ctx=Renderer.ctx;
    for(let i=0;i<count;i++) {
      const n=(i*0.37+time*(0.037+i%4*0.013))%1;
      const x=(i*0.618%1)*w+Math.sin(time+i)*9;
      const y=top+height*(1-n);
      ctx.fillStyle=i%3?tint:'#ffe5a6';
      ctx.globalAlpha=(i%4===0?0.95:0.45)*Math.sin(n*Math.PI);
      ctx.fillRect(Math.floor(x),Math.floor(y),i%3?1:2,i%3?2:3);
    }
    ctx.globalAlpha=1;
  },

  plate(x,y,w,h,fill,rim='#af8156') {
    const ctx=Renderer.ctx;
    ctx.save();
    ctx.translate(x,y);
    ctx.beginPath();
    ctx.moveTo(8,0); ctx.lineTo(w-8,0); ctx.lineTo(w,8); ctx.lineTo(w,h-8);
    ctx.lineTo(w-8,h); ctx.lineTo(8,h); ctx.lineTo(0,h-8); ctx.lineTo(0,8); ctx.closePath();
    ctx.fillStyle=fill; ctx.fill();
    ctx.strokeStyle=rim; ctx.lineWidth=1.5; ctx.stroke();
    ctx.restore();
  },

  actor(key,x,y,size,flip,flash,glow) {
    const ctx=Renderer.ctx;
    ctx.save();
    ctx.translate(x,y);
    ctx.beginPath();
    ctx.ellipse(0,size*0.37,size*0.42,size*0.14,0,0,Math.PI*2);
    ctx.fillStyle='#030210ac'; ctx.fill();
    if(flip) ctx.scale(-1,1);
    Renderer.drawSprite(key,-size/2,-size/2,size,size,flash,glow);
    ctx.restore();
  }
};
