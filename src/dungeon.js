// ── Dungeon Module ─────────────────────────────────────────────────────────
const T = { VOID: 0, FLOOR: 1, WALL: 2, STAIRS: 3 };

// Room types
const ROOM_TYPE = { NORMAL: 0, TREASURE: 1, DEN: 2, START: 3, BOSS: 4 };

const Dungeon = {
  MAP_W: 50, MAP_H: 50,
  VISION: 6,

  theme(floor) {
    if(floor===10) return {name:'The Undying Throne',stone:'#4e2c53',trim:'#ca8dbd',fire:'#ed54ff',halo:'#df61ff'};
    if(floor>=6) return {name:'The Cinder Vaults',stone:'#523d3c',trim:'#c49073',fire:'#ff6723',halo:'#ff7d33'};
    if(floor>=3) return {name:'The Bone Halls',stone:'#2f4850',trim:'#80adb0',fire:'#41f1e9',halo:'#4de1ff'};
    return {name:'The Hollow Keep',stone:'#424054',trim:'#938498',fire:'#ff8437',halo:'#ffbc60'};
  },

  generate(floorNum) {
    const map     = Array.from({length:50}, () => new Uint8Array(50).fill(T.WALL));
    const revealed= Array.from({length:50}, () => new Uint8Array(50).fill(0));
    const rooms   = [];

    /* ── BSP room carver ─────────────────────────────────── */
    function carveRoom(x, y, w, h, type = ROOM_TYPE.NORMAL) {
      for(let ry = y; ry < y + h; ry++)
        for(let rx = x; rx < x + w; rx++) map[ry][rx] = T.FLOOR;
      const room = { x, y, w, h, cx: x + Math.floor(w/2), cy: y + Math.floor(h/2), type, connected: false };
      rooms.push(room);
      return room;
    }

    function carveCorridor(x0, y0, x1, y1) {
      // Leave space to pass a foe or sidestep a strike in corridors.
      for(let y = Math.min(y0,y1); y <= Math.max(y0,y1); y++)
        map[y][x0] = map[y][x0+1] = T.FLOOR;
      for(let x = Math.min(x0,x1); x <= Math.max(x0,x1); x++)
        map[y1][x] = map[y1+1][x] = T.FLOOR;
    }

    function roomsOverlap(a, b, pad = 2) {
      return !(a.x + a.w + pad <= b.x || b.x + b.w + pad <= a.x ||
               a.y + a.h + pad <= b.y || b.y + b.h + pad <= a.y);
    }

    /* ── Place rooms randomly, no overlap ────────────────── */
    const roomCount = 8 + Math.min(floorNum, 6);
    const bossFloor = BOSSES_DATA.some(b=>b.floor===floorNum);
    let attempts = 0;
    while(rooms.length < roomCount && attempts < 600) {
      attempts++;
      // Reserve a full arena before random rooms crowd the map.
      const arena=bossFloor && rooms.length===1;
      const rw = arena ? 9 : 4 + Math.floor(Math.random() * 5);
      const rh = arena ? 9 : 4 + Math.floor(Math.random() * 5);
      const rx = 2 + Math.floor(Math.random() * (48 - rw - 2));
      const ry = 2 + Math.floor(Math.random() * (48 - rh - 2));
      if(arena && Math.hypot(rx+4-rooms[0].cx,ry+4-rooms[0].cy)<21) continue;
      const candidate = { x: rx, y: ry, w: rw, h: rh };
      if(rooms.some(r => roomsOverlap(r, candidate))) continue;
      // Assign room type
      let type = ROOM_TYPE.NORMAL;
      if(rooms.length === 0) type = ROOM_TYPE.START;
      else if(arena) type = ROOM_TYPE.BOSS;
      else if(Math.random() < 0.15) type = ROOM_TYPE.TREASURE;
      else if(Math.random() < 0.20) type = ROOM_TYPE.DEN;
      carveRoom(rx, ry, rw, rh, type);
    }

    /* ── Connect rooms with corridors (MST-like: connect each to nearest) ── */
    const connected = [rooms[0]];
    const unconnected = rooms.slice(1);
    while(unconnected.length > 0) {
      let bestDist = Infinity, bestFrom = null, bestTo = null, bestIdx = -1;
      for(const from of connected) {
        for(let i = 0; i < unconnected.length; i++) {
          const to = unconnected[i];
          const d = Math.abs(from.cx - to.cx) + Math.abs(from.cy - to.cy);
          if(d < bestDist) { bestDist = d; bestFrom = from; bestTo = to; bestIdx = i; }
        }
      }
      carveCorridor(bestFrom.cx, bestFrom.cy, bestTo.cx, bestTo.cy);
      bestTo.connected = true;
      connected.push(bestTo);
      unconnected.splice(bestIdx, 1);
    }

    // Guarantee extra corridor for loops (less linear feel)
    for(let i = 0; i < Math.floor(rooms.length / 3); i++) {
      const a = rooms[Math.floor(Math.random() * rooms.length)];
      const b = rooms[Math.floor(Math.random() * rooms.length)];
      if(a !== b) carveCorridor(a.cx, a.cy, b.cx, b.cy);
    }

    /* ── Place stairs in boss/last room ─────────────────── */
    const startRoom = rooms[0];
    // Prefer an exit beyond the opening rooms without forcing a full clear.
    const distance=r=>Math.hypot(r.cx-startRoom.cx,r.cy-startRoom.cy);
    const byDistance=rooms.slice(1).sort((a,b)=>distance(b)-distance(a));
    const exits=byDistance.filter(r=>distance(r)>=20);
    const bossRoom=rooms.find(r=>r.type===ROOM_TYPE.BOSS) ||
      exits[Math.floor(Math.random()*exits.length)] || byDistance[0];
    map[bossRoom.cy][bossRoom.cx] = T.STAIRS;

    /* ── Spawn enemies ───────────────────────────────────── */
    const enemies = Dungeon.spawnEnemies(floorNum, rooms, bossRoom, map);
    /* ── Spawn items ─────────────────────────────────────── */
    const items   = Dungeon.spawnItems(floorNum, rooms, map, enemies);

    /* ── Initial vision reveal ───────────────────────────── */
    const px = startRoom.cx, py = startRoom.cy;
    Dungeon.updateVision(map, revealed, px, py);

    return { map, revealed, rooms, enemies, items, startX: px, startY: py, bossRoom };
  },

  spawnEnemies(floorNum, rooms, bossRoom, map) {
    const pool    = ENEMIES_DATA.filter(e => e.minFloor <= floorNum && e.maxFloor >= floorNum);
    const enemies = [];
    const isBossFloor  = floorNum === 5 || floorNum === 10;
    const bossData     = isBossFloor ? BOSSES_DATA.find(b => b.floor === floorNum) : null;

    for(const room of rooms) {
      if(room.type === ROOM_TYPE.START) continue;
      if(room === bossRoom && bossData) continue;

      const count = room.type === ROOM_TYPE.DEN ? 3 : room.type === ROOM_TYPE.TREASURE ? 0 : 1 + Math.floor(Math.random() * 2);
      for(let i = 0; i < count && pool.length > 0; i++) {
        const data  = pool[Math.floor(Math.random() * pool.length)];
        const scale = 1 + (floorNum - data.minFloor) * 0.12;
        // Offset enemy from room center
        const ex = room.cx + (i === 0 ? 0 : Math.floor(Math.random()*3)-1);
        const ey = room.cy + (i === 0 ? 0 : Math.floor(Math.random()*3)-1);
        if(map[ey]?.[ex] !== T.FLOOR || enemies.some(e => e.x === ex && e.y === ey)) continue;
        const patrol=i===0 && room!==bossRoom && !['zombie','golem'].includes(data.sprite)
          ? {x:room.x+1,y:room.y+1,w:room.w-3,h:room.h-3,corner:room.cx%4,rest:0.5} : null;
        enemies.push({
          ...data,patrol,
          hp: Math.floor(data.hp * scale), maxHp: Math.floor(data.hp * scale),
          atk: Math.floor(data.atk * scale), def: data.def,
          x: ex, y: ey,
          alive: true, id: 'e_' + Date.now() + '_' + Math.random(),
          isBoss: false,
          spotted: false,
        });
      }
    }

    if(bossData) {
      enemies.push({
        ...bossData,
        maxHp: bossData.hp,
        x: bossRoom.cx, y: bossRoom.cy,
        alive: true, id: 'boss_' + bossData.id,
        isBoss: true, inPhase2: false,
        spotted: false,
      });
    }
    return enemies;
  },

  spawnItems(floorNum, rooms, map, enemies) {
    const items   = [];
    const pool    = ITEMS_DATA.filter(it => it.minFloor <= floorNum);
    const occupied = new Set(enemies.map(e => `${e.x},${e.y}`));

    for(const room of rooms) {
      const isTreasure = room.type === ROOM_TYPE.TREASURE;
      const chance = isTreasure ? 1.0 : 0.5;
      if(Math.random() > chance) continue;
      const count = isTreasure ? 2 + Math.floor(Math.random()*2) : 1;
      for(let i = 0; i < count; i++) {
        for(let attempt = 0; attempt < 10; attempt++) {
          const fx = room.x + 1 + Math.floor(Math.random() * (room.w - 2));
          const fy = room.y + 1 + Math.floor(Math.random() * (room.h - 2));
          const key = `${fx},${fy}`;
          if(map[fy]?.[fx] !== T.FLOOR || occupied.has(key)) continue;
          // Weight items by rarity (higher floor → better drops)
          const rarityBoost = Math.floor(floorNum / 3);
          const weighted = [];
          for(const it of pool) {
            const w = Math.max(1, 6 - it.rarity + rarityBoost - (it.minFloor > floorNum - 1 ? 2 : 0));
            // Treasure rooms prefer higher rarity
            const tw = isTreasure ? Math.max(1, w - it.rarity + 2) : w;
            for(let j = 0; j < tw; j++) weighted.push(it);
          }
          const chosen = weighted[Math.floor(Math.random() * weighted.length)];
          items.push({ ...chosen, x: fx, y: fy, picked: false });
          occupied.add(key);
          break;
        }
      }
    }
    return items;
  },

  // Trace from tile center to tile center. See the face of the first
  // blocking wall, but never reveal a room on its far side.
  canSee(map,x,y,tx,ty) {
    const dx=Math.abs(tx-x), dy=Math.abs(ty-y);
    const sx=Math.sign(tx-x), sy=Math.sign(ty-y);
    let ix=0, iy=0;
    while(ix<dx || iy<dy) {
      const decision=(1+2*ix)*dy-(1+2*iy)*dx;
      if(decision===0 && !Dungeon.walkable(map,x+sx,y) && !Dungeon.walkable(map,x,y+sy))
        return false;
      if(decision<=0) { x+=sx; ix++; }
      if(decision>=0) { y+=sy; iy++; }
      if(x===tx && y===ty) return true;
      if(!Dungeon.walkable(map,x,y)) return false;
    }
    return true;
  },

  updateVision(map,revealed,px,py) {
    const r=Dungeon.VISION;
    const visible=new Uint8Array(Dungeon.MAP_W*Dungeon.MAP_H);
    for(let y=py-r;y<=py+r;y++) {
      for(let x=px-r;x<=px+r;x++) {
        if(!map[y]?.[x] || (x-px)**2+(y-py)**2>r*r) continue;
        if(!Dungeon.canSee(map,px,py,x,y)) continue;
        revealed[y][x]=1;
        visible[y*Dungeon.MAP_W+x]=1;
      }
    }
    return visible;
  },

  // Snap finger-sized taps to known passages. A pin never reveals a hidden
  // route or sends the player through the stairs on the way to a side room.
  pinAt(gs,x,y) {
    let best=null, shortest=2.4;
    for(let ny=y-2;ny<=y+2;ny++) {
      for(let nx=x-2;nx<=x+2;nx++) {
        if(!gs.revealed[ny]?.[nx] || !Dungeon.walkable(gs.map,nx,ny)) continue;
        const d=Math.hypot(nx-x,ny-y);
        if(d<shortest) { best={x:nx,y:ny}; shortest=d; }
      }
    }
    if(!best) return false;
    const previous=gs.pin;
    gs.pin=best;
    Dungeon.route(gs);
    if(gs.pin && !gs.route.length) {
      gs.pin=previous;
      Dungeon.route(gs);
      return false;
    }
    return true;
  },

  trackHunt(gs) {
    if(!gs.shrine || gs.shrine.cleared) return false;
    gs.pin={x:gs.shrine.x,y:gs.shrine.y,hunt:true};
    Dungeon.route(gs);
    return true;
  },

  route(gs) {
    gs.route=[];
    if(!gs.pin) return;
    const hunt=gs.pin.hunt && gs.shrine && !gs.shrine.cleared;
    if(!Number.isInteger(gs.pin.x) || !Number.isInteger(gs.pin.y) ||
       (!hunt && !gs.revealed[gs.pin.y]?.[gs.pin.x]) || !Dungeon.walkable(gs.map,gs.pin.x,gs.pin.y)) {
      gs.pin=null;
      return;
    }
    const start=gs.tileY*Dungeon.MAP_W+gs.tileX;
    const w=Dungeon.MAP_W;
    const end=gs.pin.y*w+gs.pin.x;
    if(start===end) { gs.pin=null; return; }
    // A tracked shrine gives directions to the next unexplored doorway,
    // without drawing any of the unknown passage on the map.
    const costs=Dungeon.distances(gs.map,gs.pin.x,gs.pin.y,true,hunt?null:gs.revealed);
    if(costs[start]<0) return;
    let cell=start;
    while(cell!==end) {
      cell=[cell+1,cell-1,cell+w,cell-w].find(n=>
        Math.abs(n%w-cell%w)<=1 && costs[n]===costs[cell]-1);
      const x=cell%w, y=Math.floor(cell/w);
      if(!gs.revealed[y][x]) break;
      gs.route.push({x,y});
    }
  },

  // Positions are in tiles. Integer coordinates denote tile centers.
  walkable(map,x,y) {
    const tile = map[Math.round(y)]?.[Math.round(x)];
    return tile === T.FLOOR || tile === T.STAIRS;
  },

  fits(map,x,y,r = 0.26) {
    return Dungeon.walkable(map,x-r,y-r) && Dungeon.walkable(map,x+r,y-r)
        && Dungeon.walkable(map,x-r,y+r) && Dungeon.walkable(map,x+r,y+r);
  },

  clearPath(map,a,b,r = 0.02) {
    const steps = Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*6);
    for(let i=1; i<=steps; i++) {
      if(!Dungeon.fits(map,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,r)) return false;
    }
    return true;
  },

  move(gs, actor, dx, dy, dash = false) {
    // Resolve axes separately so holding a diagonal slides along walls.
    const canMove = (x,y) => {
      if(!Dungeon.fits(gs.map,x,y)) return false;
      if(dash) return true;
      const blocked = a => {
        if(a === actor || !a.alive && a !== gs.player) return false;
        const d2 = (a.x-x)**2 + (a.y-y)**2;
        return d2 < 0.68**2 && d2 < (a.x-actor.x)**2 + (a.y-actor.y)**2;
      };
      return !blocked(gs.player) && !gs.enemies.some(blocked);
    };
    if(dx && canMove(actor.x+dx,actor.y)) actor.x+=dx;
    if(dy && canMove(actor.x,actor.y+dy)) actor.y+=dy;
  },

  // All pursuers share a reverse breadth-first search, rebuilt on tile changes.
  explore(gs) {
    const x = Math.round(gs.player.x), y = Math.round(gs.player.y);
    if(gs.tileX === x && gs.tileY === y) return false;
    gs.tileX=x; gs.tileY=y;
    gs.visible=Dungeon.updateVision(gs.map,gs.revealed,x,y);
    Dungeon.route(gs);
    gs.distance=Dungeon.distances(gs.map,x,y,false,null,15,gs.distance);
    return true;
  },

  distances(map,x,y,avoidExit=false,known=null,limit=Infinity,reuse=null) {
    const width = Dungeon.MAP_W;
    const start = y*width+x;
    const queue = [start];
    const distance = reuse || new Int16Array(width*Dungeon.MAP_H);
    distance.fill(-1);
    distance[start]=0;
    for(let i=0;i<queue.length;i++) {
      const cell = queue[i];
      if(distance[cell]>=limit) continue;
      for(const n of [cell-1,cell+1,cell-width,cell+width]) {
        const nx=n%width, ny=Math.floor(n/width);
        if(distance[n]!==-1 || Math.abs(nx-cell%width)>1 || !Dungeon.walkable(map,nx,ny)) continue;
        if((avoidExit && map[ny][nx]===T.STAIRS) || (known && !known[ny][nx])) continue;
        distance[n]=distance[cell]+1;
        queue.push(n);
      }
    }
    return distance;
  },

  // Guards walk the inside of their room. A blocked guard changes course
  // rather than pushing other actors or walking through the room walls.
  patrol(gs,e,dt) {
    const path=e.patrol;
    if(!path) return;
    if(path.rest>0) { path.rest-=dt; return; }
    const x=path.x+((path.corner===1 || path.corner===2)?path.w:0);
    const y=path.y+(path.corner>=2?path.h:0);
    const d=Math.hypot(x-e.x,y-e.y);
    const oldX=e.x,oldY=e.y;
    if(d>0.05) Dungeon.move(gs,e,(x-e.x)*dt*0.92/d,(y-e.y)*dt*0.92/d);
    e.walking=oldX!==e.x || oldY!==e.y;
    if(!e.walking) {
      path.corner=(path.corner+1)%4;
      path.rest=0.6;
    }
  },

  chase(gs,e,speed) {
    let goal = gs.player;
    if(!Dungeon.clearPath(gs.map,e,goal,0.26)) {
      const x=Math.round(e.x), y=Math.round(e.y);
      const index=y*Dungeon.MAP_W+x;
      goal={x,y};
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const next={x:x+dx,y:y+dy};
        const cost=gs.distance[index+dy*Dungeon.MAP_W+dx];
        if(cost>=0 && cost<gs.distance[index] && Dungeon.clearPath(gs.map,e,next,0.26)) {
          goal=next;
          break;
        }
      }
    }
    const dx=goal.x-e.x, dy=goal.y-e.y;
    const factor=speed/Math.max(speed,Math.hypot(dx,dy));
    Dungeon.move(gs,e,dx*factor,dy*factor);
  },
};
