// The written dynamic is shared by both piano staves. Hand balance is applied
// separately by the player. An unlabelled hairpin moves one dynamic step.
const levels={pppp:.16,ppp:.23,pp:.32,p:.45,mp:.60,mf:.78,f:.94,ff:1.10,fff:1.22,ffff:1.32};
const names=Object.keys(levels);
export function dynamicCurve(marks){
  const points=[];
  let level=levels.mf,ramp=null;
  for(const m of marks){
    if(m.dynamic&&Object.hasOwn(levels,m.dynamic)){
      level=levels[m.dynamic];
      points.push({beat:m.beat,level});
    }
    if(m.wedge==='crescendo'||m.wedge==='diminuendo'){
      ramp={beat:m.beat,level,up:m.wedge==='crescendo'};
      points.push(ramp);
    }else if(m.wedge?.startsWith('stop')&&ramp){
      const target=marks.find(k=>k.dynamic&&k.beat>=m.beat&&k.beat<=m.beat+4);
      const index=names.findIndex(name=>levels[name]>=ramp.level);
      level=levels[target?.dynamic]??levels[names[Math.max(0,Math.min(names.length-1,index+(ramp.up?1:-1)))]];
      ramp.end=m.beat;ramp.target=level;
      points.push({beat:m.beat,level});ramp=null;
    }
  }
  return beat=>{
    const p=points.findLast(k=>k.beat<=beat);
    if(!p)return levels.mf;
    return p.end>beat?p.level+(p.target-p.level)*(beat-p.beat)/(p.end-p.beat):p.level;
  };
}

export function shapePianoNotes(notes,marks,offset,end){
  const dynamic=dynamicCurve(marks);
  const pedals=marks.filter(k=>k.pedal);
  // Work backward to damp an earlier sample when the same key is struck again.
  const attacks=new Map();
  for(const note of [...notes].sort((a,b)=>b.at-a.at)){
    const release=offset+note.at+note.length;
    const last=pedals.findLast(k=>k.beat<release);
    const next=pedals.find(k=>k.beat>=release);
    let stop=release;
    if(last&&last.pedal!=='stop')stop=Math.min(next?.beat??end,end);
    for(const pitch of note.notes){
      stop=Math.min(stop,attacks.get(pitch)??end);
      attacks.set(pitch,offset+note.at);
    }
    note.length=Math.max(note.length,stop-offset-note.at);
    note.level=dynamic(note.beat);
  }
  return notes;
}
