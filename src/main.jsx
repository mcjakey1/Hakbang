import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {FlaskConical,LayoutDashboard,BookOpen,UploadCloud,SlidersHorizontal,UserRound,ClipboardList,LockKeyhole,Check,ScanLine,Microscope,Flag,PanelLeft,Leaf,ListChecks,Layers,Bookmark,ChevronRight,Menu,X,LogIn,Volume2,Square,Download,Trash2,ArrowLeft,RotateCcw} from 'lucide-react';
import {BionicText,PIPER_VOICES,loadPrefs,savePrefs} from './reading';
import {sample} from './sample';import {normalizeGuide} from './manual';import illustration from './microscope.svg';import Upload from './Upload';import Account from './Account';import './style.css';
const labels={bench:'Lab bench',library:'Manual library',upload:'Upload manual',settings:'Reading preferences',account:'Account',task:'Procedure',finish:'Experiment complete'};
const CONFETTI_COLORS=['#c84b2f','#d4a843','#2d6a4f','#e56b4d','#f0bd54','#77c59c'];
function ConfettiBurst(){
 return <div className="confetti" aria-hidden="true">{Array.from({length:28},(_,i)=>{
  const left=((i*37)%96)+2;
  const delay=((i%7)*0.08).toFixed(2);
  const dur=(1.9+(i%5)*0.25).toFixed(2);
  const rot=((i*53)%360);
  const color=CONFETTI_COLORS[i%CONFETTI_COLORS.length];
  return <span key={i} className="confettiPiece" style={{left:`${left}%`,'--c':color,'--d':`${delay}s`,'--t':`${dur}s`,'--r':`${rot}deg`}}/>;
 })}</div>;
}
const preview=document.getElementById('previewGuide');const first=preview?normalizeGuide(JSON.parse(preview.textContent)):sample;
const storageKey=first===sample?'neurolab.demo.1':'neurolab.react.preview.1';
function initial(){try{return JSON.parse(localStorage.getItem(storageKey))||{}}catch{return {}}}
const saved=initial();function indexes(list,n){return [...new Set((Array.isArray(list)?list:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<n))]}
function App(){
 const [page,route]=useState('bench'),[guide,setGuide]=useState(first),[checks,check]=useState(()=>indexes(saved.items,first.materials.length)),[done,mark]=useState(()=>indexes(saved.done,first.tasks.length)),[index,choose]=useState(0),[account,setAccount]=useState(null),[seed,setSeed]=useState(''),[uploadKey,resetUpload]=useState(0),[mobile,setMobile]=useState(false);
 const [ttsState,setTtsState]=useState('idle'),[ttsStatus,setTtsStatus]=useState(''),[browserVoices,setBrowserVoices]=useState([]),[cachedVoices,setCachedVoices]=useState([]),[bionicAdvanced,setBionicAdvanced]=useState(false),[ttsAdvanced,setTtsAdvanced]=useState(false),[history,setHistory]=useState([]);
 const [prefs,setPrefs]=useState(()=>loadPrefs(saved));const main=useRef(null),audioRef=useRef(null),audioUrlRef=useRef(null),speechTokenRef=useRef(0);
 const all=guide.materials.length>0&&guide.materials.every((_,i)=>checks.includes(i));const complete=done.length===guide.tasks.length;
 const canBrowserSpeak=typeof window!=='undefined'&&'speechSynthesis' in window;
 async function refreshCachedVoices(){
  try{const tts=await import('@mintplex-labs/piper-tts-web');setCachedVoices(await tts.stored())}catch{}
 }
 function stopSpeech(){
  speechTokenRef.current+=1;
  if(canBrowserSpeak)window.speechSynthesis.cancel();
  if(audioRef.current){audioRef.current.pause();audioRef.current.currentTime=0;audioRef.current=null}
  if(audioUrlRef.current){URL.revokeObjectURL(audioUrlRef.current);audioUrlRef.current=null}
  setTtsState('idle');setTtsStatus('');
 }
 async function speakText(text){
  if(!text)return;
  if(ttsState!=='idle'){stopSpeech();return}
  const token=++speechTokenRef.current;
  const speed=Number(prefs.ttsSpeed)||1;
  if(prefs.ttsEngine==='browser'){
   if(!canBrowserSpeak){setTtsStatus('Browser speech synthesis is unavailable.');return}
   window.speechSynthesis.cancel();
   const utterance=new SpeechSynthesisUtterance(text);
   utterance.rate=speed;
   if(prefs.browserVoice){
    const match=browserVoices.find(v=>v.voiceURI===prefs.browserVoice);
    if(match)utterance.voice=match;
   }
   utterance.onend=()=>{if(speechTokenRef.current===token){setTtsState('idle');setTtsStatus('')}};
   utterance.onerror=()=>{if(speechTokenRef.current===token){setTtsState('idle');setTtsStatus('Unable to play browser voice.')}};
   setTtsState('speaking');setTtsStatus('');
   window.speechSynthesis.speak(utterance);
   return;
  }
  try{
   setTtsState('loading');setTtsStatus('Loading Piper neural voice...');
   const tts=await import('@mintplex-labs/piper-tts-web');
   if(tts.TtsSession._instance&&tts.TtsSession._instance.voiceId!==prefs.piperVoice){
    tts.TtsSession._instance=null;
   }
   const session=await tts.TtsSession.create({
    voiceId:prefs.piperVoice,
    wasmPaths:{
     ...tts.TtsSession.WASM_LOCATIONS,
     onnxWasm:`${window.location.origin}/ort/`,
    },
    progress:(p)=>{
     if(speechTokenRef.current!==token)return;
     if(p?.total>0){
      const pct=Math.min(100,Math.round((p.loaded*100)/p.total));
      setTtsStatus(p.url==='tts://inference-progress'?`Generating speech (${pct}%)...`:`Downloading voice model (${pct}%)...`);
     }
    }
   });
   const wav=await session.predict(text);
   if(speechTokenRef.current!==token)return;
   refreshCachedVoices();
   const url=URL.createObjectURL(wav);
   audioUrlRef.current=url;
   const audio=new Audio(url);
   audio.playbackRate=speed;
   audioRef.current=audio;
   audio.onended=()=>{if(speechTokenRef.current===token)stopSpeech()};
   audio.onerror=()=>{if(speechTokenRef.current===token){stopSpeech();setTtsStatus('Audio playback failed.')}};
   setTtsState('speaking');setTtsStatus('');
   await audio.play();
  }catch(err){
   if(speechTokenRef.current!==token)return;
   stopSpeech();
   setTtsStatus('Piper TTS failed ('+(err?.message||'network or WASM error')+'). Try Browser Built-in voice in Reading preferences.');
  }
 }
 async function preloadVoice(){
  try{
   setTtsStatus('Downloading voice model...');
   const tts=await import('@mintplex-labs/piper-tts-web');
   await tts.download(prefs.piperVoice,(p)=>{
    if(p?.total>0){
     const pct=Math.min(100,Math.round((p.loaded*100)/p.total));
     setTtsStatus(`Downloading voice model (${pct}%)...`);
    }
   });
   await refreshCachedVoices();
   setTtsStatus('Voice model downloaded and cached for offline use.');
  }catch(err){
   setTtsStatus('Download failed: '+(err?.message||'check your connection.'));
  }
 }
 async function clearCachedVoices(){
  try{
   const tts=await import('@mintplex-labs/piper-tts-web');
   await tts.flush();
   setCachedVoices([]);
   setTtsStatus('Cleared cached Piper voice models.');
  }catch{}
 }
 function navigateTo(target,push=true){
  stopSpeech();
  const nextPage=target==='task'&&!all?'bench':target;
  if(push&&nextPage!==page){setHistory(prev=>[...prev.slice(-19),page])}
  route(nextPage);setMobile(false);
  requestAnimationFrame(()=>{main.current?.focus({preventScroll:true});window.scrollTo(0,0)});
 }
 function go(p){navigateTo(p,true)}
 function goBack(){
  if(!history.length)return;
  const prev=history[history.length-1];
  setHistory(h=>h.slice(0,-1));
  navigateTo(prev,false);
 }
 function activate(g){setGuide(g);check([]);mark([]);choose(0);setHistory([]);navigateTo('bench',false)}
 function retryExperiment(){stopSpeech();check([]);mark([]);choose(0);setHistory([]);navigateTo('bench',false)}
 function toggle(i){check(prev=>prev.includes(i)?prev.filter(x=>x!==i):[...prev,i])}
 function start(){if(all){const pending=guide.tasks.findIndex((_,i)=>!done.includes(i));choose(pending<0?0:pending);go('task')}}
 function next(){if(!all)return go('bench');stopSpeech();mark(p=>p.includes(index)?p:[...p,index]);if(index+1===guide.tasks.length)go('finish');else{choose(index+1);main.current?.focus()}}
 useEffect(()=>{
  if(!canBrowserSpeak)return;
  const load=()=>setBrowserVoices(window.speechSynthesis.getVoices());
  load();
  window.speechSynthesis.addEventListener?.('voiceschanged',load);
  return ()=>window.speechSynthesis.removeEventListener?.('voiceschanged',load);
 },[]);
 useEffect(()=>{if(page==='settings')refreshCachedVoices()},[page]);
 useEffect(()=>{stopSpeech();return ()=>stopSpeech()},[index,page]);
 useEffect(()=>{if(guide===first)try{localStorage.setItem(storageKey,JSON.stringify({...saved,items:checks,done,index}))}catch{}},[guide,checks,done,index]);
 useEffect(()=>{document.documentElement.dataset.theme=prefs.dark?'dark':'light';document.documentElement.style.fontSize=`${prefs.fontScale||100}%`;document.documentElement.className=[prefs.space?'spaced':'',prefs.focus?'quiet':''].join(' ');savePrefs(prefs)},[prefs]);
 const privateSource=body=>{setSeed(body);resetUpload(n=>n+1);go('upload')};
 const nav=(id,Icon,title)=> <button className={'nav '+(page===id||id==='bench'&&['task','finish'].includes(page)?'active':'')} aria-current={page===id?'page':undefined} onClick={()=>go(id)}><Icon/>{title}</button>;
 const tab=(id,Icon,title)=> <button className={'tabBtn '+(page===id||id==='bench'&&['task','finish'].includes(page)?'active':'')} aria-current={page===id?'page':undefined} onClick={()=>go(id)}><Icon/><span>{title}</span></button>;
 const accountBox=section=><Account section={section} account={account} setAccount={setAccount} onPrivate={privateSource} onClear={()=>{activate(first);setSeed('');resetUpload(n=>n+1)}}/>;
 const task=guide.tasks[index];
 const bionicProps={enabled:!!prefs.bionic,fixation:prefs.bionicFixation,saccade:prefs.bionicSaccade,tailOpacity:prefs.bionicOpacity};
 return <div className="shell"><a className="skip" href="#main">Skip to workspace</a>{mobile&&<div className="drawerBackdrop" onClick={()=>setMobile(false)} aria-hidden="true"/>}<aside className={mobile?'shown':''}><div className="brand"><i><FlaskConical/></i>NeuroLab<span className="dot">.</span></div><div className="navgroup"><small>WORKSPACE</small>{nav('bench',LayoutDashboard,'Lab bench')}{nav('library',BookOpen,'Manual library')}{nav('upload',UploadCloud,'Upload manual')}</div><div className="navgroup"><small>PERSONAL</small>{nav('settings',SlidersHorizontal,'Reading preferences')}</div><div className="profile"><span className="avatar"><UserRound size={19}/></span><div><strong>{account?'My account':'Guest workspace'}</strong><button onClick={()=>go('account')}>{account?'Account details':'Sign in'} <LogIn size={13}/></button></div></div></aside>
 <div className="work"><header><button className="mobileBtn" aria-label="Toggle navigation" aria-expanded={mobile} onClick={()=>setMobile(!mobile)}>{mobile?<X/>:<Menu/>}</button><span className="crumb"><PanelLeft/> Workspace <ChevronRight size={14}/> <b>{labels[page]}</b></span><button className="topPrefs" onClick={()=>go('settings')}><SlidersHorizontal/>Reading settings</button></header><main id="main" ref={main} tabIndex="-1">
 {history.length>0&&page!=='task'&&page!=='bench'&&<button type="button" className="textBtn backBtn" onClick={goBack}><ArrowLeft/>Back to {labels[history[history.length-1]]}</button>}
 {page==='bench'&&<><div className="pageTitle"><h1>My lab bench</h1></div><section className="hero"><div className="heroText"><div className="heroLabel"><Leaf size={15}/> {guide===first?(preview?'BI137-L · Experiment 1':'Biology · Sample activity'):'Imported activity'}</div><h2>{guide.title}</h2><div className="counts"><span><ClipboardList/>{guide.materials.length} materials</span><span><Layers/>{guide.tasks.length} tasks</span></div></div><div className="art"><img src={illustration} alt="Illustrated microscope"/></div></section>
 <div className="grid">{complete?<section className="panel kit finishPanel"><div className="finishHead"><div className="finishBadge"><Check/></div><div><div className="kicker"><i/>COMPLETED PHASE</div><h2>Experiment complete!</h2></div></div><div className="countLine"><span>Procedure progress</span><b aria-live="polite">{done.length} of {guide.tasks.length} complete</b></div><progress value={done.length} max={guide.tasks.length} aria-label="Completed tasks"/><p className="finishLead"><BionicText text={`All ${guide.tasks.length} procedures are complete for ${guide.title}.`} {...bionicProps}/></p><div className="actions"><button type="button" className="primary" onClick={retryExperiment}><RotateCcw/>Rerun experiment</button><button type="button" onClick={()=>{choose(0);go('task')}}><BookOpen/>Review procedure</button><button type="button" onClick={()=>go('finish')}><Flag/>View summary</button></div></section>:<section className="panel kit"><div className="sectiontop"><span className="iconbox"><ListChecks/></span><div><h2>Materials checklist</h2><p>Check each item when it’s ready.</p></div><button className="checkAll" disabled={all} onClick={()=>check(guide.materials.map((_,i)=>i))}>Check all</button></div><div className="countLine"><span>Preparation progress</span><b aria-live="polite">{checks.length} / {guide.materials.length}</b></div><progress value={checks.length} max={guide.materials.length} aria-label="Materials ready"/><div className="items">{guide.materials.map((m,i)=><label className={'item '+(checks.includes(i)?'ticked':'')} key={i}><input type="checkbox" checked={checks.includes(i)} onChange={()=>toggle(i)}/><span><BionicText text={m} {...bionicProps}/></span></label>)}</div></section>}
 <div className="side"><section className="panel"><div className="sectiontop"><span className="iconbox amber"><Bookmark/></span><h2>Activity path</h2></div><ol className="path">{[[ClipboardList,'Prepare materials',all?'Ready':checks.length?'In progress':'Current stage'],[Microscope,'Follow procedure',all?(complete?'Complete':done.length+' of '+guide.tasks.length+' complete'):'Locked'],[Flag,'Experiment complete',complete?'Completed':'Pending']].map(([Icon,title,status],i)=><li key={title} className={i===0&&all||(i===1||i===2)&&complete?'completed':''}><span className={'pin '+(i===(!all?0:complete?2:1)?'current':'')}>{(i===0&&all||(i===1||i===2)&&complete)?<Check/>:<Icon/>}</span><div><strong>{title}</strong><small>{status}</small></div></li>)}</ol>{!complete&&<><button className="primary full" disabled={!all} onClick={start}>{all?<BookOpen/>:<LockKeyhole/>}{done.length?'Resume procedure':'Start procedure'}</button>{!all&&<p className="hint">Complete the checklist to unlock.</p>}</>}</section></div></div></>}
 {page==='task'&&all&&<><button className="textBtn" onClick={()=>go('bench')}>Back to checklist</button><section className="panel task"><div className="kicker">TASK {index+1} OF {guide.tasks.length}</div><h1>{guide.title}</h1><div className="countLine"><span>Procedure progress</span><b aria-live="polite">{done.length} of {guide.tasks.length} complete</b></div><progress value={done.length} max={guide.tasks.length} aria-label="Completed tasks"/><h2><BionicText text={task.text} {...bionicProps}/></h2>{task.context&&<p><BionicText text={task.context} {...bionicProps}/></p>}{guide===sample&&<details><summary>Microscope diagram</summary><img className="diagram" src={illustration} alt="Microscope diagram"/></details>}<details><summary>Original instruction</summary><strong>{task.ref}</strong><blockquote><BionicText text={task.source} {...bionicProps}/></blockquote></details><div className="actions"><button disabled={!index} onClick={()=>{stopSpeech();choose(index-1)}}>Previous</button>{prefs.ttsEnabled!==false&&<button type="button" className="readBtn" aria-pressed={ttsState!=='idle'} onClick={()=>speakText([task.text,task.context].filter(Boolean).join('. '))}>{ttsState==='idle'?<><Volume2/>Read aloud</>:<><Square/>{ttsState==='loading'?'Cancel':'Stop reading'}</>}</button>}<button className="primary" onClick={next}>{index===guide.tasks.length-1?'Finish activity':'Complete & continue'}</button></div>{ttsStatus&&<p className="ttsStatus" aria-live="polite">{ttsStatus}</p>}</section></>}
 {page==='finish'&&<><ConfettiBurst/><section className="panel finishPanel"><div className="finishHead"><div className="finishBadge"><Check/></div><div><div className="kicker"><i/>COMPLETED PHASE</div><h1>Experiment complete</h1></div></div><p className="finishLead"><BionicText text={`You completed all ${guide.tasks.length} procedures for ${guide.title}.`} {...bionicProps}/></p><div className="summaryStats"><div><small>PROCEDURES</small><b>{done.length} / {guide.tasks.length}</b></div><div><small>MATERIALS</small><b>{checks.length} / {guide.materials.length}</b></div></div><progress value={done.length} max={guide.tasks.length} aria-label="Completed tasks"/><ol className="summaryList">{guide.tasks.map((t,i)=><li key={i}><span className="summaryPin"><Check/></span><span><BionicText text={t.text} {...bionicProps}/></span></li>)}</ol><div className="actions"><button type="button" className="primary" onClick={()=>go('bench')}>Return to lab bench</button><button type="button" onClick={()=>{choose(0);go('task')}}><BookOpen/>Review procedure</button><button type="button" onClick={retryExperiment}><RotateCcw/>Rerun experiment</button></div></section></>}
 <div hidden={page!=='upload'}><Upload key={uploadKey} onOpen={activate} seed={seed}/></div>
 {page==='library'&&<><h1>Manual library</h1><section className="panel"><h2>{guide.title}</h2><p>{guide.materials.length} materials · {guide.tasks.length} procedure tasks</p><div className="actions"><button onClick={()=>go('bench')}>Open checklist</button><button onClick={()=>go('upload')}><UploadCloud/>Upload manual</button></div></section>{accountBox('library')}</>}
 {page==='settings'&&<><h1>Reading preferences</h1>
 <section className="panel"><h2>Display & layout</h2>{[['dark','Dark theme'],['space','Extra reading space'],['focus','Hide decorative illustration']].map(([k,title])=><label key={k} className="item switchItem"><span>{title}</span><input type="checkbox" role="switch" checked={!!prefs[k]} onChange={e=>setPrefs(p=>({...p,[k]:e.target.checked}))}/></label>)}
 <div className="subControls">
 <label className="rangeRow"><span>Text size: <b>{prefs.fontScale||100}%</b></span><input type="range" min="85" max="150" step="5" value={prefs.fontScale||100} onChange={e=>setPrefs(p=>({...p,fontScale:Number(e.target.value)}))}/></label>
 </div></section>
 <section className="panel"><h2>Dynamic Bionic Reading</h2><p>Bold word beginnings and adjust eye-jump rhythm and tail contrast.</p>
 <label className="item switchItem"><span>Enable Bionic reading</span><input type="checkbox" role="switch" checked={!!prefs.bionic} onChange={e=>setPrefs(p=>({...p,bionic:e.target.checked}))}/></label>
 {prefs.bionic&&<div className="actions"><button type="button" aria-expanded={bionicAdvanced} onClick={()=>setBionicAdvanced(v=>!v)}>{bionicAdvanced?'Hide advanced settings':'Show advanced settings'}</button></div>}
 {prefs.bionic&&bionicAdvanced&&<div className="subControls">
 <label className="rangeRow"><span>Fixation strength: <b>{prefs.bionicFixation} / 5</b></span><input type="range" min="1" max="5" step="1" value={prefs.bionicFixation} onChange={e=>setPrefs(p=>({...p,bionicFixation:Number(e.target.value)}))}/></label>
 <label className="rangeRow"><span>Saccade interval (words): <b>Every {prefs.bionicSaccade===1?'word':prefs.bionicSaccade===2?'2nd word':'3rd word'}</b></span><input type="range" min="1" max="3" step="1" value={prefs.bionicSaccade} onChange={e=>setPrefs(p=>({...p,bionicSaccade:Number(e.target.value)}))}/></label>
 <label className="rangeRow"><span>Unbolded tail opacity: <b>{Math.round((prefs.bionicOpacity??0.7)*100)}%</b></span><input type="range" min="0.4" max="1" step="0.05" value={prefs.bionicOpacity??0.7} onChange={e=>setPrefs(p=>({...p,bionicOpacity:Number(e.target.value)}))}/></label>
 <div className="previewBox"><small>LIVE PREVIEW</small><p><BionicText text="Place the prepared slide on the microscope stage, start with the lowest objective, and adjust the coarse focus knob slowly." {...bionicProps}/></p></div>
 </div>}</section>
 <section className="panel"><h2>Read aloud (Text-to-Speech)</h2><p>Use Piper Neural AI voices (offline after first download) or your browser’s built-in voice.</p>
 <label className="item switchItem"><span>Enable Read aloud</span><input type="checkbox" role="switch" checked={prefs.ttsEnabled!==false} onChange={e=>{if(!e.target.checked)stopSpeech();setPrefs(p=>({...p,ttsEnabled:e.target.checked}))}}/></label>
 {prefs.ttsEnabled!==false&&<div className="actions"><button type="button" aria-expanded={ttsAdvanced} onClick={()=>setTtsAdvanced(v=>!v)}>{ttsAdvanced?'Hide advanced settings':'Show advanced settings'}</button></div>}
 {prefs.ttsEnabled!==false&&ttsAdvanced&&<div className="subControls">
 <label>Speech engine<select value={prefs.ttsEngine} onChange={e=>{stopSpeech();setPrefs(p=>({...p,ttsEngine:e.target.value}))}}><option value="piper">Piper Neural AI (Recommended)</option><option value="browser">Browser Built-in (Instant)</option></select></label>
 {prefs.ttsEngine==='piper'?<label>Piper neural voice<select value={prefs.piperVoice} onChange={e=>{stopSpeech();setPrefs(p=>({...p,piperVoice:e.target.value}))}}>{PIPER_VOICES.map(v=><option key={v.id} value={v.id}>{v.label}{cachedVoices.includes(v.id)?' (Cached)':''}</option>)}</select></label>:<label>Browser voice<select value={prefs.browserVoice} onChange={e=>{stopSpeech();setPrefs(p=>({...p,browserVoice:e.target.value}))}}><option value="">Default system voice</option>{browserVoices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}</select></label>}
 <label className="rangeRow"><span>Playback speed: <b>{Number(prefs.ttsSpeed||1).toFixed(2)}x</b></span><input type="range" min="0.75" max="1.5" step="0.05" value={prefs.ttsSpeed||1} onChange={e=>setPrefs(p=>({...p,ttsSpeed:Number(e.target.value)}))}/></label>
 <div className="actions">
 <button type="button" className="readBtn" aria-pressed={ttsState!=='idle'} onClick={()=>speakText('NeuroLab read aloud is ready. Place your slide on the stage to begin.')}>{ttsState==='idle'?<><Volume2/>Test voice</>:<><Square/>Stop test</>}</button>
 {prefs.ttsEngine==='piper'&&<><button type="button" onClick={preloadVoice}><Download/>Preload voice</button>{cachedVoices.length>0&&<button type="button" onClick={clearCachedVoices}><Trash2/>Clear cache ({cachedVoices.length})</button>}</>}
 </div>
 {ttsStatus&&<p className="ttsStatus" aria-live="polite">{ttsStatus}</p>}
 </div>}
 </section></>}
 {page==='account'&&<><h1>Account</h1>{accountBox('account')}</>}
 </main><nav className="mobileTabs" aria-label="Mobile navigation">{tab('bench',LayoutDashboard,'Bench')}{tab('library',BookOpen,'Manuals')}{tab('upload',UploadCloud,'Upload')}{tab('settings',SlidersHorizontal,'Settings')}</nav></div></div>
}
createRoot(document.getElementById('root')).render(<App/>);
