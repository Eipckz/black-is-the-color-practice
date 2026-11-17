const svgNS='http://www.w3.org/2000/svg';

function spans(marks, field, end) {
  const result=[];
  let open=null;
  for(const mark of marks.filter(m=>m[field]).sort((a,b)=>a.beat-b.beat)){
    if(open)result.push({...open,end:mark.beat});
    const kind=mark[field];
    open=kind.startsWith('stop')?null:{start:mark.beat,kind};
  }
  if(open)result.push({...open,end});
  return result;
}

// Use all visible hands for horizontal anchors. A pedal change can fall inside
// a held bass chord while a treble eighth supplies its exact engraved position.
function beatPositions(svg,selector,lo,hi){
  const points=new Map();
  for(const note of svg.querySelectorAll(selector+'[data-beat]')){
    const head=note.querySelector('.abcjs-notehead');
    if(!head)continue;
    const box=head.getBBox(),beat=Number(note.dataset.beat);
    if(!points.has(beat))points.set(beat,box.x+box.width/2);
  }
  const bar=svg.querySelector('.abcjs-bar'+selector);
  if(!bar||!points.size)return null;
  points.set(hi,bar.getBBox().x);
  const beats=[...points.keys()].sort((a,b)=>a-b);
  if(!points.has(lo))points.set(lo,points.get(beats[0]));
  return beat=>{
    if(points.has(beat))return points.get(beat);
    const right=beats.find(b=>b>beat)??hi,left=beats.filter(b=>b<beat).at(-1)??lo;
    return points.get(left)+(points.get(right)-points.get(left))*(beat-left)/(right-left);
  };
}

export function drawExpressionLines(container,score,window,starts){
  const svg=container.querySelector('svg');
  if(!svg||svg.querySelector('.expression-lines'))return;
  const marks=Object.values(score.expressions||{}).flat().sort((a,b)=>a.beat-b.beat);
  const pedals=spans(marks,'pedal',starts.at(-1)),wedges=spans(marks,'wedge',starts.at(-1));
  const layer=document.createElementNS(svgNS,'g');
  layer.setAttribute('class','expression-lines');
  layer.setAttribute('pointer-events','none');
  svg.append(layer);
  let previousLine=null,previousEnd=null;
  for(let m=window.start;m<=window.end;m++){
    const selector='.abcjs-mm'+(m-window.start),lo=starts[m-1],hi=starts[m];
    const anchors=[...svg.querySelectorAll('text.abcjs-annotation'+selector)];
    const lane=symbol=>{
      const node=anchors.find(n=>n.textContent===symbol);
      if(!node)return null;
      node.setAttribute('visibility','hidden');
      node.setAttribute('aria-hidden','true');
      return Number(node.getAttribute('y'))-3;
    };
    const dynamicY=lane('~'),pedalY=lane('!');
    const x=beatPositions(svg,selector,lo,hi);
    if(!x)continue;
    const line=svg.querySelector('.abcjs-bar'+selector).getAttribute('class').match(/abcjs-l\d+/)[0];
    const left=previousLine===line?previousEnd:x(lo);
    function append(tag,kind,beat,attrs,label){
      const el=document.createElementNS(svgNS,tag);
      el.setAttribute('class',line+' '+selector.slice(1)+' written-'+kind);
      el.dataset.beat=beat;
      el.setAttribute('aria-label',label);
      for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
      layer.append(el);
      return el;
    }
    const path=(kind,beat,d,label)=>append('path',kind,beat,{d,fill:'none',stroke:'currentColor','stroke-width':1.3,'stroke-linejoin':'round'},label);
    if(dynamicY!=null){
      for(const mark of marks.filter(k=>k.dynamic&&k.beat>=lo&&k.beat<hi)){
        const text=append('text','dynamic',mark.beat,{x:x(mark.beat),y:dynamicY,fill:'currentColor','text-anchor':'middle','font-family':'Georgia,serif','font-size':21,'font-weight':'bold','font-style':'italic'},mark.dynamic);
        text.textContent=mark.dynamic;
      }
      for(const w of wedges.filter(w=>w.start<hi&&w.end>lo)){
        const a=Math.max(lo,w.start),b=Math.min(hi,w.end);
        const opening=t=>4*(w.kind==='crescendo'?(t-w.start)/(w.end-w.start):(w.end-t)/(w.end-w.start));
        const ax=w.start<lo?left:x(a),bx=x(b)-(b===w.end?10:0),y=dynamicY-5;
        path('wedge',a,`M ${ax} ${y-opening(a)} L ${bx} ${y-opening(b)} M ${ax} ${y+opening(a)} L ${bx} ${y+opening(b)}`,w.kind);
      }
    }
    if(pedalY!=null)for(const p of pedals.filter(p=>p.start<hi&&p.end>lo)){
      const a=Math.max(lo,p.start),b=Math.min(hi,p.end),ax=x(a),bx=x(b),y=pedalY-1;
      // Split continuous lines at measure boundaries so each bar can dim independently.
      let d=`M ${a===p.start&&p.kind==='start'?ax:left} ${y}`;
      if(a===p.start&&p.kind==='start')d=`M ${ax} ${y-7} V ${y}`;
      if(a===p.start&&p.kind==='change'){
        if(a!==lo||previousLine!==line)d=`M ${ax-4} ${y}`;
        d+=` L ${ax-4} ${y} L ${ax} ${y-7} L ${ax+4} ${y}`;
      }
      const next=pedals.find(n=>n.start===b&&n.kind==='change');
      d+=` L ${next&&b<hi?bx-4:bx} ${y}`;
      if(b===p.end&&!next)d+=` V ${y-7}`;
      path('pedal',a,d,p.kind==='change'&&a===p.start?'Change pedal':a===p.start?'Depress pedal':'Hold pedal');
    }
    previousLine=line;previousEnd=x(hi);
  }
}
