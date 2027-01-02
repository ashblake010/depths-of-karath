const UI = {
  keys:new Set(), stick:null, attackPointer:null, attackBuffer:0,

  init() {
    const overlay=document.getElementById('overlay');
    UI.overlay=overlay;
    const icons={
      attack:'M4 21l5-5m-5-3 7 7M8 13 18 3l4-1-1 5-10 9',
      dash:'M2 8h7M1 12h5M4 16h5M11 5l7 7-7 7M17 5l6 7-6 7',
      skill:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
      heal:'M8 2h8M10 2v6l-5 6v6l2 2h10l2-2v-6l-5-6V2M9 15h6m-3-3v6',
      inv:'M4 20V9q0-4 4-4h8q4 0 4 4v11h-16zM9 5V2h6v3M8 20v-7h8v7'
    };
    overlay.innerHTML='<div id="stick" aria-label="Movement joystick"><i></i><b></b></div>';
    const pad=overlay.querySelector('#stick');
    UI.knob=pad.querySelector('b');
    const drag=e=>{
      if(UI.stick?.id!==e.pointerId) return;
      const box=pad.getBoundingClientRect(), r=box.width/2;
      const x=e.clientX-box.left-r, y=e.clientY-box.top-r;
      const length=Math.hypot(x,y), max=r*0.59;
      const scale=length<r*0.12 ? 0 : 1/Math.max(max,length);
      UI.stick={id:e.pointerId,x:x*scale,y:y*scale};
      UI.knob.style.transform='translate('+x*scale*max+'px,'+y*scale*max+'px)';
    };
    pad.onpointerdown=e=>{
      if(UI.stick) return;
      Sound.resume();
      pad.setPointerCapture(e.pointerId);
      UI.stick={id:e.pointerId};
      drag(e);
    };
    pad.onpointermove=drag;
    pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
      if(UI.stick?.id===e.pointerId) UI.releaseStick();
    };

    for(const [action,label] of Object.entries({attack:'Attack',skill:'Skill',dash:'Dash',heal:'Heal',inv:'Bag',level:'Upgrade',rift:'Enter Rift'})) {
      const btn=document.createElement('button');
      btn.id='btn-'+action;
      btn.setAttribute('aria-label',label);
      btn.innerHTML=(icons[action]?'<svg viewBox="0 0 24 24"><path d="'+icons[action]+'"/></svg>':'')+'<span>'+label+'</span>';
      overlay.appendChild(btn);
      btn.onpointerdown=e=>{
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        if(action==='attack') {
          UI.attackPointer=e.pointerId;
          UI.slideTarget=null;
        }
        Game.handleInput(action);
      };
      // Capture keeps the original attack held while the thumb visits a
      // secondary action. Trigger once per entry, never repeatedly on hover.
      if(action==='attack') btn.onpointermove=e=>{
        if(UI.attackPointer!==e.pointerId) return;
        const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('button')?.id;
        const action=over==='btn-dash' ? 'dash' : over==='btn-skill' ? 'skill' : null;
        if(action && action!==UI.slideTarget) Game.handleInput(action);
        UI.slideTarget=action;
      };
      btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=e=>{
        if(UI.attackPointer===e.pointerId) UI.attackPointer=null;
      };
    }
    UI.rift=document.getElementById('btn-rift');
    UI.attack=document.getElementById('btn-attack');
    UI.heal=document.getElementById('btn-heal');
    UI.upgrade=document.getElementById('btn-level');
    UI.cooldowns=['skill','dash'].map(id=>document.getElementById('btn-'+id));
    const bindings={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',
      KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right',Space:'attack',KeyZ:'skill',
      ShiftLeft:'dash',ShiftRight:'dash',KeyX:'inv',Escape:'back',KeyL:'level',KeyM:'map',KeyQ:'heal',KeyR:'rift'};
    window.addEventListener('keydown',e=>{
      const action=bindings[e.code];
      if(!action || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      if(e.repeat) return;
      UI.keys.add(action);
      Game.handleInput(action);
    });
    window.addEventListener('keyup',e=>UI.keys.delete(bindings[e.code]));
    window.addEventListener('blur',Game.pause);
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) Game.pause(); });
    window.addEventListener('pagehide',Game.saveGame);
    Game.canvas.onpointerdown=e=>{
      if(!e.isPrimary) return;
      const r=Game.canvas.getBoundingClientRect();
      Game.handleTap((e.clientX-r.left)*Game.canvas.width/r.width,
        (e.clientY-r.top)*Game.canvas.height/r.height);
    };
  },

  direction() {
    if(UI.stick) return UI.stick;
    const x=Number(UI.keys.has('right'))-Number(UI.keys.has('left'));
    const y=Number(UI.keys.has('down'))-Number(UI.keys.has('up'));
    const magnitude=Math.max(1,Math.hypot(x,y));
    return {x:x/magnitude,y:y/magnitude};
  },

  releaseStick() {
    UI.stick=null;
    UI.knob.style.transform='';
  },

  reset() {
    UI.keys.clear();
    UI.releaseStick();
    UI.attackBuffer=0;
    UI.attackPointer=null;
  },

  sync(p) {
    let potions=0;
    for(const item of p.inventory) if(Player.healing(item)) potions++;
    if(UI.potions!==potions) {
      UI.potions=potions;
      UI.heal.lastChild.textContent='×'+potions;
      UI.heal.classList.toggle('empty',potions===0);
      UI.heal.setAttribute('aria-label','Heal ('+potions+' potions)');
    }
    const ready=p.chain===2;
    if(ready!==UI.finisher) {
      UI.finisher=ready;
      UI.attack.classList.toggle('charged',ready);
      UI.attack.lastChild.textContent=ready?'Finish':'Attack';
    }
    UI.rift.hidden=!Rifts.near(Game.gs);
    UI.upgrade.hidden=!p.pendingPoints;
    if(p.pendingPoints && UI.points!==p.pendingPoints) {
      UI.points=p.pendingPoints;
      UI.upgrade.textContent='Upgrade +'+p.pendingPoints;
    }
    UI.cooldowns.forEach((btn,i)=>{
      const left=i?p.dashCd:p.skillCd;
      const text=left>0 ? (Math.ceil(left*10)/10).toFixed(1)+'s' : i?'Dash':'Skill';
      if(btn.lastChild.textContent===text) return;
      btn.lastChild.textContent=text;
      btn.classList.toggle('cooling',left>0);
      btn.style.setProperty('--left',100*left/(i?1.45:CLASSES[p.classId].skill.cd)+'%');
    });
  },

  notify(gs,text,duration=2) { gs.notification={text,time:duration}; },
};
