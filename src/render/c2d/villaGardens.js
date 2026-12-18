// Escenas sobre el césped. Toda la animación avanza con el reloj del parque.
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { bellAt } from "../../domain/villaDelivery.js";
import { lighting } from "../../game/villa.js";
import { state } from "../../game/state.js";

const V = MATERIALS.seasons.villa;
const { gold, glint, ivory, scarlet, merlot, garland, dark, pine, fair } = V;
const circle = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * Math.PI * 2 / n, i));

function star(R, x, y, z, r, ink) {
  const points = circle(10, (a, i) => [x + Math.sin(a) * r * (i % 2 ? 0.44 : 1), y, z + Math.cos(a) * r * (i % 2 ? 0.44 : 1)]);
  R.poly(points, gold);
  R.glowLine([...points, points[0]], 0.043, ink);
  R.glow([x, y, z], r * 0.24, ink);
}

function fawn(R, x, k, t, young) {
  const nod = young ? 0.06 * Math.sin(t * 2) : 0.47 * (1 - Math.cos(t * 1.35));
  const d = young ? -1 : 1, coat = young ? V.deer : V.chestnut;
  const p = (u, v, h) => [x + d * u * k, v * k, h * k];
  const head = (u, v, h) => p(0.34 + u * Math.cos(nod) + h * Math.sin(nod), v,
    1.12 + h * Math.cos(nod) - u * Math.sin(nod));
  R.box(x, 0, 0.76*k, 1.23*k, k, 0.44*k, coat);
  for (const s of [-1,1]) {
    for (const foot of [-1,1]) {
      R.line([p(foot*0.36,s*0.16,0.91),p(foot*0.42,s*0.16,0.12)],0.119*k,coat);
      R.dot(p(foot*0.42,s*0.16,0.08),0.12*k,dark);
    }
    for (let i = 0; i < 4; i++) R.dot(p(-0.35+i*0.15,s*0.232,1.12-0.11*(i%2)),0.045*k,ivory);
    const ear = young ? 0.12 * Math.sin(t*5+s) : 0;
    R.line([head(0.33,s*0.09,0.71),head(0.19+ear,s*0.26,0.92)],0.11*k,coat);
    if (!young) {
      R.line([head(0.39,s*0.1,0.77),head(0.28,s*0.29,1.09),head(0.19,s*0.32,1.32)],0.062*k,glint);
      R.line([head(0.28,s*0.29,1.09),head(0.4,s*0.32,1.24)],0.052*k,glint);
    }
    R.dot(head(0.54,s*0.192,0.64),0.049*k,dark);
  }
  R.line([p(0.33,0,1),head(0.42,0,0.63)],0.28*k,coat);
  R.ball(head(0.42,0,0.62),0.232*k,coat);
  R.ball(head(0.61,0,0.54),0.138*k,ivory);
  R.glow(head(0.738,0,0.58),0.068*k,scarlet);
  R.line([head(0.24,-0.19,0.26),head(0.24,0.19,0.26)],0.165*k,scarlet);
  R.dot(head(0.24,0.22,0.22),0.095*k,gold);
  R.dot(p(-0.56,0,1.21),0.145*k,ivory);
}

function waves(R,t,ink) {
  for (let row = -1; row <= 1; row++) {
    const pts = Array.from({length: 26}, (_, j) => [(j-12.5)*0.12,row*0.45,0.23+0.084*Math.sin(j*0.72+t*2+row)]);
    R.glowLine(pts,0.103,row ? ink : V.mirror);
  }
}
function lighthouse(R,t,ink) {
  waves(R,t,fair);
  for(let i=0;i<6;i++) R.box(0,0,0.22+i*0.27,0.49+i*0.27,0.8-i*0.068,0.8-i*0.068,i%2?ivory:scarlet);
  R.box(0,0,1.84,1.96,0.86,0.86,merlot);
  R.glow([0,0,2.14],0.25,glint);
  for (const u of [-0.25,0.25]) for(const v of [-0.25,0.25]) R.line([[u,v,1.94],[u,v,2.36]],0.052,gold);
  R.box(0,0,2.35,2.47,0.81,0.81,scarlet);
  for (let i=1;i<=7;i++) R.glow([i*0.22*Math.cos(t),i*0.22*Math.sin(t),2.14-i*0.14],0.046+i*0.009,ink);
}
function boat(R,t,ink) {
  waves(R,t,fair);
  const p = (x,y,h) => [x,y,h+0.39+0.088*Math.sin(t*1.6+x)];
  for(const s of [-1,1]) {
    const rim = [p(-1.25,0,0.47),p(-0.92,s*0.46,0.34),p(0.91,s*0.46,0.34),p(1.38,0,0.7)];
    R.poly([...rim,p(0.86,s*0.26,0),p(-0.83,s*0.26,0)],V.teal);
    R.glowLine(rim,0.076,ink);
  }
  for(const [x,h,color] of [[-0.6,0.63,scarlet],[0,0.87,gold],[0.58,0.52,garland]]) {
    const z=p(x,0,0.15)[2];
    R.box(x,0,z,z+h,0.51,0.53,color);
    R.box(x,0,z,z+h+0.016,0.078,0.55,ivory);
    for(const s of [-1,1]) R.line([[x,0,z+h],[x+0.17*s,0,z+h+0.1+0.055*Math.sin(3*t+x)],[x+0.15*s,0,z+h]],0.046,ivory);
  }
}
function dessert(R,t,ink) {
  const ring = (r,z) => circle(16,a=>[r*Math.cos(a),r*Math.sin(a),z]);
  const rows = [[0.46,0.1],[0.58,0.55,ivory],[0.63,0.88,V.carmine],[0.7,1.35,ivory],[0.73,1.62,scarlet]];
  for(let i=1;i<rows.length;i++){
    const a=ring(...rows[i-1]),b=ring(...rows[i]);
    a.forEach((q,j)=>R.poly([q,a[(j+1)%16],b[(j+1)%16],b[j]],rows[i][2]));
  }
  const rim=ring(0.76,1.62);
  R.glowLine([...rim,rim[0]],0.085,ink);
  R.ball([0,0,1.66],0.69,ivory);
  for (let i=0;i<7;i++) {
    const a=i*2*Math.PI/7;
    R.ball([0.49*Math.cos(a),0.49*Math.sin(a),1.86],0.246,i%2?ivory:scarlet);
  }
  R.line([[0.28,0,2],[0.81,0,2.94]],0.114,V.teal);
  star(R,-0.17,0,2.51+0.07*Math.sin(t*2),0.36,ink);
}
function garden(R,scene,t,ink) {
  if (scene === "fawns") {
    fawn(R,-0.92,1.12,t,false);
    fawn(R,1.04,0.77,t,true);
  } else if (scene === "stars") {
    for (let i=0;i<5;i++) {
      const x=(i-2)*0.77,h=1.51-Math.abs(i-2)*0.29;
      R.line([[x,0,0],[x,0,h]],0.064,pine);
      star(R,x,0,h,0.47,Math.floor(t*3)%5===i?ivory:ink);
    }
  } else if (scene === "flowers") {
    for (const x of [-1.23,0,1.23]) {
      for(let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        const petal=(ang,r,h)=>[x+r*Math.sin(ang),r*Math.cos(ang),h];
        R.poly([[x,0,0.7],petal(a-0.65,0.32,0.83),petal(a,0.68,0.49),petal(a+0.65,0.32,0.83)],i%2?scarlet:merlot);
        R.line([[x,0,0.02],petal(a,0.54,0.43)],0.135,garland);
      }
      R.glow([x,0,0.83],0.137,glint);
      R.glow([x,0.62,0.27],0.149,ink);
    }
  } else if (scene === "beacon") lighthouse(R,t,ink);
  else if (scene === "skiff") boat(R,t,ink);
  else dessert(R,t,ink);
}
export function gardenScene(R,item) {
  const t=state.villaClock || 0, ink=lighting()?.color || V.light;
  R.at(1.4,()=>{
    garden(R,item.scene,t,ink);
    for(let i=0;i<12;i++) R.glow([(i-5.5)*0.28,0.72,0.18+0.064*Math.sin(t*2+i)],0.061,ink);
  });
}

export function bell(R) {
  const show = lighting(), pull = state.parkWalk?.bellPull;
  const t = pull ? state.villaClock - pull.start : show ? state.villaClock - show.strike : 0;
  const { angle, grip, knot } = bellAt(t, pull?.side ?? show?.side);
  const p=(x,y,h)=>[x*Math.cos(angle)-h*Math.sin(angle),y,3.02+h*Math.cos(angle)+x*Math.sin(angle)];
  R.at(1.6,()=>{
    R.box(0,0,0,0.18,1.23,0.8,merlot);
    for(const x of [-0.55,0.55]) {
      R.box(x,0,0.18,3.12,0.13,0.21,scarlet);
      for(let i=0;i<8;i++) R.glow([x,0.115,0.35+i*0.335],0.062,show?.color || glint);
    }
    R.box(0,0,3.02,3.19,1.53,0.34,pine);
    star(R,0,0,3.45,0.318,show?.color || glint);
    const rim=(r,h)=>circle(16,a=>p(r*Math.cos(a),r*Math.sin(a),h));
    const rows=[[0.06,0],[0.24,-0.13],[0.31,-0.55],[0.45,-0.72],[0.45,-0.8]];
    for(let j=1;j<rows.length;j++){
      const a=rim(...rows[j-1]),b=rim(...rows[j]);
      a.forEach((q,i)=>R.poly([q,a[(i+1)%16],b[(i+1)%16],b[i]],j===4?V.bronze:gold));
    }
    R.ball(p(0,0,-0.81),0.115,glint);
    R.line([p(0,0,-0.89),grip,knot],0.043,ivory);
    R.dot(knot,0.12,scarlet);
  });
}
