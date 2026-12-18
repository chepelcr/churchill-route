import {createServer} from 'vite';
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [dest, width, ...ranges] = process.argv.slice(2);
const frames = ranges.flatMap(value => {
  const [a, b] = value.split('-').map(Number);
  return b === undefined ? [a] : Array.from({length: b - a + 1}, (_, j) => a + j);
});
const data = JSON.parse(fs.readFileSync('tests/fixtures/villa-mora-v4.json'));
// El adelanto usa el calendario de rodaje y nunca modifica el catálogo público.
const crib = data.seasons[0].pack.placements.find(p => p.infantRevealsAt);
if (process.env.VILLA_CATALOG) {
  const season = JSON.parse(fs.readFileSync(process.env.VILLA_CATALOG));
  const placement = season.pack.placements.find(p => p.infant);
  if (!placement?.infant || placement.id !== crib.id) throw Error('El catálogo no contiene al Niño del pesebre');
  crib.infant = placement.infant;
} else {
  const palette = JSON.parse(fs.readFileSync('src/assets/materials.json')).seasons.nativity;
  crib.infant = {kind:'infant-jesus', swaddle:palette.cream, skin:palette.people.maria.skin, halo:palette.light};
}
data.serverTime = new Date(Date.parse(crib.infantRevealsAt) + 300000).toISOString();
const server = await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  define:{'import.meta.env.VITE_SEASONS_API_URL':JSON.stringify('http://127.0.0.1:8787')}});
await server.listen();
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM,
  args:process.platform === 'darwin' ? ['--use-angle=metal','--enable-gpu'] : ['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const page = await browser.newPage({viewport:{width:+width,height:Math.round(+width*16/9)}});
  page.on('pageerror',e=>console.error(e));
  page.on('console',m=>{if(!/GPU stall|ReadPixels/.test(m.text()))console.log(m.text().slice(0,1200))});
  await page.route('**/v1/seasons/active*',route=>route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}}));
  await page.route('**/captura.html',route=>route.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas style="width:100vw;height:100vh"></canvas></body>'}));
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/captura.html');
  await page.evaluate(async()=>{
    let seed=15378;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const m=await import('/tools/villa-reel/shots.js');
    window.capture=await m.setup();
  });
  fs.mkdirSync(dest,{recursive:true});
  const start=Date.now();
  for(const [i,f] of frames.entries()){
    const file=path.join(dest,String(f).padStart(4,'0')+'.jpg');
    if(process.env.SKIP && fs.existsSync(file))continue;
    const bytes=await page.evaluate(f=>window.capture(f),f);
    fs.writeFileSync(file,Buffer.from(bytes,'base64'));
    if(i%15===0 || i<4 || i===frames.length-1)console.log(i,f,((Date.now()-start)/1000).toFixed(2));
  }
}finally{await browser.close();await server.close()}
