import React,{useRef,useState} from 'react';
import {FileUp,Plus,Trash2,Download} from 'lucide-react';
import {readActivities,extractDraft,pdfPages,normalizeGuide} from './manual';
export function saveGuide(guide){
 const url=URL.createObjectURL(new Blob([JSON.stringify(guide,null,2)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='NeuroLab-guide.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function Upload({onOpen,seed}){
 const [units,setUnits]=useState([]),[drafts,setDrafts]=useState([]),[selected,select]=useState(0),[confirmed,confirm]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[paste,setPaste]=useState(seed||'');
 const gen=useRef(0),d=drafts[selected];
 function parse(pages,name){const found=readActivities(pages,name);if(!found.length)throw Error('Add readable manual text first.');setUnits(found);setDrafts(found.map(u=>{const draft=extractDraft(u);return {...draft,materials:draft.materials.join('\n')}}));select(0);confirm(false);setError('')}
 async function fileInput(e){const f=e.target.files[0];if(!f)return;const req=++gen.current;setBusy(true);setError('');try{
  if(f.size>20971520)throw Error('Choose a file under 20 MB.');
  if(/\.json$/i.test(f.name)){const g=normalizeGuide(JSON.parse(await f.text()));if(req===gen.current)onOpen(g);return}
  if(!/\.(pdf|txt|md)$/i.test(f.name))throw Error('Choose PDF, TXT, Markdown or guide JSON.');
  const pages=/\.pdf$/i.test(f.name)?await pdfPages(f):[await f.text()];if(req===gen.current)parse(pages,f.name)
 }catch(err){if(req===gen.current)setError(err.message)}finally{if(req===gen.current)setBusy(false);e.target.value=''}}
 function edit(patch){setDrafts(prev=>prev.map((x,i)=>i===selected?{...x,...patch}:x));confirm(false);setError('')}
 function finish(download){try{if(!confirmed)throw Error('Confirm the source review first.');const g=normalizeGuide({...d,title:d.title.trim(),materials:d.materials.split('\n').map(x=>x.trim()).filter(Boolean)});if(!g.title)throw Error('Give the guide a title.');download?saveGuide(g):onOpen(g)}catch(e){setError(e.message)}}
 return <><h1>Upload a manual</h1><section className="panel"><label className="drop"><FileUp size={30}/><strong>Choose a lab manual</strong><span>Text-based PDF, TXT, Markdown or guide JSON · up to 20 MB</span><input type="file" onChange={fileInput} accept=".pdf,.txt,.md,.json"/></label><details open={seed?true:undefined}><summary>Paste manual text</summary><label>Manual text<textarea value={paste} onChange={e=>setPaste(e.target.value)} rows="6"/></label><button disabled={busy} onClick={()=>{try{parse([paste],'Pasted activity')}catch(e){setError(e.message)}}}>Create breakdown</button></details></section>
 {busy&&<p role="status">Reading manual…</p>}{d&&<section className="panel"><h2>Review task breakdown</h2><label>Experiment<select value={selected} onChange={e=>{select(+e.target.value);confirm(false);setError('')}}>{units.map((u,i)=><option key={i} value={i}>{u.title}</option>)}</select></label><details><summary>Read extracted source</summary><pre>{d.original}</pre></details><label>Guide title<input value={d.title} onChange={e=>edit({title:e.target.value})}/></label><label>Required materials · one per line<textarea rows="5" value={d.materials} onChange={e=>edit({materials:e.target.value})}/></label><h3>Procedure tasks</h3>{d.tasks.map((t,i)=><fieldset key={i}><legend>Task {i+1}</legend>{[['text','Instruction'],['ref','Source location'],['source','Source passage']].map(([key,label])=><label key={key}>{label}<textarea value={t[key]} onChange={e=>edit({tasks:d.tasks.map((a,j)=>j===i?{...a,[key]:e.target.value}:a)})}/></label>)}<button onClick={()=>edit({tasks:d.tasks.filter((_,j)=>j!==i)})}><Trash2/>Remove task</button></fieldset>)}<button onClick={()=>edit({tasks:[...d.tasks,{text:'',source:'',ref:''}]})}><Plus/>Add task</button><label className="check"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>I checked the materials and tasks against the source.</label><div className="actions"><button className="primary" disabled={!confirmed} onClick={()=>finish(false)}>Open checklist</button><button disabled={!confirmed} onClick={()=>finish(true)}><Download/>Download guide</button></div></section>}
 {error&&<p role="alert" className="error">{error}</p>}</>
}
