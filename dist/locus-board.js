// Geometry for the draggable school field. Only the camera uses CSS pixels.
import {screenToWorld, worldToScreen, zoomAt} from './core.js?v=14';
import {direction, distance, offset, project, geometry, nearest} from './locus-model.js?v=1';

export const middle = (a,b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2});
export const clamp = (n,min,max) => Math.max(min,Math.min(n,max));
export const centre = s => s.kind==='gates' ? middle(s.a,s.b) : s.a;
const delta = (a,b) => ({x:a.x-b.x,y:a.y-b.y});
const bearing = (p,q) => Math.atan2(q.y-p.y,q.x-p.x);
const grid = p => ({x:Math.round(p.x/5)*5, y:Math.round(p.y/5)*5});

export function fitField(s,width,height) {
  const c=centre(s);
  const range = s.kind==='parallel' ? s.gap/2 :
    (s.kind==='point'||s.kind==='line'||s.extra) ? s.radius : 0;
  const span = key => Math.max(40,Math.abs(s.p[key]-c[key])+5,
    Math.abs(s.a[key]-c[key])+range+8);
  const zoom=Math.max(.1,Math.min(8,(width-44)/(2*span('x')),(height-44)/(2*span('y'))));
  return {zoom,x:width/2-c.x*zoom,y:height/2-c.y*zoom};
}

// A reference should stay where it was dropped. Reframing on every move
// makes a single gate look stationary and P appear to move instead.
export function keepFieldVisible(s,view,width,height) {
  const margin=18;
  const onScreen=q=>q.x>=margin&&q.x<=width-margin&&q.y>=margin&&q.y<=height-margin;
  const g=geometry(s);
  const visible=[s.a,s.p,...g.points,...g.lines.map(line=>line.p)]
    .every(q=>onScreen(worldToScreen(q,view)));
  return visible?view:fitField(s,width,height);
}

export function pinchField(start, from, to, minimum) {
  const initial=middle(...from), next=middle(...to);
  const factor=distance(...to)/Math.max(1,distance(...from));
  // The workspace zoom limit is per drawing unit. Use 4 drawing units
  // per metre so a large tablet can still zoom in from a full-size field.
  const camera=zoomAt({...start,zoom:start.zoom/4},initial,Math.max(minimum/start.zoom,factor));
  return {zoom:camera.zoom*4,x:camera.x+next.x-initial.x,y:camera.y+next.y-initial.y};
}

// A small magnetic band makes an exact equality feasible with a fingertip.
// Strict inequalities never snap a point across (or onto) their boundary.
export function station(s,raw,zoom,touch=false,attached=false) {
  const range=Math.min((touch?14:9)*(attached?1.6:1),zoom*3.5);
  const near=nearest(s,raw);
  if(s.rule==='eq' && near && near.distance*zoom<=range)
    return {p:near.p,index:near.index};
  const node=grid(raw);
  if(distance(raw,node)*zoom<Math.min(6,zoom*1.35)){
    const match=geometry({...s,p:node}).matches;
    if(s.rule==='eq' || match===geometry({...s,p:raw}).matches)
      return {p:node,index:match?nearest(s,node)?.index:null};
  }
  return {p:raw,index:null};
}

export function turnGates(s) {
  const c=centre(s), h=distance(s.a,s.b)/2, dir=direction(bearing(s.a,s.b)-Math.PI/4);
  return {...s,a:offset(c,dir,-h),b:offset(c,dir,h)};
}

export function grips(s,view,width,height,turnSide) {
  const {lines,points}=geometry(s);
  const screen=p=>worldToScreen(p,view);
  if(points.length) return points.map((p,i)=>({key:i?'b':'a',p:screen(p)}));
  const items=[{key:'a',p:screen(s.a)}];
  const line=lines[0];
  const anchor=screen(line.p);
  const reach=clamp(Math.min(width,height)*.32,65,170);
  // Put the turning handle on the roomier side of the line.
  const room=p=>Math.min(p.x,p.y,width-p.x,height-p.y);
  const choices=[1,-1].map(sign=>({key:'turn',p:offset(anchor,line.dir,sign*reach),sign}));
  items.push(choices.find(h=>h.sign===turnSide)||choices.sort((a,b)=>room(b.p)-room(a.p))[0]);
  return items;
}

export function referenceAt(s,view,width,height,point) {
  const handle=grips(s,view,width,height).sort((a,b)=>distance(a.p,point)-distance(b.p,point))
    .find(h=>distance(h.p,point)<=24);
  if(handle) return handle;
  const q=screenToWorld(point,view);
  const onLine=geometry(s).lines.some(line=>distance(project(q,line),q)*view.zoom<=18);
  return onLine ? {key:'a'} : null;
}

export function moveReference(start,handle,from,to) {
  const {key}=handle;
  if(key==='turn') {
    if(distance(start.a,to)<2) return start;
    const shift=bearing(start.a,to)-bearing(start.a,from);
    const angle=start.angle+shift;
    const step=Math.PI/12, snap=Math.round(angle/step)*step;
    return {...start,angle:Math.abs(angle-snap)<.035?snap:angle};
  }
  const next=offset(start[key],delta(to,from),1);
  const target=grid(next);
  const p=distance(target,next)<1.25?target:next;
  if(start.kind==='gates' && distance(start[key==='a'?'b':'a'],p)<5) return start;
  return {...start,[key]:p};
}
