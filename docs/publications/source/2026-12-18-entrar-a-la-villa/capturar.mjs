// Contra GITHUB_REF=refs/heads/development pnpm build && pnpm preview --port 8799
import { chromium } from 'playwright';
import { onboard } from '../../../../tools/lib/onboarded.mjs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://127.0.0.1:8799/';
const browser = await chromium.launch({args: process.platform==='darwin'? ['--use-angle=metal','--enable-gpu']:['--enable-unsafe-swiftshader']});
const errors=[];
try {
  for(const ruta of ['villa','ciudad']){
    const page=await browser.newPage({viewport:{width:844,height:410},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const shot=async (name)=>{
      await page.waitForTimeout(800);
      await page.screenshot({path:fileURLToPath(new URL('./capturas/'+name+'.jpg',import.meta.url)),quality:97});
      console.log(name);
    };
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(45000);
    await onboard(page);
    await page.addInitScript(()=>{localStorage.setItem('churchill_lang_v1','es');window.AudioContext=window.webkitAudioContext=undefined;});
    await page.clock.setFixedTime(new Date('2026-12-18T03:00:00Z'));
    await page.route('**/?villa-hora',r=>r.abort());
    await page.route('**/v1/seasons/active*',r=>r.fulfill({status:503}));
    await page.goto(base);
    const recorrer=page.getByRole('button',{name:/^Recorrer/});
    await recorrer.waitFor();
    if(ruta==='villa')await shot('inicio');
    await recorrer.tap();
    await page.locator('[data-realm="villa"]').waitFor();
    if(ruta==='villa')await shot('destinos');
    await page.locator('[data-realm="'+ruta+'"]').tap();
    if(ruta==='villa'){
      await page.waitForFunction(()=>Game.state.parkWalk?.direct && Game.state.parkWalk.cam && !Game.state.parkWalk.intro);
      assert.equal(await page.locator('.picker-veh').count(),0);
      await shot('directo');
    }else{
      await page.locator('.hero-play').waitFor();
      await shot('vehiculo');
      await page.locator('.hero-play').tap();
      await page.getByRole('button',{name:/Vamos/}).tap();
      await page.waitForFunction(()=>Game.state.running && Game.state.mode==='explore');
      // Mismo punto de parada de la entrada sur que en smoke-park-walk.mjs.
      await page.evaluate(async()=>{
        const {state}=Game, ppm=WORLD2D.PX_PER_M, park=WORLD2D.CENTRO.places.find(p=>p.id==='mora');
        const c=Math.cos(park.ang),s=Math.sin(park.ang);
        const x=park.ox+(7.8*c-55*s)*ppm,y=park.oy+(7.8*s+55*c)*ppm;
        await WORLD2D.ready(x,y,1800,1000);
        Object.assign(state.p,{x,y,a:park.ang-Math.PI/2,vx:0,vy:0,speed:0,drift:0});
        Object.assign(state.cam,{x,y});state.carrying=null;state.pendingOrder=null;
      });
      const button=page.getByRole('button',{name:/Bajarte/});
      await button.waitFor();
      await page.waitForTimeout(5200);
      await shot('parada');
      await button.tap();
      await page.waitForFunction(()=>Game.state.parkWalk?.phase==='walking'&&Game.state.parkWalk.cam);
      await shot('a-pie');
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
