import test from 'node:test';
import assert from 'node:assert/strict';
import {worldToScreen,screenToWorld} from '../dist/core.js';
import {createLocus,geometry,distance} from '../dist/locus-model.js';
import {LocusTrace} from '../dist/locus-trace.js';
import {
  fitField,keepFieldVisible,pinchField,middle,turnGates,grips,referenceAt,moveReference,station
} from '../dist/locus-board.js';

const point=(x,y)=>({x,y});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} and ${b} should agree`);
const near=(a,b)=>close(distance(a,b),0);

test('a pinch can travel outside the field without shifting the world anchor or scaling the UI',()=>{
  const from=[point(150,110),point(450,160)],to=[point(-80,30),point(690,160)];
  for(const zoom of [1.5,4,8,30]){
    const start={zoom,x:280,y:105},end=pinchField(start,from,to,1.5);
    near(screenToWorld(middle(...from),start),screenToWorld(middle(...to),end));
    close(end.zoom,Math.min(32,zoom*distance(...to)/distance(...from)));
    assert.equal(start.zoom,zoom);
  }
});

test('fit keeps the station, references and simultaneous solutions in the tablet field',()=>{
  for(const [width,height] of [[724,392],[768,432],[390,250],[1050,690]]){
    for(const kind of ['point','line','parallel','gates','crossing']){
      const s={...createLocus(kind),radius:80,extra:['gates','crossing'].includes(kind)};
      const view=fitField(s,width,height);
      const g=geometry(s);
      for(const p of [s.p,...g.points,...g.lines.map(l=>l.p),...g.solutions.map(l=>l.p)]){
        const q=worldToScreen(p,view);
        assert.ok(q.x>16&&q.y>16&&q.x<width-16&&q.y<height-16);
      }
    }
  }
});

test('a near miss can be traced exactly, but tapping the reference still tests a counterexample',()=>{
  for(const kind of ['point','line','crossing']){
    const s={...createLocus(kind),radius:5,extra:kind==='crossing'};
    for(const scale of [1.5,2.75,4.35,8]){
      const p=station(s,s.a,scale,true,true).p;
      near(p,s.a);
      assert.equal(geometry({...s,p}).matches,false);
      const match=station(s,point(0,5.7),scale,true).p;
      assert.equal(geometry({...s,p:match}).matches,true);
    }
  }
  for(const rule of ['gt','lt']){
    const s={...createLocus('point'),rule};
    for(const x of [24.99,25,25.01]){
      const {p}=station(s,point(x,0),4,true);
      assert.equal(geometry({...s,p}).matches,rule==='gt'?x>25:x<25);
    }
  }
});

test('starting a pinch discards tentative traces and preserves all earlier marks',()=>{
  const t=new LocusTrace(), l=geometry(createLocus('gates')).solutions[0];
  t.mark(point(0,0));
  t.sample(point(0,1),l,.25,0);
  const pending=t.forkStroke();
  for(let i=0;i<8200;i++)pending.sample(point(0,i),l,.25,0);
  pending.mark(point(0,5));
  assert.deepEqual(t.paths,[[point(0,1)]]);
  assert.deepEqual(t.marks,[point(0,0)]);
  assert.equal(t.sampleCount,1);
  assert.ok(pending.sampleCount>1);
});

test('dragging a gate moves only the intended gate and prevents coincident gates',()=>{
  const s=createLocus('gates'),v=fitField(s,724,450);
  const grip=referenceAt(s,v,724,450,worldToScreen(s.b,v));
  assert.equal(grip.key,'b');
  assert.equal(moveReference(s,grip,s.b,s.a),s);
  const changed=moveReference(s,grip,s.b,point(10.1,5));
  near(changed.b,point(10,5));
  assert.equal(changed.a,s.a);
  assert.equal(keepFieldVisible(changed,v,724,450),v);
  const moved=moveReference(s,grip,s.b,point(150,120));
  assert.notEqual(keepFieldVisible(moved,v,724,450),v);
});

test('turn handle and line body keep parallel and crossing constraints intact',()=>{
  for(const kind of ['line','parallel','crossing']){
    const s=createLocus(kind), view=fitField(s,724,450);
    const turn=grips(s,view,724,450)[1];
    assert.equal(referenceAt(s,view,724,450,turn.p).key,'turn');
    const start=screenToWorld(turn.p,view);
    const after=moveReference(s,turn,start,point(-start.y,start.x));
    close(Math.cos(after.angle),0);
    near(after.a,s.a);
    const body=referenceAt(s,view,724,450,worldToScreen(geometry(s).lines[0].p,view));
    assert.equal(body.key,'a');
    const moved=moveReference(after,body,s.a,point(10,15));
    near(moved.a,point(10,15));
    assert.equal(moved.angle,after.angle);
    assert.equal(moved.opening,s.opening);
    assert.equal(moved.gap,s.gap);
  }
});

test('tangent gates give one site even after many 45 degree turns',()=>{
  let s={...createLocus('gates'),extra:true,radius:30};
  for(let i=0;i<128;i++){
    s=turnGates(s);
    assert.equal(geometry(s).solutions.length,1);
    near(geometry(s).solutions[0].p,point(0,0));
  }
});
