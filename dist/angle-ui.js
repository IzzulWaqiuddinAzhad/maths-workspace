import {mountLoci} from './locus-ui.js?v=1';
import {mountStatistics} from './statistics/ui.js?v=15';
import {mountTransformations} from './transform-ui.js?v=30';
import {mountWorksheet} from './worksheet-ui.js?v=21';
import {LabelLayout,polarCandidates,paintLabel} from './label-layout.js?v=18';
import {installCanvasOwnership} from './interaction.js?v=13';
import {zoomAt} from './core.js?v=14';
import {mountVisualProof} from './proof-ui.js?v=22';
import {angleMark} from './angle-renderer.js?v=11';
import {AngleModel,pointerWorld,TIERS,quizQuestion,displayValues} from './angle-model.js?v=18';
import {calculatorPanel} from './calculator-panel.js?v=13';
export function mountAngleExplorer({trigger,language=()=> 'en'}){
 const dialog=document.createElement('dialog');dialog.id='angleExplorer';dialog.className='angle-explorer';document.body.append(dialog);
 let disposeScreen=null,disposeGesture=null;const angleLabels=new LabelLayout();const models={straight:new AngleModel('straight'),circle:new AngleModel('circle')};let mode='straight',screen='library',shown=false,q=null,attempts=0,complete=false,tier=1,active=null,view={x:0,y:0,zoom:1},camera={x:0,y:0,zoom:1};
 const tr=(a,b)=>language()==='bm'?b:a,model=()=>models[mode],get=id=>dialog.querySelector('#'+id);
 const button=(id,a,b)=>`<button id="${id}">${tr(a,b)}</button>`;
 const point=(angle,r)=>({x:Math.cos(angle*Math.PI/180)*r,y:-Math.sin(angle*Math.PI/180)*r});
 function geometry(){if(screen!=='quiz')return{rays:model().rays,regions:model().regions(),rotation:0};let a=0;return{rotation:q.rotation,rays:q.values.map((v,i)=>{const r={id:'q'+i,angle:a,isFixed:true};a+=v;return r}).concat(mode==='straight'?[{id:'end',angle:180,isFixed:true}]:[]),regions:q.values.map((v,i)=>({start:q.values.slice(0,i).reduce((s,n)=>s+n,0),currentValue:v,label:q.labels[i]}))};}
 function draw(){const canvas=get('angleCanvas');if(!canvas)return;const box=canvas.getBoundingClientRect(),w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);if(!w||!h)return;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);view={x:w/2+camera.x,y:h/2+camera.y,zoom:Math.min(w,h)/360*camera.zoom};ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);const dark=document.body.classList.contains('dark'),ink=dark?'#f4f7ff':'#172033',g=geometry(),labelRequests=[];
 for(const [i,r]of g.regions.entries()){const a=(r.start+g.rotation)*Math.PI/180,b=(r.start+r.currentValue+g.rotation)*Math.PI/180;ctx.strokeStyle='#000';ctx.lineWidth=1.3/view.zoom;angleMark(ctx,{start:-a,sweep:a-b,radius:55,fill:dark?(i%2?'#637b9e':'#8196b4'):(i%2?'#dce8f8':'#ecf2fa'),rightAngleDisplay:'marker-and-value'});labelRequests.push({id:'region:'+i,text:r.label??displayValues(g.regions,model().total)[i]+'°',candidates:polarCandidates({x:view.x,y:view.y},-(r.start+r.currentValue/2+g.rotation)*Math.PI/180,Math.max(55*view.zoom+20,82*view.zoom),{spread:Math.min(.2,r.currentValue*Math.PI/1080),rings:8})});}

 for(const ray of g.rays){const p=point(ray.angle+g.rotation,132);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(p.x,p.y);ctx.strokeStyle=ink;ctx.lineWidth=2/view.zoom;ctx.stroke();if(!ray.isFixed){ctx.beginPath();ctx.arc(p.x,p.y,8/view.zoom,0,Math.PI*2);ctx.fillStyle='#4c91ff';ctx.fill();}}
 for(const ray of g.rays){const edge=point(ray.angle+g.rotation,55);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(edge.x,edge.y);ctx.strokeStyle='#000';ctx.lineWidth=1.3/view.zoom;ctx.stroke();}
 ctx.fillStyle=ink;ctx.beginPath();ctx.arc(0,0,3/view.zoom,0,Math.PI*2);ctx.fill();angleLabels.begin({bounds:{x:6,y:6,w:w-12,h:h-12},segments:g.rays.map(ray=>{const p=point(ray.angle+g.rotation,132);return [{x:view.x,y:view.y},{x:view.x+p.x*view.zoom,y:view.y+p.y*view.zoom}]}),points:[{x:view.x,y:view.y}],arcs:g.regions.map(r=>({p:{x:view.x,y:view.y},radius:55*view.zoom,start:-(r.start+g.rotation)*Math.PI/180,sweep:-r.currentValue*Math.PI/180}))});ctx.font=`600 ${14/view.zoom}px sans-serif`;for(const request of labelRequests){const placed=angleLabels.place({...request,width:ctx.measureText(request.text).width*view.zoom,height:16});paintLabel(ctx,{...placed,x:(placed.x-view.x)/view.zoom,y:(placed.y-view.y)/view.zoom},{ink,background:dark?'#1b2028':'#f2f6fd',scale:view.zoom});}angleLabels.end();if(get('relationship'))get('relationship').textContent=displayValues(model().regions(),model().total).map(v=>v+'°').join(' + ')+` = ${model().total}°`;
 }
 function bind(){const c=get('angleCanvas');if(!c)return;const pos=e=>{const box=c.getBoundingClientRect();return pointerWorld(e,{left:box.left+c.clientLeft,top:box.top+c.clientTop},view)};
 const pointers=new Map();const ownership=installCanvasOwnership(c,()=>{active=null;pointers.clear()});disposeGesture=()=>{ownership.dispose();pointers.clear();active=null};
 const screenPoint=e=>{const r=c.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 c.onpointerdown=e=>{if(screen==='quiz'||e.button!==0||!ownership.allowed())return;e.preventDefault();c.setPointerCapture(e.pointerId);pointers.set(e.pointerId,screenPoint(e));if(pointers.size===2){const [a,b]=[...pointers.values()];active={pinch:true,view:{...view},camera:{...camera},centre:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};return;}if(active)return;const p=pos(e);let nearest=null,best=20/view.zoom;for(const ray of model().rays){if(ray.isFixed)continue;const h=point(ray.angle,132),d=Math.hypot(p.x-h.x,p.y-h.y);if(d<best){best=d;nearest=ray.id}}active=nearest?{id:nearest,pointer:e.pointerId}:{pan:true,pointer:e.pointerId,x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y};};
 c.onpointermove=e=>{if(!pointers.has(e.pointerId)||!active)return;pointers.set(e.pointerId,screenPoint(e));if(active.pinch){const [a,b]=[...pointers.values()];if(!b)return;const centre={x:(a.x+b.x)/2,y:(a.y+b.y)/2},next=zoomAt(active.view,active.centre,Math.hypot(a.x-b.x,a.y-b.y)/active.distance);camera={x:next.x+centre.x-active.centre.x-c.clientWidth/2,y:next.y+centre.y-active.centre.y-c.clientHeight/2,zoom:active.camera.zoom*next.zoom/active.view.zoom};}else if(e.pointerId!==active.pointer)return;else if(active.pan){camera.x=active.cx+e.clientX-active.x;camera.y=active.cy+e.clientY-active.y}else model().move(active.id,pos(e));draw()};
 const end=e=>{pointers.delete(e.pointerId);if(active?.pinch){pointers.clear();active=null;}else if(active?.pointer===e.pointerId)active=null};c.onpointerup=end;c.onpointercancel=end;c.onlostpointercapture=end;c.onwheel=e=>{if(screen==='quiz')return;e.preventDefault();const p=screenPoint(e),next=zoomAt(view,p,Math.exp(-e.deltaY*.001));camera={x:next.x-c.clientWidth/2,y:next.y-c.clientHeight/2,zoom:camera.zoom*next.zoom/view.zoom};draw()};

 }
 function resetCamera(){camera={x:0,y:0,zoom:1};draw()}
 function newQuestion(){q=quizQuestion(mode,tier);attempts=0;complete=false;shown=false;screen='quiz';camera={x:0,y:0,zoom:1};render()}
 function submit(e){e.preventDefault();if(complete)return;const raw=get('answer').value.trim();if(!raw)return;attempts++;if(Math.abs(Number(raw)-q.answer)<.001){complete=true;get('feedback').textContent=tr('Correct','Betul');get('nextQuestion').hidden=false;get('showWorking').hidden=false;get('submitAnswer').disabled=true;}else{get('feedback').textContent=mode==='straight'?tr('Think about the total angle on a straight line.','Fikirkan jumlah sudut pada garis lurus.'):tr('Think about the total angle around a point.','Fikirkan jumlah sudut di sekeliling titik.');if(attempts>=2)get('showWorking').hidden=false;}}
 function calculator(){calculatorPanel(language).toggle(get('calcToggle'),dialog);}
 function disposeCurrent(){
  disposeScreen?.();disposeScreen=null;
  disposeGesture?.();disposeGesture=null;
  calculatorPanel(language).detach();active=null;
 }
 function backToLibrary(){screen='library';render()}
 function render(){
 disposeCurrent();
 dialog.innerHTML=`<button class="close explorer-close" id="closeExplorer" aria-label="${tr('Close','Tutup')}">×</button>`;
 get('closeExplorer').onclick=()=>dialog.close();
 if(screen==='loci'){disposeScreen=mountLoci(dialog,{language,back:backToLibrary});return;}
 if(screen==='statistics'){disposeScreen=mountStatistics(dialog,{language,back:backToLibrary});return;}
 if(screen==='transform'){disposeScreen=mountTransformations(dialog,{language,back:backToLibrary});return;}
 if(screen==='worksheet'){disposeScreen=mountWorksheet(dialog,{mode,language:language(),back:()=>{screen='explore';render()}});return;}
 if(screen==='proof'){disposeScreen=mountVisualProof(dialog,{language,back:backToLibrary});return;}
 if(screen==='library'){
  dialog.insertAdjacentHTML('beforeend',`<div class="explorer-library">
   <span class="explorer-kicker">${tr('Exploration library','Perpustakaan penerokaan')}</span>
   <h2>${tr('Explore mathematics','Terokai matematik')}</h2>
   <details open><summary>${tr('Lines and Angles','Garis dan Sudut')}</summary>
    <div class="library-items">
     ${button('straight','Angles on a Straight Line','Sudut pada Garis Lurus')}
     ${button('circle','Angles Around a Point','Sudut di Sekeliling Titik')}
    </div>
   </details>
   <details open><summary>${tr('Interior angles','Sudut pedalaman')}</summary>
    <div class="library-items">${button('visualProof','Triangles, quadrilaterals and more','Segi tiga, segi empat dan banyak lagi')}</div>
   </details>
   <details open><summary>${tr('Transformations','Transformasi')}</summary>
    <div class="library-items">${button('transformStudio','Translation, reflection and rotation','Translasi, pantulan dan putaran')}</div>
   </details>
   <details open><summary>${tr('Loci in two dimensions','Lokus dalam dua dimensi')}</summary>
    <div class="library-items">${button('locusStudio','Fixed and equal distances','Jarak tetap dan jarak yang sama')}</div>
   </details>
   <details open><summary>${tr('Statistics','Statistik')}</summary>
    <div class="library-items">
     ${button('statisticsStudio','Ungrouped data','Data tak terkumpul')}
     <button disabled>${tr('Grouped data · coming next','Data terkumpul · akan datang')}</button>
    </div>
   </details>
  </div>`);
  get('locusStudio').onclick=()=>{screen='loci';render()};
  get('statisticsStudio').onclick=()=>{screen='statistics';render()};
  get('transformStudio').onclick=()=>{screen='transform';render()};
  get('visualProof').onclick=()=>{screen='proof';render()};
  for(const m of ['straight','circle'])get(m).onclick=()=>{mode=m;screen='explore';shown=false;camera={x:0,y:0,zoom:1};render()};
  return;
 }
 dialog.insertAdjacentHTML('beforeend',`<div class="explorer-head"><div>${button('back','← Library','← Pustaka')}<span class="explorer-kicker">${tr('Lines and Angles','Garis dan Sudut')}</span><h2>${mode==='straight'?tr('Angles on a Straight Line','Sudut pada Garis Lurus'):tr('Angles Around a Point','Sudut di Sekeliling Titik')}</h2></div></div>`);get('back').onclick=()=>{screen='library';render()};
 if(screen==='tiers'){dialog.insertAdjacentHTML('beforeend',`<h3>${tr('Choose a quiz tier','Pilih tahap kuiz')}</h3><div class="tier-list">${TIERS.map((t,i)=>`<button data-tier="${i+1}"><strong>${tr('Tier','Tahap')} ${i+1} — ${tr(t[0],t[1])}</strong><span>${tr(t[2],t[3])}</span></button>`).join('')}</div>${button('returnExplore','Return to exploration','Kembali ke penerokaan')}`);dialog.querySelectorAll('[data-tier]').forEach(b=>b.onclick=()=>{tier=+b.dataset.tier;newQuestion()});get('returnExplore').onclick=()=>{screen='explore';render()};return;}
 const quiz=screen==='quiz';dialog.insertAdjacentHTML('beforeend',`<div class="explorer-grid"><section><canvas id="angleCanvas" class="angle-stage" aria-label="Interactive angle diagram"></canvas><p class="angle-instruction">${quiz?tr('Find','Cari')+' '+q.symbol:tr('Drag a blue handle. Drag empty space to pan; scroll to zoom.','Seret pemegang biru. Seret ruang kosong untuk alih; skrol untuk zum.')}</p>${quiz?'':button('resetView','Reset view','Tetapkan semula paparan')}</section><section class="explorer-side">${quiz?`<p>${tr('Tier','Tahap')} ${tier} — ${tr(TIERS[tier-1][0],TIERS[tier-1][1])}</p>${button('changeTier','Change Tier','Tukar Tahap')}<form id="answerForm" class="quiz-card"><label>${q.symbol} = <input id="answer" aria-label="${tr('Answer','Jawapan')}" type="number" min="0" max="360" step="any" data-math-mode="angle" required>${q.algebra?'':'°'}</label><button id="submitAnswer" class="primary">${tr('Submit','Hantar')}</button><p id="feedback" aria-live="polite"></p></form><button id="showWorking" hidden>${tr('Show Working','Tunjuk Cara Kerja')}</button><pre id="working" hidden></pre><button id="nextQuestion" hidden>${tr('Next Question','Soalan Seterusnya')}</button>${button('calcToggle','Calculator','Kalkulator')}`:`<div class="total-card" ${shown?'':'hidden'}><span>${tr('Angle relationship','Hubungan sudut')}</span><strong id="relationship"></strong></div><div class="explorer-actions">${button('addRay','+ Add Ray','+ Tambah Sinar')}${button('removeRay','− Remove Ray','− Buang Sinar')}${button('toggleRelationship',shown?'Hide Relationship':'Show Relationship',shown?'Sembunyikan Hubungan':'Tunjuk Hubungan')}${button('test','Test Yourself','Uji Diri')}${button('worksheet','Generate Exercise PDF','Jana PDF Latihan')}</div>`}</section></div>`);
 if(quiz){get('answerForm').onsubmit=submit;get('changeTier').onclick=()=>{screen='tiers';render()};get('nextQuestion').onclick=newQuestion;get('showWorking').onclick=()=>{get('working').hidden=false;get('working').textContent=q.steps.join('\n');complete=true;get('nextQuestion').hidden=false;get('submitAnswer').disabled=true;};get('calcToggle').onclick=calculator;get('calcToggle').dataset.calculatorToggle='';}else{get('addRay').disabled=model().rays.length>=8;get('removeRay').disabled=mode==='straight'?model().rays.length===2:model().rays.length===1;get('addRay').onclick=()=>{model().add();render()};get('removeRay').onclick=()=>{model().remove();render()};get('toggleRelationship').onclick=()=>{shown=!shown;render()};get('test').onclick=()=>{shown=false;screen='tiers';render()};get('worksheet').onclick=()=>{screen='worksheet';render()};get('resetView').onclick=resetCamera;}
 draw();bind();}
 new ResizeObserver(()=>draw()).observe(dialog);dialog.onclose=()=>{if(!dialog.open)disposeCurrent()};trigger.onclick=()=>{screen='library';dialog.showModal();render()};return{open:()=>trigger.click()};
}
