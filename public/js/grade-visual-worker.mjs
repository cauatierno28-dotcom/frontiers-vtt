import {sugerirGradeVisual} from './grade-visual.mjs?v=120';
self.onmessage=({data})=>{
  try { self.postMessage(sugerirGradeVisual(data.raster,data.mapWidth,data.mapHeight)); }
  catch { self.postMessage(null); }
};
