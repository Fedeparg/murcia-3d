// Perfiles de calidad
export const QUALITY = {
  baja: { radius: 330, corte: 235, workers: 1, treeNear: 55, treeFar: 330, treeMax: 130, props: .6, farStep: 50, farB: 2500, shadow: 1024, ext: 70, px: 1, msaa: 0, bloom: false, ao: false, parked: 110, far: 700 },
  media: { radius: 430, corte: 285, workers: 2, treeNear: 95, treeFar: 480, treeMax: 260, props: .85, farStep: 25, farB: 5000, shadow: 2048, ext: 100, px: 1.25, msaa: 4, bloom: true, ao: false, parked: 160, far: 900 },
  alta: { radius: 560, corte: 400, workers: 2, treeNear: 130, treeFar: 640, treeMax: 420, props: 1, farStep: 25, farB: 9000, shadow: 4096, ext: 135, px: 2, msaa: 4, bloom: true, ao: true, parked: 230, far: 1100 },
};
