const clean=s=>s.trim().replace(/\s+/g,' ');
function readActivities(pages,name) {
 const units=[];let unit={title:name,lines:[]},found=false;
 pages.forEach((page,n)=>{
  let continuation=false;
  for(const [lineIndex,raw] of page.split(/\r?\n/).entries()){
   const text=clean(raw.replace(/^#{1,6}\s+/,''));if(!text)continue;
   if(/^(?:page \d+ of \d+|official business|experiment no\. and title)$/i.test(text)||/^Mapúa University.*School of Health Sciences$/i.test(text))continue;
   if(/^(?:experiment|exercise|activity|lab)\s+\d+\s*[:.\-–]/i.test(text)){
    if(found)units.push(unit);unit={title:text,lines:[]};found=true;continuation=true;
   }else if(continuation && !/:/.test(text)&&unit.title.length<160){unit.title+=' '+text;continuation=false}
   else continuation=false;
   unit.lines.push({text,page:n+1,line:lineIndex+1});
  }
 });
 if(unit.lines.length)units.push(unit);return units;
}
function extractDraft(unit){
 const materials=[],tasks=[];let mode='',lastWasBullet=false,group='';
 const bullet=/^(?:[•●▪◦*–-]|\d+[.)])\s*/;
 for(const l of unit.lines){
  const s=l.text;
  if(/^(?:materials(?:\s+(?:and|&)\s+(?:equipment|reagents))?|equipment(?:\s+(?:and|&)\s+materials)?|supplies)\s*:?$/i.test(s)){mode='materials';lastWasBullet=false;continue}
  if(/^(?:procedures?|steps?|method(?:s|ology)?|instructions?|protocol)\s*:?$/i.test(s)){mode='tasks';lastWasBullet=false;continue}
  if(/^(?:guide questions|questions|results|discussion|references|objectives|skills training|background|treatment conditions|safety(?: precautions)?|warnings|assessment|data analysis|observations)\s*:?$/i.test(s)){mode='';continue}
  if(!mode)continue;
  const explicit=bullet.test(s),part=s.replace(bullet,'').trim();if(!part)continue;
  if(mode==='materials'){
   if(!explicit&&lastWasBullet&&materials.length)materials[materials.length-1]+=' '+part;else materials.push(part);
   lastWasBullet=explicit||lastWasBullet;continue;
  }
  const numbered=/^\d+[.)]/.test(s),nested=explicit&&!numbered;
  if(numbered)group='Procedure '+s.match(/^\d+/)[0];
  if(explicit||!lastWasBullet||!tasks.length){
   tasks.push({text:part,source:s,ref:'Page '+l.page+', line '+l.line+(group?' · '+group:''),group, nested});
  }else{const prev=tasks[tasks.length-1];prev.text+=' '+part;prev.source+=' '+s}
  lastWasBullet=explicit||lastWasBullet;
 }
 return {title:unit.title,materials,tasks,original:unit.lines.map(l=>'[p. '+l.page+' · ln. '+l.line+'] '+l.text).join('\n')};
}
async function pdfPages(file){
 const embedded=id=>{const el=document.getElementById(id);if(!el)return null;const bytes=Uint8Array.from(atob(el.textContent.trim()),c=>c.charCodeAt(0));return URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}))};
 const moduleURL=embedded('pdfLib')||new URL('vendor/pdf.min.mjs',location.href).href;
 const workerURL=embedded('pdfWorker')||new URL('vendor/pdf.worker.min.mjs',location.href).href;
 let doc;try{
  const pdf=await import(moduleURL);pdf.GlobalWorkerOptions.workerSrc=workerURL;
  doc=await pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true}).promise;
  if(doc.numPages>200)throw Error('Choose a PDF with 200 pages or fewer.');
  const pages=[];for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),c=await p.getTextContent();pages.push(c.items.map(i=>i.str+(i.hasEOL?'\n':' ')).join(''));p.cleanup()}
  if(!pages.some(s=>s.trim()))throw Error('This PDF has no readable text. Paste its transcribed text below.');
  return pages;
 }finally{if(doc)await doc.destroy();for(const u of [moduleURL,workerURL])if(u.startsWith('blob:'))URL.revokeObjectURL(u)}
}
function normalizeGuide(g){
 if(!g || typeof g.title!=='string'||!Array.isArray(g.materials)||!g.materials.length||!g.materials.every(m=>typeof m==='string'&&m.trim()))throw Error('The guide requires a title and a materials list.');
 if(Array.isArray(g.sections)){g={...g,tasks:g.sections.flatMap(s=>s.steps.map(x=>({text:x.text,source:x.source,ref:'PDF p. 3 · Procedure '+x.ref,context:[x.ref===9?g.note:'',x.ref>=8&&x.ref<=9?g.maintenance:'',x.ref===7||x.ref===9&&/^0 h/.test(x.text)?'Confirm the timing of the dry-cyst observation with your instructor.':''].filter(Boolean).join(' ')})))}}
 if(!Array.isArray(g.tasks)||!g.tasks.length||!g.tasks.every(t=>t&&['text','source','ref'].every(k=>typeof t[k]==='string'&&t[k].trim())&&(!t.context||typeof t.context==='string')))throw Error('Each task needs an instruction and source reference.');
 return g;
}

export {readActivities,extractDraft,pdfPages,normalizeGuide};