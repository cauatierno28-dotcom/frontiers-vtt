/* Dedicated same-origin worker. Only already-authorized dice metadata enters. */
importScripts('/vendor/cannon.js?v=0.6.2','/js/dados3d.js?v=8','/js/dados-fisica.js?v=11');
self.onmessage=function(ev){
 try{
   var data=ev.data||{}, plan=self.FrontiersDadosFisica.simulate(data.id,data.corpos,data.lance);
   self.postMessage({plan:plan},plan?plan.tracks.map(function(t){return t.frames.buffer;}):[]);
 }catch(_){ self.postMessage({plan:null}); }
};
