import {chromium} from 'playwright';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const asset = (path,type='image/jpeg') => 'data:'+type+';base64,'+readFileSync(new URL(path,import.meta.url)).toString('base64');
const logo = asset('../../../../public/icons/icon-512.png','image/png');
const font = (name,weight) => asset('../../../../node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+weight+'-normal.woff2','font/woff2');
const shot = name => asset('capturas/'+name+'.jpg');
const dir = fileURLToPath(new URL('../../img/2026-12-18-entrar-a-la-villa/',import.meta.url));
mkdirSync(dir,{recursive:true});
const cards = [
  ['carrusel','¿Cómo entro a la<br><b>Villa Navideña?</b>', 'inicio','Dos caminos, un mismo inicio.<br>En el menú, tocá <b>Recorrer</b>.'],
  ['parque','Desde<br><b>la ciudad</b>', 'destinos','En <b>Recorrer</b>, tocá <b>La ciudad</b>.<br>Elegí tu vehículo y manejá hasta<br>el <b>Parque Mora y Cañas</b>.'],
  ['arbol','Bajate junto<br><b>al parque</b>', 'parada','Frená y tocá <b>«Bajarte a recorrer<br>el parque»</b> o pulsá <b>E</b> en el teclado.'],
  ['directo','Directo<br><b>y sin vehículo</b>', 'destinos','En <b>Recorrer</b>, tocá <b>Villa Navideña</b>.<br>Ya estás a pie entre las luces.<br>¿Te animás a tocar la campana?']
];
const ring = [[50,68,43,13],[2.5,60,31.6,13.2],[31.7,83,36.6,14],[66,60,31.6,13.2]];
const festoon = `<svg width="1080" height="91" viewBox="0 0 1080 91">
 <path d="M-8 32 Q278 112 540 33 Q810 112 1088 32" stroke="#528782" stroke-width="4" fill="none"/>
 ${Array.from({length:24},(_,i)=>{const x=i*45+22.5,t=(x%540)/540;
 return '<g transform="translate('+x+' '+(32+158*t*(1-t))+')"><rect x="-4" y="-3" width="8" height="11" rx="1" fill="#529288"/><ellipse cy="12" rx="6" ry="9" fill="'+['#ffe06b','#8bf6d1','#ff7774','#fff8ec'][i%4]+'"/></g>'}).join('')}</svg>`;
function sheet(i,story){
  const [bg,heading,capture,body] = cards[i];
  const [left,top,width,height] = ring[i];
  const bottom = [
    'Parque Mora y Cañas · Puntarenas',
    '¿Ya llegaste? Mirá cómo bajarte  →',
    '¿Llevás un pedido? Entregalo primero.',
    'churchill.jcampos.dev'
  ][i];
  const big = i===0;
  return `<!doctype html><html lang="es"><meta charset="UTF-8"><style>
  @font-face{font-family:Bungee;src:url("${font('bungee',400)}")}
  @font-face{font-family:Space;src:url("${font('space-grotesk',700)}");font-weight:700}
  *{box-sizing:border-box}
  body{margin:0;color:#fff8ec;background:#081c30;font:700 48px/1.17 Space;text-align:center}
  main{position:relative;width:1080px;height:${story?1920:1350}px;overflow:hidden;isolation:isolate}
  .scene,.shade{position:absolute;inset:0;width:100%;height:100%;z-index:-1;object-fit:cover}
  .scene{object-position:center ${[39,58,29,39][i]}%;filter:saturate(1.18) brightness(1.22)}
  ${i===3?`.scene{top:${story?507:337}px;height:${story?672:530}px;object-position:center top}`:""}
  .shade{background:linear-gradient(#06172dfa,#06172dbb ${story?23:19}%,#081c3022 ${story?35:32}%,#081c3000 45%,#081c30ef 72%,#081c30 92%)}
  header{position:absolute;top:${story?230:56}px;left:66px;right:66px;display:flex;align-items:center;gap:22px;
    text-transform:uppercase;font:400 31px Bungee;letter-spacing:1px;text-shadow:0 3px 6px #071729}
  header img{border-radius:19px;width:80px;height:80px}
  header span{margin-left:auto;color:#9be6ff}
  h1{position:absolute;top:${story?361:176}px;left:0;width:100%;margin:0;font:400 ${big?89:102}px/1.07 Bungee;
    paint-order:stroke fill;-webkit-text-stroke:13px #081c30;text-shadow:0 9px 0 #081c30,0 14px 23px #081c30}
  h1 b{font-size:${[94,128,124,100][i]}px;font-weight:400}
  b{color:#ffe06b}
  section{position:absolute;bottom:${story?284:52}px;left:0;right:0;background:linear-gradient(#081c3000,#081c30 56%)}
  .shot{position:relative;overflow:hidden;width:928px;margin:0 auto 46px;
    border-radius:32px;border:7px solid #fff8ec;box-shadow:0 10px 0 #0b5260,0 6px 44px #081c3099;
    height:${i===2?456:big?190:story?356:302}px}
  .frame{position:absolute;width:100%;top:${i===2?'0':big?'-266px':story?'-32px':'-81px'};}
  .frame img{display:block;width:100%}
  .focus{position:absolute;left:${left}%;top:${top}%;width:${width}%;height:${height}%;
    box-shadow:0 0 0 5px #0b1a2e,0 0 0 13px #facb3a,0 0 0 999px #02162969;border-radius:16px}
  p{margin:0 auto 34px;font-size:${big?56:49}px;letter-spacing:-1px}
  footer{color:#9be6ff;font-size:${i===3?48:39}px;display:flex;align-items:center;justify-content:center;gap:20px}
  footer:before,footer:after{content:"✦";font:36px Georgia;color:#facb3a}
  svg{position:absolute;top:${story?78:-48}px;left:0;filter:drop-shadow(0 0 8px #ffca6260)}
  </style><main>
    <img class="scene" src="${shot(bg)}"><div class="shade"></div>${festoon}
    <header><img src="${logo}">La Ruta del Churchill<span>0${i+1} / 04</span></header>
    <h1>${heading}</h1>
    <section><div class="shot"><div class="frame"><img src="${shot(capture)}"><div class="focus"></div></div></div>
    <p>${body}</p><footer>${bottom}</footer></section>
    </main></html>`;
}
const browser=await chromium.launch();
try {
  for(const story of [false,true]){
    const page=await browser.newPage({viewport:{width:1080,height:story?1920:1350}});
    for(let i=0;i<cards.length;i++){
      await page.setContent(sheet(i,story));
      const check=await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(img=>img.decode()));
        const box=s=>document.querySelector(s).getBoundingClientRect();
        const title=box('h1'),target=box('.focus'),shot=box('.shot');
        return [title.bottom+20<shot.top,title.height<310,target.bottom<=shot.bottom-17,target.top>=shot.top+17,box('footer').bottom<=1660];
      });
      assert(check.every(Boolean),JSON.stringify({i,story,check}));
      await page.screenshot({path:dir+(story?'historia':'carrusel')+'-0'+(i+1)+'.jpg',quality:95});
    }
    await page.close();
  }
} finally { await browser.close(); }
