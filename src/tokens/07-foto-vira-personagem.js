/* trackers compartilhados de outras pessoas que eu fixei */
  var sharedPanels=Object.keys(S.shared).filter(function(id){
    return !S.panels.some(function(p){return p.trackerId===id})&&layout['shared-'+id]&&!layout['shared-'+id].hidden;
  }).map(function(id){return{id:'shared-'+id,type:'recurso',title:S.shared[id].tracker.title,trackerId:id,data:{}}});
  layer.innerHTML=visible.concat(sharedPanels).map(widgetHtml).join('');
  $$('[data-drag]',layer).forEach(function(head){
    head.addEventListener('pointerdown',function(e){
      if(e.target.closest('button'))return;
      var widget=head.closest('.fx-widget'),id=head.dataset.drag;
      var startX=e.clientX,startY=e.clientY,origX=widget.offsetLeft,origY=widget.offsetTop;
      function move(ev){
        widget.style.left=clamp(origX+ev.clientX-startX,0,window.innerWidth-80)+'px';
        widget.style.top=clamp(origY+ev.clientY-startY,0,window.innerHeight-60)+'px';
      }
      function up(){
        document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);
        var l=S.layouts[S.profile][id]||(S.layouts[S.profile][id]={});
        l.x=widget.offsetLeft;l.y=widget.offsetTop;l.w=widget.offsetWidth;l.h=widget.offsetHeight;save();
      }
      document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);
    });
  });
  $$('.fx-widget',layer).forEach(function(w){
    w.addEventListener('pointerup',function(){
      var l=S.layouts[S.profile][w.dataset.widget]||(S.layouts[S.profile][w.dataset.widget]={});
      l.w=w.offsetWidth;l.h=w.offsetHeight;save();
    });
  });
  $$('[data-panel-field]',layer).forEach(function(input){
    input.addEventListener('input',function(){
      var panel=S.panels.filter(function(p){return p.id===input.dataset.panel})[0];if(!panel)return;
      var f=input.dataset.panelField;
      panel.data[f]=input.type==='number'?Number(input.value):input.value;save();
    });
  });
  $$('[data-attr-die]',layer).forEach(function(input){
    input.addEventListener('change',function(){
      var panel=S.panels.filter(function(p){return p.id===input.dataset.panel})[0];if(!panel)return;
      panel.data.attrs[input.dataset.attrDie]=clamp(Number(input.value)||8,2,100);save();
    });
  });
  $$('[data-trk-direct]',layer).forEach(function(input){
    input.addEventListener('change',function(){
      var t=trackerById(input.dataset.trkDirect);if(t)setTrackerValue(t,Number(input.value));
    });
  });
  $$('[data-free-field]',layer).forEach(function(input){
    input.addEventListener('input',function(){
      var panel=S.panels.filter(function(p){return p.id===input.dataset.panel})[0];if(!panel)return;
      panel.data.fields[Number(input.dataset.freeField)]=input.value;save();
    });
  });
}
function advanceRound(previewOnly){
  var affected=S.trackers.filter(function(t){return t.automation&&t.advancePerTurn});
  if(previewOnly)return affected;
  affected.forEach(function(t){setTrackerValue(t,t.value+t.advancePerTurn,'rodada')});
  return affected;
}

