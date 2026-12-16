// Esquinas interiores de las islas de Mora y Cañas, en metros del plano
// local. Se apartan de las rampas, los túneles, los bancos y la calzada.
export const islandCorners = [
  [-31,-78],[-21,-84],[-10,-78],[-11,-58],[-31,-34],[-7,-34],
  [11,-81],[28,-81],[7,-57],[29,-37],[6.6,-26],
  [-31,-20],[-7,-20],[-14,-5],[-31,-5],
  [8,-17],[29,-24],[29,-5],[14,-5],
  [-31,5],[-14,5],[-8.5,16],[-10,27],[-31,27],
  [14,5],[29,5],[9,16],[10.5,27],[29,27],
  [-31,37],[-11,37],[-13,57],[-31,57],
  [12,37],[29,37],[15,57],[29,57],
];

// Alumbrado anterior dentro del parque. Se conserva el de la calle y el Palacio.
const previous = [[-6,-34.65],[6.02,-54.8],[-14.22,4.32],[14.6,-4.55],[9.65,27.85],[-12.32,58],
  [29.5,16.4],[-28.7,43.9],[-8.3,-81.5],[20.4,60.7]];
export function makeParkLighting(site,ppm) {
  if (!site) return { lamps:[], replaces:()=>false };
  const c=Math.cos(site.ang)*ppm, s=Math.sin(site.ang)*ppm;
  const point=([u,v])=>({ x:site.ox+u*c-v*s, y:site.oy+u*s+v*c });
  const lamps=islandCorners.map((corner,i)=>({ ...point(corner), id:"mora-farola-"+i,
    kind:"villa-lamp", angle:site.ang, widthM:0.68, heightM:4.5 }));
  const old=previous.map(point);
  const replaces = ({x,y}) => x>=site.x0 && x<=site.x1 && y>=site.y0 && y<=site.y1
    && old.some(p=>(p.x-x)**2+(p.y-y)**2 < 1.6**2);
  return { lamps,replaces };
}
