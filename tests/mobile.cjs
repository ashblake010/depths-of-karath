// Optional Chromium integration checks. Requires Playwright, independent of
// the no-dependency simulation tests and the shipped browser game.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

async function check(browser,width,height) {
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const evaluate=js=>page.evaluate(js);
  async function tap(x,y) {
    const box=await page.locator('canvas').boundingBox();
    const {width:w,height:h}=await evaluate('({width:Game.canvas.width,height:Game.canvas.height})');
    await page.touchscreen.tap(box.x+box.width*x/w,box.y+box.height*y/h);
  }
  await page.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
  await page.waitForFunction('Renderer.loaded===Renderer.total');
  assert.ok(await evaluate('Object.keys(Art.frames).length===38 && !!Art.frames.knight'));
  const [w,h]=await evaluate('[Game.canvas.width,Game.canvas.height]');
  await tap(w/2,h*0.69+24);
  await tap(w*0.84,h-30);
  await tap(w/2,await evaluate('Renderer.classRects()[0].top+34'));
  assert.ok(await evaluate('Game.gs.scene==="dungeon" && Game.gs.run.veteran'));
  await evaluate('Game.gs.player.hp-=15');
  await page.tap('#btn-heal');
  assert.ok(await evaluate('Game.gs.player.hp===Game.gs.player.maxHp'));
  await tap(await evaluate('Game.canvas.width-40'),110);
  assert.equal(await evaluate('Game.gs.scene'),'map');
  const point=await page.evaluate(()=>{
    const box=Atlas.box(), p=Game.gs.player;
    return [box.left+(p.x-0.5)*box.size/50,box.top+(p.y-0.5)*box.size/50];
  });
  await tap(...point);
  assert.ok(await evaluate('Game.gs.route.length>0'));
  await page.tap('#btn-inv');
  await tap(37,23);
  await tap(w-40,24);
  assert.equal(await evaluate('Game.gs.scene'),'title');
  await page.reload();
  await page.waitForFunction('Renderer.loaded===Renderer.total');
  await tap(w/2,h*0.69+80);
  assert.ok(await evaluate('!Sound.enabled && Game.gs.run.veteran && !!Game.gs.pin'));
  await tap(await evaluate('Game.canvas.width-40'),110);
  await tap(w/2-71,h-30);
  assert.ok(await evaluate('Game.gs.scene==="dungeon" && !Game.gs.pin'));

  // Test two physical touch contacts on a clear strip, independent of RNG.
  await page.evaluate(()=>{
    const gs=Game.gs;
    gs.map.forEach(row=>row.fill(T.FLOOR));
    gs.enemies=[]; gs.items=[];
    gs.player.x=10; gs.player.y=10;
  });
  const session=await page.context().newCDPSession(page);
  async function position(selector,fraction=0.5) {
    const b=await page.locator(selector).boundingBox();
    assert.ok(b.x>=0 && b.y>=0 && b.x+b.width<=width+1 && b.y+b.height<=height+1);
    return {x:b.x+b.width*fraction,y:b.y+b.height*0.5};
  }
  const touch=(kind,...points)=>session.send('Input.dispatchTouchEvent',{
    type:'touch'+kind,touchPoints:points.map((point,i)=>({...point,id:i+1}))
  });
  const stick=await position('#stick',0.88);
  const attack=await position('#btn-attack');
  const dash=await position('#btn-dash');
  const skill=await position('#btn-skill');
  await touch('Start',stick);
  await touch('Start',stick,attack);
  await page.waitForFunction('Game.gs.player.x>10.3 && UI.attackPointer!==null');
  await touch('Move',stick,dash);
  await page.waitForFunction('Game.gs.player.dashCd>0 && UI.attackPointer!==null');
  await touch('Move',stick,skill);
  await page.waitForFunction('Game.gs.player.guard>0 && UI.attackPointer!==null');
  await touch('End');
  await page.waitForFunction('!UI.stick && UI.attackPointer===null && !Game.gs.player.dash');
  const x=await evaluate('Game.gs.player.x');
  await page.waitForTimeout(120);
  assert.equal(await evaluate('Game.gs.player.x'),x);
  await page.keyboard.down('w');
  await page.waitForFunction('Game.gs.player.y<9.9');
  await evaluate("window.dispatchEvent(new Event('blur'))");
  assert.ok(await evaluate("Game.gs.scene==='inventory' && UI.keys.size===0"));
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  assert.equal(await evaluate('Game.gs.scene'),'dungeon');
  if(width===320) {
    await evaluate("Game.enterFloor(1);Game.gs.player.pendingPoints=0");
    await tap(65,92);
    assert.equal(await evaluate("Game.gs.scene"),"map");
    await page.keyboard.press("Escape");
  }
  await evaluate('Game.enterFloor(2)');
  await page.tap('#btn-rift');
  await page.waitForFunction('Game.gs.trial?.wave===1 && Game.gs.enemies.length===2');
  await page.tap('#btn-inv');
  await tap(w-40,24);
  await page.reload();
  await page.waitForFunction('Renderer.loaded===Renderer.total');
  await tap(w/2,h*0.69+80);
  assert.ok(await evaluate('Game.gs.trial.wave===1 && !Game.gs.gate'));
  await page.tap('#btn-inv');
  await tap(w/2,h-32);
  assert.ok(await evaluate('Game.gs.scene==="dungeon" && !Game.gs.trial && !Game.gs.gate && !Game.gs.player.relics.length'));
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',width,height);
}

async function main() {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    for(const [width,height] of [[320,520],[390,844],[844,390],[1366,768]]) {
      await check(browser,width,height);
    }
  } finally { await browser.close(); }
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
