// LA PUNTA DE CADA ESQUINA DE CADA ISLA, en metros del plano local del parque. Medidas sobre la isla de verdad —el
// césped menos los pisos, su cordón (`materials.json → centro.kerbWidthM`), las gradas y la acera de las calles con el
// suyo—: la esquina convexa, con la base de la farola (0,36 m) a 0,3 m del borde, así queda sobre el césped junto al
// cordón y no se sale al gris. Si en la punta hay algo (un mural, una banca, un árbol, el pie de un túnel), la farola
// se corre por el borde lo justo. Los parlantes de la temporada se sientan a medio borde, lejos de ellas.
export const islandCorners = [
  [24.22,-84.8],[-18.79,-76.43],[-36.69,-72.93],[-12.02,-68.44],[36.58,-50.31],[27.44,-34.14],
  [-32.92,-32.26],[-31.96,-22.03],[5.45,-26.3],[27.18,-23.66],[5.4,-13.64],[-30.29,-4.31],
  [-14.18,-4.31],[13.86,-4.28],[26.84,-4.29],[-29.54,3.98],[-14.24,3.94],[13.88,3.97],
  [26.7,3.95],[-27.25,27.74],[-8.82,27.72],[9.21,27.75],[26.28,27.73],[-26.5,35.96],
  [-9.75,35.92],[10.36,35.9],[26.14,35.97],[-24.43,58.02],[-12.16,57.9],[13.57,57.63],
  [25.76,57.5],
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
