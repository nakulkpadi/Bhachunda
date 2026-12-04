/* Document engine: source DOCX stays local; only reviewed paragraph spans change.
 * Inputs are the exact 13-Nov-2026 draft and numbered-row XLSX workbook.
 * No global number replacement, inferred names, automatic payment split, or personal-data storage.
 */
'use strict';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const all=(n,name)=>Array.from(n.getElementsByTagNameNS('*',name));
const direct=(n,name)=>Array.from(n.children).filter(x=>x.localName===name);
const xml=s=>{const d=new DOMParser().parseFromString(s,'application/xml');if(all(d,'parsererror').length)throw Error('Invalid XML');return d;};
const text=n=>all(n,'t').map(x=>x.textContent).join('');
const gu=s=>String(s).replace(/\d/g,d=>'૦૧૨૩૪૫૬૭૮૯'[+d]);
const num=s=>Number(String(s??'').replace(/[૦-૯]/g,d=>'૦૧૨૩૪૫૬૭૮૯'.indexOf(d)).replace(/,/g,'').trim());
const money=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const OWNER_KEYS=['8','8.1','9','10','11','12','13','13.1','14','15','16'];
const PAYMENT_KEYS=['42','43','44','45','46','47'];
function colIndex(a){return [...a].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0)-1;}
function cellPosition(ref){const m=ref.match(/^([A-Z]+)(\d+)$/);return [Number(m[2])-1,colIndex(m[1])];}
/** Read XLSX cached values and explicit merged-cell provenance. No formulas execute.
 * Shared payments remain one payment, not one duplicated amount per merged owner row. */
async function readWorkbook(buffer){
 const zip=await JSZip.loadAsync(buffer);const read=async p=>xml(await zip.file(p).async('string'));
 const strings=zip.file('xl/sharedStrings.xml')?all(await read('xl/sharedStrings.xml'),'si').map(text):[];
 const wb=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');
 const targets=Object.fromEntries(all(rels,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
 const sheets=[];
 for(const sheet of all(wb,'sheet')){
  const id=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const target=targets[id];const path=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
  const d=await read(path),cells=new Map(),origins=new Map();
  for(const c of all(d,'c')){const ref=c.getAttribute('r'),type=c.getAttribute('t'),v=all(c,'v')[0]?.textContent??'';
   cells.set(ref,type==='s'?strings[+v]:type==='inlineStr'?text(c):((type===null||type==='n')&&/[.eE]/.test(v)&&Number.isFinite(Number(v))?String(Number(Number(v).toPrecision(15))):v));origins.set(ref,ref);}
  for(const m of all(d,'mergeCell')){const [a,b]=m.getAttribute('ref').split(':');const [r1,c1]=cellPosition(a),[r2,c2]=cellPosition(b);
   for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++){let n=c+1,letter='';while(n){letter=String.fromCharCode(65+(n-1)%26)+letter;n=Math.floor((n-1)/26);}const ref=letter+(r+1);cells.set(ref,cells.get(a)||'');origins.set(ref,a);}}
  const rows=[];for(const [ref,value] of cells){const [r,c]=cellPosition(ref);rows[r]??=[];rows[r][c]={value:String(value??'').trim(),origin:origins.get(ref)};}
  const mapping=rows.findIndex(r=>r?.[0]?.value==='1'&&r?.some(c=>c?.value==='8.1')&&r?.some(c=>c?.value==='13.1'));
  if(mapping<0)continue;
  const keys=rows[mapping].map(c=>c?.value||'');const labels=Object.fromEntries(keys.map((k,i)=>[k,rows[mapping-1]?.[i]?.value||k]));
  const records=[];for(let i=mapping+1;i<rows.length;i++){const r=rows[i];if(!r)continue;
   const values={},source={};keys.forEach((k,c)=>{if(k){values[k]=r[c]?.value||'';source[k]=r[c]?.origin||'';}});
   if(values['8'])records.push({values,source,row:i+1});}
  sheets.push({name:sheet.getAttribute('name'),labels,records});
 }
 if(!sheets.length)throw Error('No supported sheet found. Keep the numbered mapping row (1, 2, …, 8.1, 13.1).');return sheets;
}
/** Group strictly by explicit/merged village+survey. Never carry values across blank rows. */
function groupRecords(sheet){const groups=new Map();for(const r of sheet.records){const v=r.values,key=(v['19']||'UNKNOWN')+' / '+(v['18']||'UNASSIGNED row '+r.row);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}return groups;}
function createDraft(records){
 const fields={...records[0].values};const owners=records.map(r=>({values:{...r.values},share:'',sourceRow:r.row}));
 if(owners.length===1)owners[0].share='100';
 const payments=[],seen=new Set();
 records.forEach((r,i)=>{const origin=r.source['42']||'row'+r.row;if(seen.has(origin))return;seen.add(origin);
  if(PAYMENT_KEYS.some(k=>r.values[k]))payments.push({owner:String(i),...Object.fromEntries(PAYMENT_KEYS.map(k=>[k,r.values[k]||'']))});});
 return {fields,owners,payments,executionDate:'',effectiveDate:'',advanceTotal:payments.length&&payments.every(p=>p['42']!==''&&Number.isFinite(num(p['42'])))?String(round(payments.reduce((n,p)=>n+num(p['42']),0))):'',advanceWordsEn:payments.length===1?fields['28']||'':'',advanceWordsGu:payments.length===1?fields['30']||'':'',pages:'90',edits:{},confirmed:false};
}
/** Fixed user-specified business formula; 359 months, no 29.94 approximation. */
function schedule(acres,advance,pages){let remaining=advance,total=0;const rows=[];
 for(let y=1;y<=30;y++){const rate=55000*1.05**Math.floor((y-1)/3),gross=round(acres*rate*(y===30?11/12:1)),adjust=round(Math.min(remaining,gross));remaining=round(remaining-adjust);total=round(total+gross);rows.push({rate,gross,adjust,net:round(gross-adjust)});}
 const average=total/(359/12),consideration=average*2,stamp=Math.max(28000,average*.042)+300,registration=consideration*.01+100+20*pages;
 return {rows,total,average,consideration,stamp,registration,stampRounded:Math.ceil(stamp/10)*10,registrationRounded:Math.ceil(registration/10)*10,remaining};
}
function dateLabel(value,lang){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';const d=new Date(value+'T12:00:00Z');return new Intl.DateTimeFormat(lang,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(d);}
function validate(d){const errors=[];
 if(!d.executionDate||!d.effectiveDate)errors.push('Choose full execution and effective dates; Excel day numbers are not full dates.');
 for(const k of ['17','18','19','20','21','22','23','24','25','26','31','32','33','34','35','36','37','38','39','40','41'])if(!d.fields[k]?.trim())errors.push('Missing property field '+k+'.');
 if(!/^\d+[.-]\d{1,2}[.-]\d{1,2}$/.test(d.fields['17']||''))errors.push('Enter area as H.Are.Sq.m (for example 0.80.97 for 8,097 sq.m).');
 const normalized=s=>String(s||'').replace(/[૦-૯]/g,c=>'૦૧૨૩૪૫૬૭૮૯'.indexOf(c)).replace(/-/g,'.').replace(/\s/g,'');
 for(const [en,gu,label] of [['17','26','H.Are.Sq.m'],['18','25','survey number'],['31','32','khata number']])if(normalized(d.fields[en])!==normalized(d.fields[gu]))errors.push('English and Gujarati '+label+' differ; verify the source record.');
 if(!(num(d.fields['41'])>0))errors.push('Acreage must be a positive number.');
 if(!d.owners.length)errors.push('Add at least one farmer.');
 d.owners.forEach((o,i)=>{for(const k of ['8','8.1','9','11','12','13','13.1','14','15','16'])if(!o.values[k]?.trim())errors.push(`Farmer ${i+1}: field ${k} is missing.`);
  if(!Number.isInteger(num(o.values['9']))||num(o.values['9'])<18||num(o.values['9'])>120)errors.push(`Farmer ${i+1}: correct the English age.`);
  if(num(o.values['14'])!==num(o.values['9']))errors.push(`Farmer ${i+1}: English and Gujarati ages differ.`);
  if(!/^[A-Z]{5}\d{4}[A-Z]$/.test(o.values['12']||'')||o.values['12']!==o.values['16'])errors.push(`Farmer ${i+1}: check both PAN fields.`);
  if(o.share===''||!Number.isFinite(num(o.share))||num(o.share)<0||num(o.share)>100)errors.push(`Farmer ${i+1}: enter rent share (0–100).`);});
 if(Math.abs(d.owners.reduce((s,o)=>s+num(o.share),0)-100)>.00001)errors.push('Rent shares must total 100%.');
 if(!Number.isInteger(num(d.pages))||num(d.pages)<1)errors.push('Folio pages must be a positive whole number.');
 if(d.advanceTotal===''||!Number.isFinite(num(d.advanceTotal))||num(d.advanceTotal)<0)errors.push('Enter verified total advance.');
 if(!d.advanceWordsEn.trim()||!d.advanceWordsGu.trim())errors.push('Enter advance amount in words in both languages.');
 let gross=0;d.payments.forEach((p,i)=>{if(p.owner===''||!Number.isInteger(Number(p.owner))||!d.owners[+p.owner])errors.push(`Payment ${i+1}: select a recipient.`);
  for(const k of ['42','43','45'])if(p[k]===''||!Number.isFinite(num(p[k]))||num(p[k])<0)errors.push(`Payment ${i+1}: check amount ${k}; enter 0 explicitly if zero.`);
  if(Math.abs(num(p['42'])-num(p['43'])-num(p['45']))>.011)errors.push(`Payment ${i+1}: gross − TDS must equal net paid.`);
  if(!p['44']?.trim()||!p['46']?.trim())errors.push(`Payment ${i+1}: enter bank and payment reference.`);gross+=num(p['42']);});
 if(Math.abs(gross-num(d.advanceTotal))>.011)errors.push('Payment gross total must equal verified total advance.');
 if(schedule(num(d.fields['41']),num(d.advanceTotal),num(d.pages)).remaining>0)errors.push('Advance exceeds rent for the entire term.');
 if(!d.confirmed)errors.push('Confirm the reviewed details and actual advance payment.');return [...new Set(errors)];
}
/** Replace character spans across runs, preserving unaffected fonts and paragraph layout. */
function replaceSpan(p,start,end,value){let offset=0,inserted=false;
 for(const t of all(p,'t')){const s=t.textContent,a=offset,b=a+s.length;offset=b;if(b<=start||a>=end)continue;
  const before=s.slice(0,Math.max(0,start-a)),after=s.slice(Math.min(s.length,end-a));t.textContent=before+(!inserted?String(value):'')+after;t.setAttribute('xml:space','preserve');inserted=true;
  for(const h of all(t.parentNode,'highlight'))h.remove();}
}
function setText(n,value){const ts=all(n,'t');if(ts.length){ts[0].textContent=String(value);ts[0].setAttribute('xml:space','preserve');ts.slice(1).forEach(t=>t.textContent='');}
 else{const p=n.localName==='p'?n:all(n,'p')[0],r=n.ownerDocument.createElementNS(W,'w:r'),t=n.ownerDocument.createElementNS(W,'w:t');t.textContent=String(value);r.append(t);p.append(r);}}
async function readTemplate(buffer,map){const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))).map(b=>b.toString(16).padStart(2,'0')).join('');if(digest!==map.sha256)throw Error('Select the original uploaded 13-11-26 draft. This template differs; mapping it automatically could change the wrong text.');
 const zip=await JSZip.loadAsync(buffer),doc=xml(await zip.file('word/document.xml').async('string'));if(all(doc,'p').length!==map.paragraphs)throw Error('Template structure differs.');return {zip,doc};}
/** Clone only owner identity blocks, rent rows, payments and signature blocks.
 * All other ZIP members (fonts/images/headers/footers/styles) are retained unchanged. */
async function mergeDocx(buffer,map,d){const {zip,doc}=await readTemplate(buffer,map),ps=all(doc,'p'),entries=new Map(map.entries.map(e=>[e.paragraph,e.spans]));
 const values={...d.fields,'27':money(num(d.advanceTotal)),'28':d.advanceWordsEn,'29':gu(money(num(d.advanceTotal))),'30':d.advanceWordsGu,DATE_EN:dateLabel(d.executionDate,'en-IN'),DATE_GU:gu(dateLabel(d.executionDate,'gu-IN')),EFFECTIVE_EN:dateLabel(d.effectiveDate,'en-IN'),EFFECTIVE_GU:gu(dateLabel(d.effectiveDate,'gu-IN'))};
 const names=k=>d.owners.map(o=>o.values[k]).join('; ');
 function fill(p,i,owner){const v={...values,...(owner?.values||{}),'8':owner?owner.values['8']:names('8'),'13':owner?owner.values['13']:names('13')};
  for(const s of [...(entries.get(i)||[])].reverse())replaceSpan(p,s.start,s.end,v[s.key]??'');}
 // Repeat each bilingual identity block with original run styles and blank spacing.
 const repeated=new Set();for(const [start,end] of [[7,14],[17,22],[1232,1235]]){
  const anchor=ps[start],parent=anchor.parentNode;
  d.owners.forEach((owner,n)=>{for(let i=start;i<=end;i++){const clone=ps[i].cloneNode(true);fill(clone,i,owner);
   if(i===1232)replaceSpan(clone,3,4,String(n+1));if(i===1233)replaceSpan(clone,1,2,gu(n+1));parent.insertBefore(clone,anchor);}});
  for(let i=start;i<=end;i++){repeated.add(i);ps[i].remove();}}
 for(const [i] of entries)if(!repeated.has(i))fill(ps[i],i);
 const tables=all(doc,'tbl');
 const rentRow=direct(tables[0],'tr')[1];d.owners.filter(o=>num(o.share)>0).forEach((o,i)=>{const row=rentRow.cloneNode(true),cells=direct(row,'tc');setText(cells[0],`${i+1}. / ${gu(i+1)}.`);setText(cells[1],`${o.values['8']} / ${o.values['13']}`);setText(cells[2],o.share+' %');rentRow.parentNode.insertBefore(row,rentRow);});rentRow.remove();
 const payRow=direct(tables[1],'tr')[2];d.payments.forEach(p=>{const row=payRow.cloneNode(true),cells=direct(row,'tc'),o=d.owners[+p.owner];[`${o.values['8']} / ${o.values['13']}`,d.fields['41']+' ACRES',money(num(p['42'])),money(num(p['43'])),p['44'],money(num(p['45'])),p['46']].forEach((v,i)=>setText(cells[i],v));payRow.parentNode.insertBefore(row,payRow);});payRow.remove();
 const calc=schedule(num(d.fields['41']),num(d.advanceTotal),num(d.pages)),rows=direct(tables[2],'tr');
 calc.rows.forEach((r,i)=>{const cells=direct(rows[6+i],'tc');[d.fields['41'],money(r.rate),money(r.gross),money(r.adjust),money(r.net)].forEach((v,j)=>setText(cells[j+2],v));});
 const totals=direct(rows[36],'tc');[calc.total,num(d.advanceTotal),round(calc.total-num(d.advanceTotal))].forEach((v,i)=>setText(totals[i+1],money(v)));
 const stampVals={40:money(calc.total),41:'359 / 12 = 29.91666667',42:money(calc.average),43:'2',44:money(calc.consideration),45:money(calc.stamp),46:money(calc.registration),47:money(calc.stampRounded),48:money(calc.registrationRounded)};
 for(const [i,v] of Object.entries(stampVals))setText(direct(rows[+i],'tc').at(-1),v);
 const feeLabel=direct(rows[46],'tc')[0];setText(feeLabel,text(feeLabel).replace('90 Pages',d.pages+' Pages'));
 // Fix only the source chart's unit mismatch: its Area Sq. Mtr. cell held H.Are.Sqm.
 const has=d.fields['17'].match(/^(\d+)[.-](\d{1,2})[.-](\d{1,2})$/);if(has)setText(direct(rows[2],'tc')[4],String(+has[1]*10000+ +has[2]*100+ +has[3]));
 // Explicitly user-edited static paragraphs apply last. Dynamic paragraphs cannot be overridden.
 for(const [i,v] of Object.entries(d.edits)){if(entries.has(+i)||repeated.has(+i)||ps[+i].closest?.('w\\:tbl'))continue;setText(ps[+i],v);}
 // Fill repeated footer property cells, preserving their bilingual runs and line breaks.
 const footer=xml(await zip.file('word/footer1.xml').async('string')),fp=all(footer,'p');
 const footValues={24:[d.fields['19'],d.fields['24']],25:[d.fields['18'],d.fields['25']],26:[d.fields['31'],d.fields['32']],27:[d.fields['17'],d.fields['26']],28:[d.fields['41'],gu(d.fields['41'])]};
 for(const [i,vals] of Object.entries(footValues)){const ts=all(fp[+i],'t');const old=ts.map(t=>t.textContent).join('');const cut=2;replaceSpan(fp[+i],cut,old.length,vals[1]);replaceSpan(fp[+i],0,cut,vals[0]);}
 // XML newlines inside w:t are not Word line breaks; materialize user-entered lines.
 function breaks(root){for(const t of all(root,'t')){if(!t.textContent.includes('\n'))continue;const parts=t.textContent.split(/\r?\n/);t.textContent=parts.shift();let anchor=t;for(const part of parts){const br=doc.createElementNS(W,'w:br'),nt=doc.createElementNS(W,'w:t');nt.textContent=part;nt.setAttribute('xml:space','preserve');anchor.parentNode.insertBefore(br,anchor.nextSibling);br.parentNode.insertBefore(nt,br.nextSibling);anchor=nt;}}}
 breaks(doc);breaks(footer);zip.file('word/footer1.xml',new XMLSerializer().serializeToString(footer));
 zip.file('word/document.xml',new XMLSerializer().serializeToString(doc));return zip.generateAsync({type:'blob',compression:'DEFLATE'});
}
window.LeaseCore={readWorkbook,groupRecords,createDraft,schedule,validate,readTemplate,mergeDocx,all,text,num,money,OWNER_KEYS,PAYMENT_KEYS};
