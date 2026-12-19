import {screenToWorld,worldToScreen} from './core.js?v=14';
import {installCanvasOwnership} from './interaction.js?v=13';
import {bindRepeatingButton} from './direction-pad.js?v=1';
import {newAnnotation} from './transform-model.js?v=29';
import {LabelLayout} from './label-layout.js?v=18';
import {createLocus,geometry,distance,nearest} from './locus-model.js?v=1';
import {LocusTrace} from './locus-trace.js?v=1';
import {clamp,fitField,keepFieldVisible,pinchField,referenceAt,moveReference,station,turnGates} from './locus-board.js?v=1';
import {drawField} from './locus-render.js?v=1';

const maps={
  point:['One gate','Satu pintu','<circle cx="12" cy="12" r="3.5" fill="currentColor"/>'],
  line:['One path','Satu laluan','<path d="M2 17 22 7"/>'],
  gates:['Two gates','Dua pintu','<circle cx="5" cy="12" r="3" fill="currentColor"/><circle cx="19" cy="12" r="3" fill="currentColor"/>'],
  parallel:['Parallel paths','Laluan selari','<path d="M2 12 22 3M2 21 22 12"/>'],
  crossing:['Crossing paths','Laluan bersilang','<path d="M2 19 22 5M2 5 22 19"/>']
};
const icons={
  pencil:'<path d="M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4"/>',
  undo:'<path d="M9 5 3 11l6 6M4 11h11a6 6 0 0 1 6 6v2"/>',
  reset:'<path d="M3 4v6h6M3.5 10a9 9 0 1 1 2.1 8"/>',
  fit:'<path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/><circle cx="12" cy="12" r="3"/>',
  eye:'<path d="M2 12Q12-3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  move:'<path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>',
  pin:'<path d="M19 10c0 5-7 12-7 12s-7-7-7-12a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  arrow:'<path d="M3 12h18M14 5l7 7-7 7"/>'
};
const svg=(key,rotation=0)=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><g transform="rotate(${rotation} 12 12)">${icons[key]||maps[key][2]}</g></svg>`;
const arrows=[
  ['ArrowLeft',-1,0,180,'Left','Kiri'],['ArrowUp',0,-1,-90,'Up','Atas'],
  ['ArrowDown',0,1,90,'Down','Bawah'],['ArrowRight',1,0,0,'Right','Kanan']
];
const rules={eq:['Exactly','Tepat'],lt:['Less than','Kurang'],gt:['More than','Lebih']};
const metres=n=>Number(n.toFixed(2))+' m';

function question(s,t) {
  const d=s.radius+' m',from={eq:t('exactly','tepat'),lt:t('less than','kurang daripada'),gt:t('more than','lebih daripada')}[s.rule];
  if(s.kind==='point'||s.kind==='line'){
    const feature=s.kind==='point'?t('gate A','pintu A'):t('path a','laluan a');
    return t(`Where can P be ${from} ${d} from ${feature}?`,`Di manakah P berjarak ${from} ${d} dari ${feature}?`);
  }
  if(s.kind==='gates')return s.extra?
    t(`Where can P be ${d} from both A and B?`,`Di manakah P berjarak ${d} dari A dan juga B?`):
    t('Where can P be equidistant from gates A and B?','Di manakah P berjarak sama dari pintu A dan B?');
  return s.extra?
    t(`Where can P be equidistant from both paths and ${d} from O?`,`Di manakah P berjarak sama dari kedua-dua laluan dan ${d} dari O?`):
    t('Where can P be equidistant from paths a and b?','Di manakah P berjarak sama dari laluan a dan b?');
}

function answer(s,g,t){
  if(s.extra){
    const n=g.solutions.length;
    return n?t(`${n} possible ${n===1?'site':'sites'} where both conditions hold.`,`${n} lokasi memenuhi kedua-dua syarat.`):
      t('No possible site. The circles do not meet.','Tiada lokasi yang sesuai. Bulatan tidak bertemu.');
  }
  if(s.rule!=='eq'){
    const inside=s.rule==='lt';
    const where=s.kind==='point'?(inside?t('Inside the circle','Di dalam bulatan'):t('Outside the circle','Di luar bulatan')):
      (inside?t('Between the two lines','Di antara dua garis'):t('Beyond the two lines','Di luar dua garis'));
    return where+t('. The dashed boundary is excluded.','. Sempadan putus-putus tidak termasuk.');
  }
  return {
    point:t(`A circle of radius ${s.radius} m centred at A.`,`Bulatan berpusat di A dengan jejari ${s.radius} m.`),
    line:t(`Two parallel lines, one ${s.radius} m on each side of a.`,`Dua garis selari, ${s.radius} m di kedua-dua belah a.`),
    gates:t('The perpendicular bisector of AB.','Pembahagi dua sama serenjang bagi AB.'),
    parallel:t(`One parallel line midway between the paths, ${s.gap/2} m from each.`,`Satu garis selari di tengah, ${s.gap/2} m dari setiap laluan.`),
    crossing:t('Both angle bisectors through O. They meet at 90°.','Kedua-dua pembahagi dua sama sudut melalui O bersilang pada 90°.')
  }[s.kind];
}

function lesson(t) {
  const group=(label,keys)=>`<div class="loc-family" role="group" aria-label="${label}"><strong>${label}</strong><div>
    ${keys.map(k=>`<button data-map="${k}">${svg(k)}${t(...maps[k])}</button>`).join('')}</div></div>`;
  const adjust=(key,label,min,max,unit='m')=>`<div class="loc-adjust" data-setting="${key}">
    <label for="loc-${key}">${label}</label>
    <span><input type="number" id="loc-${key}" aria-label="${label}" data-key="${key}" data-math-mode="integer" data-math-unit="${unit}" min="${min}" max="${max}" step="1" readonly inputmode="none"></span>
    <input type="range" min="${min}" max="${max}" step="1" aria-label="${label}" data-key="${key}">
    </div>`;
  const toggle=(key,name)=>`<label class="loc-toggle" data-setting="${key}"><input id="loc-${key}" type="checkbox"><span>${name}</span></label>`;
  return `<div id="locusExplorer">
    <div class="loc-top">
      <button id="loc-back">← ${t('Library','Pustaka')}</button>
      <h2>${t('Loci','Lokus')}</h2>
      <span class="loc-context">${t('School field · Water station P','Padang sekolah · Stesen air P')}</span>
      <button id="loc-sketch">${svg('pencil')}<span></span></button>
      <button id="loc-undo" aria-label="${t('Undo sketch stroke','Buat asal lakaran')}" title="${t('Undo sketch stroke','Buat asal lakaran')}">${svg('undo')}</button>
      <button id="loc-reset" aria-label="${t('Reset this map','Set semula peta')}">${svg('reset')}<span>${t('Reset','Set semula')}</span></button>
      <button id="loc-reveal">${svg('eye')}<span></span></button>
    </div>
    <div class="loc-nav">
      ${group(t('1  Fixed distance','1  Jarak tetap'),['point','line'])}
      ${group(t('2  Equal distances','2  Jarak sama'),['gates','parallel','crossing'])}
    </div>
    <div class="loc-work">
      <div class="loc-board">
        <div class="loc-question"><h3 id="loc-question"></h3><button id="loc-fit" aria-label="${t('Fit map','Muatkan peta')}" title="${t('Fit map','Muatkan peta')}">${svg('fit')}</button></div>
        <div class="loc-paper"><canvas id="loc-field" tabindex="0" aria-labelledby="loc-question" aria-describedby="loc-hint loc-results"></canvas></div>
        <div class="loc-result" id="loc-results" role="status">
          <div id="loc-values"></div><strong id="loc-status"></strong>
        </div>
        <div id="loc-hint"></div>
      </div>
      <div class="loc-controls">
        <div class="loc-setup">
          <div class="loc-title">${t('Map settings','Tetapan peta')}</div>
          <div class="loc-rules" data-setting="rules" role="group" aria-label="${t('Distance rule','Syarat jarak')}">
           ${Object.entries(rules).map(([k,names])=>`<button data-rule="${k}">${t(...names)}</button>`).join('')}
          </div>
          <div class="loc-gates" data-setting="gates"><strong id="loc-separation"></strong><button id="loc-turn">${t('Turn gates 45°','Putar pintu 45°')}</button></div>
          ${adjust('gap',t('Path separation','Jarak laluan'),10,80)}
          ${adjust('opening',t('Angle at O','Sudut di O'),20,160,'°')}
          ${toggle('extra','')}
          ${adjust('radius',t('Distance','Jarak'),5,80)}
          <button id="loc-edit">${svg('move')}<span></span></button>
        </div>
        <div class="loc-testing">
          <div class="loc-title">${t('Move P','Gerakkan P')} <span>5 m</span></div>
          <div class="loc-arrows">
            ${arrows.map(([key,,,rot,en,bm])=>`<button data-step="${key}" aria-label="${t(en,bm)} 5 m">${svg('arrow',rot)}</button>`).join('')}
          </div>
          ${toggle('trace',t('Trace matching points','Jejak titik yang sepadan'))}
          <div class="loc-actions"><button id="loc-mark">${svg('pin')}<span></span></button><button id="loc-clear">${t('Clear marks','Padam tanda')}</button></div>
        </div>
      </div>
    </div>
  </div>`;
}

export function mountLoci(host,{language=()=> 'en',back}) {
  const t=(en,bm)=>language()==='bm'?bm:en;
  host.classList.add('locus-mode');
  host.insertAdjacentHTML('beforeend',lesson(t));
  const root=host.querySelector('#locusExplorer'), $=id=>root.querySelector('#loc-'+id);
  const canvas=$('field'), labels=new LabelLayout(), sessions=new Map(), pointers=new Map();
  let s, trace, ink, sketching=false, view, width=0, height=0, reveal=false, editing=false, gesture=null, frame=0;
  const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
  const text=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
  const buttons=Array.from(root.querySelectorAll('[data-step]'));
  const fields=Array.from(root.querySelectorAll('[data-key]'));
  const boxes=Array.from(root.querySelectorAll('[data-setting]'));
  const choices=Array.from(root.querySelectorAll('[data-map],[data-rule]'));
  const traceToggle=$('trace');
  traceToggle.checked=true;
  function refresh(){
    if(!frame) frame=requestAnimationFrame(paint);
  }
  function paint(){
    frame=0;
    if(!width||!height)return;
    const g=geometry(s);
    drawField(canvas,labels,{s,g,trace,ink,draft:gesture?.stroke,turnSide:gesture?.handle?.sign,
      view,width,height,reveal,editing});
    $('undo').disabled=!ink.length;
    const names=g.lines.length?[t('To a','Ke a'),t('To b','Ke b'),'PO']:['PA','PB'];
    if($('values').children.length!==g.distances.length){
      $('values').innerHTML=g.distances.map(()=>'<div><span></span><b></b></div>').join('');
    }
    g.distances.forEach((d,i)=>{
      const row=$('values').children[i];
      text(row.firstChild,names[i]);
      text(row.lastChild,metres(d));
    });
    const status=$('status');
    status.classList.toggle('matched',g.matches);
    text(status,g.matches?t('✓ Matches','✓ Sepadan'):t('No match','Tidak sepadan'));
    const marked=trace.hasMark(s.p);
    $('mark').disabled=!g.matches||marked||editing;
    text($('mark').querySelector('span'),marked?t('Marked','Ditanda'):t('Mark site','Tanda titik'));
    $('clear').disabled=trace.empty;
    if(s.kind==='gates')text($('separation'),'AB = '+metres(distance(s.a,s.b)));
    const hint=$('hint');
    hint.classList.toggle('answer',reveal&&!editing&&!sketching);
    const editHint=g.lines.length?t('Drag a path to move it. Drag ↻ to turn the map.','Seret laluan untuk bergerak. Seret ↻ untuk memutar peta.'):
      t('Drag a gate to move it.','Seret pintu untuk mengalihkannya.');
    text(hint,sketching?t('Sketch your prediction, then tap Done to test it.','Lakarkan ramalan anda. Ketik Selesai untuk mengujinya.'):
      editing?editHint:reveal?answer(s,g,t):
      t('Drag P or tap the field. Each grid step is 5 m.','Seret P atau ketik padang. Setiap langkah grid ialah 5 m.'));
  }
  function controls(){
    const fixed=['line','point'].includes(s.kind),gates=s.kind==='gates',crossing=s.kind==='crossing';
    choices.forEach(el=>pressed(el,el.dataset.map===s.kind||el.dataset.rule===s.rule));
    const shown={rules:fixed,gates,gap:s.kind==='parallel',opening:crossing,extra:gates||crossing,radius:fixed||s.extra,trace:true};
    boxes.forEach(el=>el.hidden=!shown[el.dataset.setting]);
    fields.forEach(el=>el.value=String(s[el.dataset.key]));
    text($('question'),question(s,t));
    $('extra').checked=s.extra;
    text($('extra').nextElementSibling,gates?t('Also '+s.radius+' m from each gate','Juga '+s.radius+' m dari setiap pintu'):
      t('Also '+s.radius+' m from O','Juga '+s.radius+' m dari O'));
    pressed($('reveal'),reveal);
    text($('reveal').querySelector('span'),reveal?t('Hide answer','Tutup jawapan'):t('Teacher reveal','Jawapan guru'));
    pressed($('sketch'),sketching);
    text($('sketch').querySelector('span'),sketching?t('Done','Selesai'):t('Sketch','Lakar'));
    $('undo').hidden=!sketching;
    pressed($('edit'),editing);
    text($('edit').querySelector('span'),editing?t('Done','Selesai'):gates||s.kind==='point'?
      t(gates?'Move gates':'Move gate','Alih pintu'):t('Move or turn paths','Alih atau putar laluan'));
    root.classList.toggle('loc-editing',editing);
    buttons.forEach(b=>b.disabled=editing);
    refresh();
  }
  function fit(){
    view=fitField(s,width,height);
    refresh();
  }
  function resetGesture(){
    if(gesture?.previousTrace) {
      s=gesture.start;trace=gesture.previousTrace;
    }
    gesture=null;pointers.clear();trace?.breakStroke();refresh();
  }
  function choose(kind,fresh=false){
    resetGesture();
    if(s) sessions.set(s.kind,{s,trace,ink});
    const saved=!fresh&&sessions.get(kind);
    s=saved?saved.s:createLocus(kind);
    trace=saved?saved.trace:new LocusTrace();
    ink=saved?saved.ink:[];
    editing=false;sketching=false;reveal=false;
    fit();controls();
    root.querySelector('.loc-controls').scrollTop=0;
  }
  function update(patch){
    resetGesture();
    s={...s,...patch};trace.clear();
    if('rule' in patch||'extra' in patch)reveal=false;
    fit();controls();
  }
  choices.forEach(el=>el.onclick=()=>{
    if(el.dataset.map){if(el.dataset.map!==s.kind) choose(el.dataset.map);}
    else if(el.dataset.rule!==s.rule) update({rule:el.dataset.rule});
  });
  fields.forEach(input=>input.oninput=()=>{
    const key=input.dataset.key, n=Number(input.value);
    if(Number.isInteger(n)&&n>=Number(input.min)&&n<=Number(input.max)&&n!==s[key])update({[key]:n});
  });
  $('extra').onchange=()=>update({extra:$('extra').checked});
  $('turn').onclick=()=>update(turnGates(s));
  $('back').onclick=back;
  $('reset').onclick=()=>choose(s.kind,true);
  $('fit').onclick=()=>{resetGesture();fit();};
  $('sketch').onclick=()=>{resetGesture();editing=false;sketching=!sketching;controls();};
  $('undo').onclick=()=>{resetGesture();ink.pop();refresh();};
  $('edit').onclick=()=>{resetGesture();sketching=false;editing=!editing;controls();};
  $('reveal').onclick=()=>{resetGesture();editing=false;sketching=false;reveal=!reveal;if(reveal)fit();controls();};
  $('clear').onclick=()=>{resetGesture();trace.clear();refresh();};
  $('mark').onclick=()=>{if(geometry(s).matches&&!editing)trace.mark(s.p);refresh();};
  traceToggle.onchange=()=>trace.breakStroke();

  function moveP(p,index){
    s={...s,p};
    const g=geometry(s);
    if(g.matches&&traceToggle.checked){
      const branch=index??nearest(s,p)?.index;
      trace.sample(p,s.rule==='eq'?g.solutions[branch]:null,1/view.zoom,branch);
    }else trace.breakStroke();
    refresh();
    return g.matches;
  }
  function step(key){
    const [,x,y]=arrows.find(row=>row[0]===key);
    const q={x:s.p.x+5*x,y:s.p.y+5*y};
    trace.breakStroke();moveP(q);trace.breakStroke();
    const pos=worldToScreen(q,view);
    if(pos.x<24||pos.y<24||pos.x>width-24||pos.y>height-24)fit();
  }
  const repeating=buttons.map(btn=>bindRepeatingButton(btn,()=>step(btn.dataset.step),
    {enabled:()=>!editing&&!gesture&&root.isConnected}));
  canvas.onkeydown=e=>{
    if(!editing&&!gesture&&arrows.some(row=>row[0]===e.key)){
      e.preventDefault();step(e.key);
    }
  };
  const ownership=installCanvasOwnership(canvas,resetGesture);
  function position(e){
    const box=canvas.getBoundingClientRect();
    return {x:e.clientX-box.left,y:e.clientY-box.top};
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||!ownership.allowed())return;
    // An incidental finger during a Pencil stroke must not turn it into a pinch.
    if(gesture?.pen)return;
    if(e.pointerType==='pen'&&gesture)resetGesture();
    if(pointers.size>=2)return;
    e.preventDefault();canvas.setPointerCapture(e.pointerId);
    if(e.pointerType==='mouse')canvas.focus({preventScroll:true});
    const q=position(e);
    if(pointers.size){
      const from=[...pointers.entries()][0];
      resetGesture();pointers.set(...from);pointers.set(e.pointerId,q);
      gesture={type:'pinch',view,from:[from[1],q]};
      return;
    }
    const handle=editing?referenceAt(s,view,width,height,q):null;
    pointers.set(e.pointerId,q);
    const type=sketching?'sketch':editing?(handle?'reference':'idle'):'station';
    gesture={type,start:s,handle,from:q,attached:false,pen:e.pointerType==='pen',touch:e.pointerType==='touch',moved:false};
    if(sketching){
      gesture.stroke=newAnnotation([screenToWorld(q,view)],'#9354cc',2.7/view.zoom);
      refresh();
    }
    trace.breakStroke();
  };
  function drag(q,up=false){
    const a=gesture;
    if(a.type==='pinch'){
      view=pinchField(a.view,a.from,[...pointers.values()],Math.min(1.5,fitField(s,width,height).zoom));
      refresh();return;
    }
    if(!a.moved&&distance(q,a.from)<3&&!up)return;
    if(a.type==='sketch'){
      const point=screenToWorld(q,view), stroke=a.stroke;
      if(distance(point,stroke.points.at(-1))*view.zoom>.8)stroke.points.push(point);
      refresh();
    }else if(a.type==='reference'){
      if(!a.moved&&distance(q,a.from)<3)return;
      const target={x:clamp(q.x,14,width-14),y:clamp(q.y,14,height-14)};
      const next=moveReference(a.start,a.handle,screenToWorld(a.from,view),screenToWorld(target,view));
      if(next===a.start)return;
      if(!a.moved){a.previousTrace=trace;trace=new LocusTrace();}
      s=next;refresh();
    }else if(a.type==='station'){
      if(!a.moved){
        a.previousTrace=trace;
        trace=trace.forkStroke();
      }
      const fieldPoint={x:clamp(q.x,18,width-18),y:clamp(q.y,18,height-18)};
      const next=station(s,screenToWorld(fieldPoint,view),view.zoom,a.touch,a.attached);
      a.attached=moveP(next.p,next.index);
    }
    a.moved=true;
  }
  canvas.onpointermove=e=>{
    if(!gesture||!pointers.has(e.pointerId))return;
    const q=position(e);pointers.set(e.pointerId,q);drag(q);
  };
  canvas.onpointerup=e=>{
    if(!gesture||!pointers.has(e.pointerId))return;
    const a=gesture;
    if(a.type!=='pinch')drag(position(e),true);
    if(a.type==='sketch'){
      if(ink.length>=500)ink.shift();
      ink.push(a.stroke);
    }
    if(a.type==='reference'&&a.moved)view=keepFieldVisible(s,view,width,height);
    a.previousTrace=null;
    resetGesture();
  };
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(pointers.has(e.pointerId))resetGesture();};
  const resize=new ResizeObserver(()=>{
    const box=canvas.getBoundingClientRect();
    if(!box.width||!box.height||(width===box.width&&height===box.height))return;
    resetGesture();width=box.width;height=box.height;fit();
  });
  choose('point');resize.observe(canvas);
  return ()=>{
    resize.disconnect();ownership.dispose();repeating.forEach(r=>r.dispose());
    cancelAnimationFrame(frame);pointers.clear();root.remove();host.classList.remove('locus-mode');
  };
}
