import {worldToScreen} from './core.js?v=14';
import {distance,offset,perpendicular} from './locus-model.js?v=1';
import {grips} from './locus-board.js?v=1';
import {polarCandidates,paintLabel} from './label-layout.js?v=18';
import {angleMark} from './angle-renderer.js?v=11';

const light={paper:'#fafcff',dot:'#cbd8e8',ink:'#1a2e49',a:'#245fc4',b:'#b65115',solution:'#087960',trace:'#168f76',soft:'#149b7924',halo:'#316fcb24'};
const dark={paper:'#151d2b',dot:'#3d495f',ink:'#f3f7ff',a:'#8bbaff',b:'#ffb178',solution:'#64e0bd',trace:'#5fcbaa',soft:'#5ce1bf29',halo:'#81affe38'};
const tau=Math.PI*2;

export function drawField(canvas,labels,{s,g,trace,ink,draft,turnSide,view,width,height,reveal,editing}) {
  const ctx=canvas.getContext('2d'), dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(width*dpr), h=Math.round(height*dpr);
  if(!w || !h) return;
  if(canvas.width!==w || canvas.height!==h){canvas.width=w; canvas.height=h;}
  ctx.setTransform(w/width,0,0,h/height,0,0);
  const c=document.body.classList.contains('dark')?dark:light;
  const screen=p=>worldToScreen(p,view);
  const colors=[c.a,c.b], p=screen(s.p);
  const segments=[],points=[p],arcs=[],tags=[];
  const diagonal=Math.hypot(width,height);
  const visible=q=>q.x>=-4&&q.x<=width+4&&q.y>=-4&&q.y<=height+4;
  function stroke(color,size=2,dash=[]){
    ctx.strokeStyle=color;ctx.lineWidth=size;ctx.setLineDash(dash);ctx.stroke();
    ctx.setLineDash([]);
  }
  function dot(q,r,fill,outline,size=2){
    ctx.beginPath();ctx.arc(q.x,q.y,r,0,tau);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(outline) stroke(outline,size);
  }
  function line(a,b,color,size,dash) {
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    stroke(color,size,dash);segments.push([a,b]);
  }
  function longLine(l,color,size,dash){
    const q=screen(l.p), reach=diagonal+Math.hypot(q.x,q.y);
    line(offset(q,l.dir,-reach),offset(q,l.dir,reach),color,size,dash);
  }
  function tag(q,text,color,angle,r=24){
    if(visible(q)) tags.push({q,text,color,angle,r});
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.fillStyle=c.paper;ctx.fillRect(0,0,width,height);
  const pitch=view.zoom*5;
  if(pitch>=7){
    ctx.fillStyle=c.dot;ctx.beginPath();
    for(let x=view.x%pitch;x<width;x+=pitch) for(let y=view.y%pitch;y<height;y+=pitch){
      ctx.moveTo(x+1.15,y);ctx.arc(x,y,1.15,0,tau);
    }
    ctx.fill();
  }
  // Keep the first conjecture visible below the measured and revealed loci.
  function sketch(mark) {
    const first=screen(mark.points[0]), size=Math.max(1.6,mark.strokeWidth*view.zoom);
    const color=c===dark?'#cf9aff':mark.strokeColour;
    if(mark.points.length===1){dot(first,size/2,color);return;}
    ctx.beginPath();ctx.moveTo(first.x,first.y);
    for(let i=1;i<mark.points.length;i++){
      const q=screen(mark.points[i]);ctx.lineTo(q.x,q.y);
    }
    stroke(color,size);
  }
  ink.forEach(sketch);
  if(draft)sketch(draft);
  if(reveal) {
    if(s.rule!=='eq') {
      // The cutout is the interior of the circle or the strip between offsets.
      ctx.beginPath();
      if(s.rule==='gt')ctx.rect(0,0,width,height);
      const q=screen(s.a), r=s.radius*view.zoom;
      if(s.kind==='point'){ctx.moveTo(q.x+r,q.y);ctx.arc(q.x,q.y,r,0,tau);}
      else {
        const dir=g.lines[0].dir, v=perpendicular(dir), far=diagonal+Math.hypot(q.x,q.y);
        for(const [i,[x,y]] of [[-far,-r],[far,-r],[far,r],[-far,r]].entries()){
          const t=offset(offset(q,dir,x),v,y);
          if(i)ctx.lineTo(t.x,t.y);else ctx.moveTo(t.x,t.y);
        }
        ctx.closePath();
      }
      ctx.fillStyle=c.soft;ctx.fill('evenodd');
    }
    const drawPart=(part,guide)=>{
      const q=screen(part.p), size=guide?1.8:3.25;
      const dash=guide||s.rule!=='eq'?[7,6]:[];
      if(part.type==='line')longLine(part,c.solution,size,dash);
      if(part.type==='circle'){
        const radius=part.r*view.zoom;
        arcs.push({p:q,radius,start:0,sweep:tau});
        ctx.beginPath();ctx.arc(q.x,q.y,radius,0,tau);stroke(c.solution,size,dash);
      }
      if(part.type==='point'){
        dot(q,14,c.soft,c.solution,2);dot(q,7,c.solution,c.paper);points.push(q);
      }
    };
    ctx.globalAlpha=.64;
    g.guides.forEach(part=>drawPart(part,true));
    ctx.globalAlpha=1;
    g.solutions.forEach(part=>drawPart(part,false));
  }
  // Dots are never connected across different strokes, branches or regions.
  ctx.beginPath();
  for(const path of trace.paths){
    const q=screen(path[0]);
    if(path.length===1){ctx.moveTo(q.x+1,q.y);ctx.lineTo(q.x-1,q.y);continue;}
    ctx.moveTo(q.x,q.y);
    for(let i=1;i<path.length;i++){const t=screen(path[i]);ctx.lineTo(t.x,t.y);}
  }
  stroke(c.trace,4.5);
  for(const mark of trace.marks) dot(screen(mark),6,c.solution,c.paper);
  g.lines.forEach((l,i)=>{
    longLine(l,colors[i],3);
    // Keep the line names on screen while panning or rotating.
    const q=screen(l.p), candidates=[];
    for(const key of ['x','y']){
      if(Math.abs(l.dir[key])<1e-8)continue;
      for(const bound of [32,(key==='x'?width:height)-32]){
        const t=offset(q,l.dir,(bound-q[key])/l.dir[key]);
        if(visible(t)) candidates.push(t);
      }
    }
    const anchor=candidates.sort((a,b)=>a.x-b.x||a.y-b.y)[0];
    if(anchor)tag(anchor,i?'b':'a',colors[i],Math.atan2(l.dir.y,l.dir.x)-Math.PI/2,20);
  });
  if(s.kind==='crossing'&&s.extra) line(screen(s.a),p,c.ink,1.6,[2,5]);
  g.feet.forEach((f,i)=>{
    const q=screen(f), d=distance(q,p);
    line(q,p,colors[i],2,[6,5]);
    if(g.lines.length&&d>2) {
      dot(q,3.5,colors[i]);points.push(q);
      if(d>=11){
        ctx.strokeStyle=colors[i];ctx.lineWidth=1.6;
        angleMark(ctx,{p:q,start:Math.atan2(p.y-q.y,p.x-q.x),sweep:Math.PI/2,radius:Math.min(21,d*1.15)});
      }
    }
  });
  g.points.forEach((point,i)=>{
    const q=screen(point);
    dot(q,8,colors[i],c.paper,2.5);
    points.push(q);tag(q,i?'B':'A',colors[i],-Math.PI*.7);
  });
  if(s.kind==='crossing'){
    const q=screen(s.a);
    dot(q,5,c.ink,c.paper);points.push(q);tag(q,'O',c.ink,-Math.PI/2);
  }
  const color=g.matches?c.solution:c.ink;
  dot(p,20,g.matches?c.soft:c.halo);
  dot(p,10,color,c.paper,3);
  tags.unshift({q:p,text:'P',color,angle:-.8,r:26});
  if(editing) for(const grip of grips(s,view,width,height,turnSide)){
    const q=grip.p;
    points.push(q);
    const turn=grip.key==='turn';
    const ink=grip.key==='b'?c.b:c.a;
    dot(q,18,c.paper,ink,2.3);
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 22px system-ui';ctx.fillText(turn?'↻':'✥',q.x,q.y);
  }
  labels.begin({bounds:{x:4,y:4,w:width-8,h:height-8},segments,arcs,points});
  ctx.font='italic bold 22px Georgia, serif';
  for(const {q,text,color,angle,r} of tags){
    if(!visible(q))continue;
    const box=labels.place({id:text,text,width:ctx.measureText(text).width,height:21,
      candidates:polarCandidates(q,angle,editing?r+8:r,{spread:.82,rings:3})});
    paintLabel(ctx,box,{ink:color,background:c.paper});
  }
  labels.end();
}
