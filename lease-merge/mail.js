/* Mail-merge engine: accepts any lease draft that contains Word MERGEFIELDs.
 * Text is located by its wording, never by paragraph number, so one engine serves the
 * single-owner and multi-owner drafts. Values left from an earlier survey are replaced too.
 * Everything runs in the browser; nothing is uploaded. */
'use strict';
(()=>{
const {all,direct,text,xml,gu,num,W,setText,replaceSpan,dateLabel,scheduleFor}=LeaseCore;
const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
const NAMES={1:'DEED_DATE',2:'Village',3:'Taluka',4:'District',5:'ગામ',6:'તાલુકા',7:'જિલ્લો',8:'NAME','8.1':'Name_As_per_Aadhar_card',9:'AGE',10:'Year',11:'address',12:'Pan_No_',13:'Name_in_Guj','13.1':'Name_As_per_Aadhar_card_in_Guj',14:'ઉંમર',15:'address_in_guj',16:'Pan_No_1',17:'H_Ra_',18:'Survey_No',19:'Village1',20:'Taluka1',21:'District1',22:'જિલ્લો1',23:'તાલુકો',24:'ગામ1',25:'સર્વે_નં',26:'હેઆરે',27:'advance_rent_',28:'advance_rent_in_word',29:'એડવાન્સ_ભાડા',30:'એડવાન્સ_ભાડા_in_word',31:'AC_No_in_8A',32:'AC_No_in_8A_in_Guj',33:'North',34:'South',35:'East',36:'West',37:'ઉત્તર',38:'દક્ષિણ',39:'પૂર્વ',40:'પશ્ચિમ',41:'acre',42:'total_amount_',43:'tds__10_',44:'Check_no__DD_No__UTR_No',45:'Net_Amount_Paid_Against_Advance',46:'Drawee_Bank_Name',47:'account_number',48:'Acre_in_Guj',51:'acre1'};
const KEY=new Map(Object.entries(NAMES).map(([k,n])=>[norm(n),k]));
const OWNER=new Set(['8','8.1','9','10','11','12','13','13.1','14','15','16']);
const tidy=s=>String(s??'').replace(/\s+/g,' ').trim();
const amount=n=>Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const whole=n=>Math.round(Number(n)).toLocaleString('en-IN');
// Wording the client supplied for deeds where two or more lessors receive rent.
const MANY_EN='All the Lessors hereby jointly consent and direct that the Lease Rent be paid to the Rent Receiving Lessors named in the table below, in the respective percentage shares stated against their names, on behalf of all the Lessors.';
const MANY_GU='ભાડાપટ્ટે આપનાર તમામ પટ્ટેદારો આથી એકબીજાની સંમતિથી નિર્દેશ આપે છે કે ભાડાની ચુકવણી અમારા તમામ વતી નીચેના કોષ્ટકમાં દર્શાવેલ ભાડું મેળવનાર પટ્ટેદારોને તેમના નામ સામે દર્શાવેલ ટકાવારી મુજબ કરવામાં આવે, તેમાં અમો તમામ પટ્ટેદારોની સંમતિ છે.';

function isMail(doc){return all(doc,'instrText').some(t=>t.textContent.includes('MERGEFIELD'));}

/** Turn each MERGEFIELD in a paragraph into plain text. PAGE/NUMPAGES fields stay live. */
function flatten(p,resolve){
 const stack=[];let count=0;
 for(const r of all(p,'r')){
  const mark=direct(r,'fldChar')[0],type=mark&&mark.getAttributeNS(W,'fldCharType');
  if(type==='begin'){stack.push({code:'',remove:[r],result:[],inResult:false});continue;}
  const f=stack.at(-1);if(!f)continue;
  if(type==='separate'){f.remove.push(r);f.inResult=true;continue;}
  if(type!=='end'){if(f.inResult)f.result.push(r);else{f.code+=all(r,'instrText').map(t=>t.textContent).join('');f.remove.push(r);}continue;}
  stack.pop();const m=f.code.match(/^\s*MERGEFIELD\s+("?)(.*?)\1\s*(\\.*)?$/s);if(!m)continue;
  f.remove.push(r);count++;const before=f.result.map(text).join('');const value=resolve(m[2].trim(),before);
  let ts=f.result.flatMap(x=>all(x,'t'));
  if(!ts.length&&value){const run=f.remove[0].cloneNode(true);[...run.children].forEach(c=>{if(c.localName!=='rPr')c.remove();});const t=p.ownerDocument.createElementNS(W,'w:t');run.append(t);r.parentNode.insertBefore(run,r);ts=[t];}
  ts.forEach((t,i)=>{t.textContent=i?'':String(value);t.setAttribute('xml:space','preserve');});
  f.result.forEach(x=>{for(const b of all(x,'br'))b.remove();for(const h of all(x,'highlight'))h.remove();});
  f.remove.forEach(x=>x.remove());
 }
 if(stack.some(f=>f.code.includes('MERGEFIELD')))throw Error('A merge field in this Word file is broken: '+tidy(stack.at(-1).code)+'. Open it in Word, press Alt+F9 and repair that field.');
 return count;
}
/** Replace regex group 1 inside a paragraph. Returns the old text, or null if absent. */
function swap(p,re,value){
 const s=text(p),m=new RegExp(re.source,re.flags.replace('d','')+'d').exec(s);if(!m)return null;
 const [a,b]=m.indices[1];
 if(a===b){let at=0;for(const t of all(p,'t')){const n=t.textContent.length;if(a<=at+n){t.textContent=t.textContent.slice(0,a-at)+value+t.textContent.slice(a-at);t.setAttribute('xml:space','preserve');break;}at+=n;}}
 else if(m[1]!==String(value))replaceSpan(p,a,b,value);
 else for(const r of all(p,'r'))for(const h of all(r,'highlight'))h.remove();
 return m[1];
}
function setCell(cell,value){
 if(!all(cell,'t').length){const p=all(cell,'p')[0],d=cell.ownerDocument,r=d.createElementNS(W,'w:r'),t=d.createElementNS(W,'w:t');
  const pr=direct(p,'pPr')[0],rp=(pr&&direct(pr,'rPr')[0])||all(cell.parentNode,'r').map(x=>direct(x,'rPr')[0]).find(Boolean);
  if(rp){const c=d.createElementNS(W,'w:rPr');for(const n of rp.children)if(!['ins','del','moveFrom','moveTo','rPrChange'].includes(n.localName))c.append(n.cloneNode(true));r.append(c);}
  r.append(t);p.append(r);}
 setText(cell,value);for(const h of all(cell,'highlight'))h.remove();
}
function cleanClone(n){for(const tag of ['bookmarkStart','bookmarkEnd','commentRangeStart','commentRangeEnd','commentReference'])for(const x of all(n,tag))x.remove();
 for(const x of [n,...all(n,'p')])for(const a of [...x.attributes||[]])if(['paraId','textId'].includes(a.localName))x.removeAttributeNode(a);return n;}

const props=p=>{let pr=direct(p,'pPr')[0];if(!pr){pr=p.ownerDocument.createElementNS(W,'w:pPr');p.prepend(pr);}return pr;};
/** Set a page rule in the order Word's schema requires. */
const RULES=['keepNext','keepLines','pageBreakBefore'];
function rule(p,name){const pr=props(p),old=direct(pr,name)[0];if(old){old.removeAttributeNS(W,'val');return;}
 const before=new Set(['pStyle',...RULES.slice(0,RULES.indexOf(name))]),at=[...pr.children].find(x=>!before.has(x.localName));pr.insertBefore(p.ownerDocument.createElementNS(W,'w:'+name),at||null);}
/** Keep a table's rows on one page, so its heading is never separated from its figures. */
function keepTogether(table){for(const r of direct(table,'tr').slice(0,-1))for(const p of all(r,'p'))rule(p,'keepNext');}
/** Payment table columns, shared so the cheque date (DT - 18-11-2024) stays on one line. The table keeps its total width. */
function paymentColumns(table){const share=[2330,950,1080,920,1580,1350,1192],grid=all(direct(table,'tblGrid')[0],'gridCol'),total=grid.reduce((s,g)=>s+Number(g.getAttributeNS(W,'w')),0);if(grid.length!==share.length||!total)return;
 const w=share.map(x=>Math.round(x*total/9402)),put=(n,v)=>n.setAttributeNS(W,'w:w',String(v));grid.forEach((g,i)=>put(g,w[i]));
 for(const r of direct(table,'tr')){let i=0;for(const c of direct(r,'tc')){const pr=direct(c,'tcPr')[0],span=Number(pr&&direct(pr,'gridSpan')[0]?.getAttributeNS(W,'val'))||1,tw=pr&&direct(pr,'tcW')[0];if(tw){tw.setAttributeNS(W,'w:type','dxa');put(tw,w.slice(i,i+span).reduce((a,b)=>a+b,0));}i+=span;}}}
/** The box at the top of the client's schedule workbook: owner, village, survey, area. It sits over columns B to E of the rent table. */
function ownerBox(plan,v){const doc=plan.ownerDocument,grid=all(direct(plan,'tblGrid')[0],'gridCol').map(g=>Number(g.getAttributeNS(W,'w'))),T=grid.slice(1,5).reduce((a,b)=>a+b,0),cols=[.235,.235,.28].map(k=>Math.round(T*k));cols.push(T-cols[0]-cols[1]-cols[2]);
 const fill=all(plan,'shd')[0]?.getAttributeNS(W,'fill')||'B4C6E7';
 const cell=(w,bold,blue,span)=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span?`<w:gridSpan w:val="${span}"/>`:''}${blue?`<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`:''}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Times New Roman" w:hAnsi="Calibri" w:cs="Calibri"/>${bold?'<w:b/><w:bCs/>':''}<w:color w:val="000000"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve"></w:t></w:r></w:p></w:tc>`;
 const row=c=>`<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="290"/></w:trPr>${c}</w:tr>`,line=n=>`<w:${n} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`;
 const x=xml(`<w:body xmlns:w="${W}"><w:tbl><w:tblPr><w:tblW w:w="${T}" w:type="dxa"/><w:tblInd w:w="${grid[0]}" w:type="dxa"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(line).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="40" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map(c=>`<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${row(cell(cols[0],1,1)+cell(T-cols[0],1,1,3))}${row(cols.map((c,i)=>cell(c,i%2===0)).join('')).repeat(3)}</w:tbl><w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="0" w:line="160" w:lineRule="exact"/></w:pPr></w:p></w:body>`);
 all(x,'t').forEach((t,i)=>t.textContent=v[i]);for(const n of [...x.documentElement.children])plan.parentNode.insertBefore(doc.importNode(n,true),plan);}
/** Draft comments make Word shrink every printed page and add a comment list. The template keeps them; the deed does not. */
async function dropComments(zip,doc){
 for(const t of ['commentRangeStart','commentRangeEnd'])for(const x of all(doc,t))x.remove();
 for(const x of all(doc,'commentReference')){const r=x.parentNode;x.remove();if(r.localName==='r'&&![...r.children].some(c=>c.localName!=='rPr'))r.remove();}
 for(const n of Object.keys(zip.files))if(/^word\/(_rels\/)?(comments\w*|people)\.xml(\.rels)?$/.test(n))zip.remove(n);
 for(const [part,tag] of [['word/_rels/document.xml.rels','Relationship'],['[Content_Types].xml','Override']]){const f=zip.file(part);if(f)zip.file(part,(await f.async('string')).replace(new RegExp('<'+tag+'\\b[^>]*"/?(?:word/)?(?:comments\\w*|people)\\.xml"[^>]*/>','g'),''));}
}
/** Office stamp box at the top right of every page: office code, three empty boxes for handwriting, year.
 * It is a normal part of the header, so text always starts below it, even if someone prints with other margins.
 * STAMP_TOP keeps it clear of printers that place the page up to half an inch too high. */
const STAMP_TOP=820;
function stampBox(root,code,year){
 const cell=(w,t,span)=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span?`<w:gridSpan w:val="${span}"/>`:''}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr>${t?`<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:b/><w:color w:val="404040"/><w:sz w:val="26"/></w:rPr><w:t></w:t></w:r>`:''}</w:p></w:tc>`;
 const row=(h,c)=>`<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${h}" w:hRule="exact"/></w:trPr>${c}</w:tr>`,cols=[1480,820,1100],wide=3400;
 const line=(n,z)=>`<w:${n} w:val="single" w:sz="${z}" w:space="0" w:color="404040"/>`;
 const t=xml(`<w:tbl xmlns:w="${W}"><w:tblPr><w:tblW w:w="${wide}" w:type="dxa"/><w:jc w:val="right"/><w:tblBorders>${line('top',12)}${line('left',12)}${line('bottom',12)}${line('right',12)}${line('insideH',8)}${line('insideV',8)}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map(c=>`<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${row(320,cell(wide,1,3))}${row(580,cols.map(c=>cell(c)).join(''))}${row(320,cell(wide,1,3))}</w:tbl>`);
 const node=root.ownerDocument.importNode(t.documentElement,true),ts=all(node,'t');ts[0].textContent=code;ts[1].textContent=year;root.insertBefore(node,root.firstChild);
 // The empty header line below the box takes almost no height.
 for(const p of direct(root,'p'))if(!text(p).trim()&&!all(p,'drawing').length&&!all(p,'pict').length){const pr=props(p);direct(pr,'spacing').forEach(x=>x.remove());for(const t of all(p,'tab'))if(t.parentNode.localName==='r')t.remove();const s=root.ownerDocument.createElementNS(W,'w:spacing');for(const [k,v] of [['before','0'],['after','0'],['line','20'],['lineRule','exact']])s.setAttributeNS(W,'w:'+k,v);pr.insertBefore(s,[...pr.children].find(x=>['ind','contextualSpacing','mirrorIndents','suppressOverlap','jc','textDirection','textAlignment','textboxTightWrap','outlineLvl','divId','cnfStyle','rPr','sectPr','pPrChange'].includes(x.localName))||null);}}
/** Scale tables that are wider than the text, so nothing prints in the right margin. */
function fitTables(root,room){const at=(n,k)=>Number(n?.getAttributeNS(W,k))||0;
 for(const t of all(root,'tbl')){const grid=all(direct(t,'tblGrid')[0]||t,'gridCol'),wide=grid.reduce((s,g)=>s+at(g,'w'),0),pr=direct(t,'tblPr')[0],max=room-Math.max(0,at(pr&&direct(pr,'tblInd')[0],'w'));if(!wide||wide<=max)continue;
  const k=max/wide,scale=n=>n.setAttributeNS(W,'w:w',String(Math.floor(at(n,'w')*k)));grid.forEach(scale);
  for(const n of [...direct(pr,'tblW'),...all(t,'tcW')])if(n.getAttributeNS(W,'type')==='dxa')scale(n);}}
/** Line breaks after the last word only push text down: Word leaves a gap there and stretches the last justified line. */
function tidySpace(doc){
 for(const p of all(doc,'p')){const parts=all(p,'*').filter(n=>['t','br','cr','tab','drawing','pict','object','sym'].includes(n.localName)&&n.parentNode.localName==='r');
  if(!parts.some(n=>n.localName!=='br'&&n.localName!=='cr'&&(n.localName!=='t'||n.textContent.trim())))continue;
  for(let i=parts.length-1;i>=0;i--){const n=parts[i];if(n.localName==='t'&&!n.textContent.trim())continue;if(!/^(br|cr)$/.test(n.localName))break;const type=n.getAttributeNS(W,'type');
   if(type==='page'||type==='column'){const to=p.nextElementSibling;if(type==='column'||p.parentNode.localName!=='body'||to?.localName!=='p')break;rule(to,'pageBreakBefore');}n.remove();}}
 // Long clause text is justified throughout, like the clauses around it.
 const after=['textDirection','textAlignment','textboxTightWrap','outlineLvl','divId','cnfStyle','rPr','sectPr','pPrChange'];
 for(const p of direct(all(doc,'body')[0],'p')){if(text(p).trim().length<110||all(p,'r').some(r=>direct(r,'tab').length||direct(r,'br').length))continue;const pr=props(p);if(direct(pr,'jc').length)continue;
  const j=doc.createElementNS(W,'w:jc');j.setAttributeNS(W,'w:val','both');pr.insertBefore(j,[...pr.children].find(x=>after.includes(x.localName))||null);}
}
/** No clause may break across two pages; headings and short blocks stay with what follows. */
function paginate(doc){tidySpace(doc);
 const items=[...all(doc,'body')[0].children].map(n=>({n,p:n.localName==='p',s:n.localName==='p'?text(n).trim():''}));
 const blank=x=>x.p&&!x.s&&!all(x.n,'sectPr').length&&!all(x.n,'br').length&&!all(x.n,'drawing').length&&!all(x.n,'pict').length;
 const chain=(from,to)=>{for(let i=from;i<to;i++)if(items[i].p)rule(items[i].n,'keepNext');};
 const next=(re,from=0)=>items.findIndex((x,i)=>i>=from&&re.test(x.s));
 const block=(a,b,from=0)=>{const i=next(a,from),j=i<0?-1:next(b,i);if(j>i)chain(i,j);return j;};
 const pan=/^(Pan No|પાન નં)/;
 items.forEach((x,i)=>{if(!x.s)return;rule(x.n,'keepLines');
  const heading=x.s.length<90&&(/:\s*$/.test(x.s)&&!pan.test(x.s)||/[A-Z]{3}/.test(x.s)&&!/[a-z\u0A80-\u0AFF\d]/.test(x.s)||/^(SCHEDULE \d|પ્રથમ અનુસૂચિ|દ્વિતીય અનુસૂચિ|મિલકતનું વર્ણન|અવેજની વિગત|SIGN )/.test(x.s))||/^Note: -/.test(x.s);
  if(heading){let j=i+1;while(j<items.length-1&&blank(items[j]))j++;chain(i,j);}
  if(pan.test(x.s)){let j=i-1;while(j>0&&items[j].s&&i-j<4&&!pan.test(items[j].s)&&!/Hereinafter|અવસ્થ/.test(items[j].s))j--;chain(j+1,i);}});
 const schedule=next(/^SCHEDULE 1$/);block(/^Possession of land/,/^West\b/,Math.max(schedule,0));block(/ચતુરદીસા/,/^પશ્ચિમ/,Math.max(schedule,0));
 const sign=next(/SIGN\s*\(સહી\)/),company=next(/^M\/s\./,Math.max(sign,0));
 if(sign>=0)for(let i=sign;i<company;i++)if(/_{5,}/.test(items[i].s))chain(i,i+1);
 if(company>=0)block(/^M\/s\./,/_{5,}/,company);
 // Schedules start on a new page by rule, not by a run of empty lines.
 for(const re of [/^SCHEDULE 1$/,/^SCHEDULE 2$/]){const i=next(re);if(i<0)continue;rule(items[i].n,'pageBreakBefore');for(let j=i-1;j>0&&blank(items[j]);j--)items[j].n.remove();}
}
/** One number per farmer, and one fixed tab stop so long names cannot push the line down. */
function signaturePair(a,b){direct(props(b),'numPr').forEach(x=>x.remove());
 const nodes=all(a,'*'),line=nodes.findIndex(n=>n.localName==='t'&&n.textContent.includes('_____')),tabs=nodes.slice(0,line).filter(t=>t.localName==='tab'&&t.parentNode.localName==='r');if(!tabs.length)return;tabs.slice(0,-1).forEach(t=>t.remove());
 const set=direct(props(a),'tabs')[0];if(!set)return;const t=a.ownerDocument.createElementNS(W,'w:tab');t.setAttributeNS(W,'w:val','left');t.setAttributeNS(W,'w:pos','6480');set.append(t);}
const EN=[['Name',/^\s*(.*?)\s*Age\s*:/,'8'],['Age',/Age\s*:\s*(\S*?)\s*Years/,'9'],['Aadhaar name',/Aadhar Card\s*:\s*(.*)\)\s*Address/,'8.1'],['Address',/Address\s*:\s*(?:At\s*[–-]?\s*)?(.*?)\s*$/,'11'],['PAN',/^\s*Pan No\.\s*-?\s*(.*?)\s*$/,'12']];
const GU=[['નામ',/^\s*(.*?)\s*$/,'13'],['આધાર નામ',/મુજબ\s*:\s*-?\s*(.*)\)\s*ઉંમર/,'13.1'],['ઉંમર',/ઉંમર\s*:\s*(\S*?)\s*વર્ષ/,'14'],['સરનામું',/સરનામું\s*:\s*(.*?)\s*$/,'15'],['પાન',/પાન નં\.?\s*:\s*(.*?)\s*$/,'16']];

/** Merge and report. report.rows compares the Word file's present text with Excel. */
async function merge(buffer,d){
 const zip=await JSZip.loadAsync(buffer),doc=xml(await zip.file('word/document.xml').async('string'));
 const ps=all(doc,'p'),missing=[],rows=[],dynamic=new Set(),unknown=new Set();
 const get=k=>String(d.fields[k]??'').trim(),adv=num(d.advanceTotal);
 const receivers=d.owners.filter(o=>num(o.share)>0),payers=receivers.length?receivers:d.owners.slice(0,1);
 const date=(v,l)=>l==='gu'?gu(dateLabel(v,'gu-IN')):dateLabel(v,'en-IN');
 const value=k=>{
  if(k==='27')return amount(adv);if(k==='29')return gu(amount(adv));if(k==='28')return d.advanceWordsEn;if(k==='30')return d.advanceWordsGu;
  if(OWNER.has(k))return payers.map(o=>o.values[k]||'').join(', ');
  if(['42','43','44','45','46','47'].includes(k))return d.payments[0]?.[k]||'';
  if(k==='48')return gu(get('41'));return get(k);};
 const add=(where,label,before,after)=>rows.push({where,label,before:tidy(before),after:tidy(after)});
 const resolver=where=>(name,before)=>{const k=KEY.get(norm(name));if(k==='1')return '';if(!k){unknown.add(name);add(where,'«'+name+'»',before,'');return before;}const v=value(k);add(where,'«'+name+'»',before,v);return v;};
 const quiet=()=>'';
 // Paragraph text is read once and re-read only after a change; the deed has 1,200+ paragraphs.
 const cache=[],read=i=>cache[i]??=text(ps[i]);
 const find=(re,from=0,to=ps.length)=>{for(let i=from;i<to;i++)if(re.test(read(i)))return i;return -1;};
 const need=(i,what)=>{if(i<0)missing.push(what);return i>=0;};

 // 1. Locate farmer blocks before any text changes.
 const head=find(/આજરોજ/),hereEn=find(/Hereinafter referred to as the .LESSOR/),hereGu=find(/^\s*\(જેમને હવે પછી/);
 const blocks=[];
 if(need(head,'opening date line')&need(hereEn,'“Hereinafter referred to as the LESSOR” line')&need(hereGu,'“જેમને હવે પછી” line')){
  for(const [parts,a,b,re,back,pan,lang] of [[EN,head+1,hereEn,/As per Aadhar Card/,0,/Pan No/,'English'],[GU,hereEn+1,hereGu,/આધાર કાર્ડ મુજબ/,1,/પાન નં/,'ગુજરાતી']]){
   const list=[];for(let i=a;i<b;i++)if(re.test(text(ps[i]))){const e=find(pan,i,b);if(e>=0)list.push([i-back,e]);}
   if(need(list.length?0:-1,lang+' farmer block'))blocks.push({parts,list,lang});}
 }
 const inBlock=new Set();for(const b of blocks)for(let i=b.list[0][0];i<=b.list.at(-1)[1];i++)inBlock.add(i);
 const parse=(nodes,parts)=>{const out={};for(const [label,re,k] of parts){for(const n of nodes){const m=re.exec(text(n));if(m){out[k]=m[1];break;}}}return out;};
 for(const b of blocks){
  const [s,e]=b.list[0],anchor=ps[s],parent=anchor.parentNode,proto=ps.slice(s,e+1).map(p=>p.cloneNode(true));
  d.owners.forEach((o,n)=>{
   const old=b.list[n]?parse(ps.slice(b.list[n][0],b.list[n][1]+1),b.parts):{};
   const nodes=proto.map(p=>cleanClone(p.cloneNode(true)));nodes.forEach(p=>flatten(p,(_,before)=>before));
   for(const [label,re,k] of b.parts){const v=tidy(o.values[k]);const shown=k==='14'?gu(v):v;
    if(!nodes.some(p=>swap(p,re,shown)!==null))missing.push(`${b.lang} farmer ${label}`);add(`Farmer ${n+1} ${b.lang}`,label,old[k]||'',shown);}
   nodes.forEach(p=>parent.insertBefore(p,anchor));
   if(n<d.owners.length-1){const gap=ps[e+1]&&!text(ps[e+1]).trim()?cleanClone(ps[e+1].cloneNode(true)):doc.createElementNS(W,'w:p');parent.insertBefore(gap,anchor);}});
  for(let i=s;i<=b.list.at(-1)[1];i++){dynamic.add(i);ps[i].remove();}
 }
 // 2. Signature lines: keep the first pair as the pattern, repeat per farmer.
 const sign=find(/SIGN\s*\(સહી\)/),company=find(/^\s*M\/s\./,Math.max(sign,0));
 if(need(sign,'SIGN (સહી) line')&need(company,'company signature line')){
  const lines=[];for(let i=sign+1;i<company;i++)if(text(ps[i]).trim())lines.push(i);
  if(need(lines.length>1?0:-1,'farmer signature lines')){
   const anchor=ps[lines[0]],parent=anchor.parentNode,pair=[ps[lines[0]],ps[lines[1]]].map(p=>{const c=cleanClone(p.cloneNode(true));flatten(c,(_,b)=>b);return c;});
   signaturePair(...pair);
   d.owners.forEach((o,n)=>{const [a,b]=pair.map(p=>p.cloneNode(true));swap(a,/^\s*(.*?)\s*_{5,}/,tidy(o.values['8']));swap(b,/^\s*(.*?)\s*$/,tidy(o.values['13']));parent.insertBefore(a,anchor);parent.insertBefore(b,anchor);
    if(n<d.owners.length-1){const g=ps[lines[1]+1];if(g&&!text(g).trim())parent.insertBefore(cleanClone(g.cloneNode(true)),anchor);}});
   lines.forEach(i=>{dynamic.add(i);inBlock.add(i);ps[i].remove();});}
 }
 // 3. Every remaining merge field.
 const inTable=p=>{for(let n=p.parentNode;n;n=n.parentNode)if(n.localName==='tbl')return true;return false;};
 ps.forEach((p,i)=>{if(inBlock.has(i))return;if(inTable(p)){dynamic.add(i);flatten(p,quiet);return;}if(flatten(p,resolver('Paragraph '+(i+1)))){dynamic.add(i);cache[i]=undefined;}});
 // 4. Typed-in text that mail merge never updates.
 const fix=(what,re,v,from=0)=>{const i=find(re,from);if(!need(i,what))return;const old=swap(ps[i],re,v);cache[i]=undefined;dynamic.add(i);add('Typed text',what,old,v);return i;};
 fix('Deed date (English)',/entered on\s*(.*?)\s*at Village/,date(d.executionDate));
 fix('Deed date (Gujarati)',/આજરોજ\s*(.*?)\s*ના રોજ/,date(d.executionDate,'gu'));
 fix('Effective date (English)',/commence from\s*(.*?)\s*\(the .Effective Date/,date(d.effectiveDate));
 fix('Effective date (Gujarati)',/મુદત\s*(.*?)\s*\(.અસરકારક તારીખ/,date(d.effectiveDate,'gu'));
 fix('Witness date (English)',/to this DEED on the\s*(.*?)\s*first herein/,date(d.executionDate));
 fix('Witness date (Gujarati)',/ઉલ્લેખિત\s*(.*?)\s*ના રોજ આ ડીડ/,date(d.executionDate,'gu'));
 fix('Survey number (Gujarati recital)',/સર્વે નં\.?\s*(\S+(?:\s*પૈકી\s*\S+)?)\s+ની\s*હે/,get('25'));
 const area=fix('Survey number (Gujarati schedule)',/રેવન્યૂ સર્વે નં\.?\s*-?\s*([^,]*?)\s*,/,get('25'));
 fix('Khata number (Gujarati)',/જમીન ખાતા નં\.?\s*-?\s*([^,]*?)\s*,/,get('32'));
 for(const [w,k] of [['ઉત્તર','37'],['દક્ષિણ','38'],['પૂર્વ','39'],['પશ્ચિમ','40']])fix(w,new RegExp('^\\s*'+w+'\\s*:\\s*(.*?)\\s*$'),'સર્વે નંબર – '+get(k),area||0);
 fix('Lessor names (English)',/LAND OWNER NAME:\s*(.*?)\s*$/,d.owners.map(o=>tidy(o.values['8'])).join('; '));
 fix('Lessor names (Gujarati)',/જમીન માલીકનું નામ:\s*(.*?)\s*$/,d.owners.map(o=>tidy(o.values['13'])).join('; '));
 if(receivers.length>1){fix('Rent consent clause (English)',/(The lessors have given consent letter.*)$/,MANY_EN);fix('Rent consent clause (Gujarati)',/(ભાડેપટ્ટે આપનાર તમામ સંમતી.*)$/,MANY_GU);}
 // 5. Tables.
 const tables=all(doc,'tbl'),table=(re,what)=>{const t=tables.find(x=>re.test(text(x)));need(t?0:-1,what);return t;};
 const repeat=(row,items,fill)=>{items.forEach((x,i)=>{const r=cleanClone(row.cloneNode(true));fill(direct(r,'tc'),x,i);row.parentNode.insertBefore(r,row);});row.remove();};
 const rent=table(/Share of the Lease Rent/,'rent share table'),pay=table(/PAYMENT TABLE/,'payment table'),plan=table(/Rent per Acre/,'rent schedule table'),stamp=table(/Stamp Duty Calculation/,'stamp duty table');
 const both=o=>`${tidy(o.values['8'])} / ${tidy(o.values['13'])}`;
 if(rent){const rs=direct(rent,'tr');repeat(rs[1],payers,(c,o,i)=>{setCell(c[0],`${i+1}. / ${gu(i+1)}.`);setCell(c[1],both(o));setCell(c[2],o.share+' %');});rs.slice(2).forEach(r=>r.remove());}
 if(pay){const rs=direct(pay,'tr');repeat(rs[2],d.payments,(c,p)=>[d.owners[+p.owner]?both(d.owners[+p.owner]):'',get('41')+' ACRES',amount(num(p['42'])),num(p['43'])?amount(num(p['43'])):'-',p['44'],amount(num(p['45'])),p['46']].forEach((v,i)=>setCell(c[i],v)));rs.slice(3).forEach(r=>r.remove());paymentColumns(pay);}
 const s=scheduleFor(d);
 if(plan){let grand=false;for(const r of direct(plan,'tr')){const c=direct(r,'tc'),n=Number(text(c[0]).trim());
  if(Number.isInteger(n)&&n>=1&&n<=30&&c.length>=7){const x=s.rows[n-1];[Number(s.acres).toFixed(3),whole(x.rate),whole(x.gross),x.adjust?whole(x.adjust):'-',whole(x.net)].forEach((v,i)=>setCell(c[i+2],v));}
  else if(/Grand Total/.test(text(c[0]))){grand=true;[s.total,s.advance,s.total-s.advance].forEach((v,i)=>setCell(c[c.length-3+i],whole(v)));}}
  need(grand?0:-1,'Grand Total row');}
 if(stamp){const want=[[/^\s*Grand Total/,whole(s.total)],[/^\s*Divided by/,s.divisor.toFixed(2)],[/^\s*Average Rent/,whole(s.average)],[/^\s*More than 10/,'2'],[/Final Consideration Amount Rs/,whole(s.consideration)],[/^\s*Stamp Duty Amount/,whole(s.stamp)],[/^\s*Registration Fees/,whole(s.registration)],[/^\s*Final Payable Stamp/,whole(s.stampRounded)],[/^\s*Final Payable Reg/,whole(s.registrationRounded)]];
  for(const [re,v] of want){const r=direct(stamp,'tr').find(r=>direct(r,'tc').length>1&&re.test(text(direct(r,'tc')[0])));if(!need(r?0:-1,'stamp row '+re.source))continue;
   const c=direct(r,'tc').at(-1);setCell(c,v);const p=all(c,'p')[0],pr=props(p);direct(pr,'jc').forEach(x=>x.remove());const jc=doc.createElementNS(W,'w:jc');jc.setAttributeNS(W,'w:val','right');
   const later=[...pr.children].find(x=>['textDirection','textAlignment','textboxTightWrap','outlineLvl','divId','cnfStyle','rPr','sectPr','pPrChange'].includes(x.localName));pr.insertBefore(jc,later||null);
   if(/Registration/.test(re.source))swap(direct(r,'tc')[0],/(\d+) Pages/,String(d.pages));}}
 for(const t of [rent,pay,plan,stamp])if(t)keepTogether(t);
 // 6. Footers: English line, then Gujarati line, in each property cell.
 const size=all(doc,'pgSz').at(-1),edge=all(doc,'pgMar').at(-1),room=['left','right','gutter'].reduce((s,k)=>s-(Number(edge.getAttributeNS(W,k))||0),Number(size.getAttributeNS(W,'w')));
 fitTables(doc,room);await dropComments(zip,doc);
 if(plan&&!tables.some(t=>/Owner Name/i.test(text(t)))){const h=LeaseCore.areaParts(d.fields['17']),v=['Owner Name',payers.map(o=>tidy(o.values['8.1']||o.values['8']||'')).join(', '),'Village',get('19'),'Survey No.',get('18'),'Taluka',get('20'),'Area Sq. Mtr.',h?String(Number(h[0])*10000+Number(h[1])*100+Number(h[2])):'','District',get('21'),'Acres',String(s.acres)];
  // Keep one empty line between the rent table and the stamp duty table; more would end up at the top of a page.
  for(let n=plan.nextElementSibling,k=0;n&&n.localName==='p'&&!text(n).trim()&&!all(n,'drawing').length&&!all(n,'sectPr').length;){const next=n.nextElementSibling;if(k++)n.remove();n=next;}
  ownerBox(plan,v);for(let i=0;i<v.length;i+=2)add('Schedule box',v[i],'',v[i+1]);}
 const xs=n=>new XMLSerializer().serializeToString(n);let footer=false,stamped=0;const feet=[];
 for(const name of Object.keys(zip.files).filter(n=>/^word\/(footer|header)\d*\.xml$/.test(n))){
  const f=xml(await zip.file(name).async('string')),fp=all(f,'p');const at=fp.findIndex(p=>/^\s*ભાડાપટ્ટાનો કરાર/.test(text(p)));
  const start=at<0?-1:at+1;if(start>=0){footer=true;[['Village','19','24'],['Survey','18','25'],['Khata','31','32'],['Area','17','26'],['Acre','41','48']].forEach(([label,e,g],i)=>{const p=fp[start+i];if(!p)return need(-1,'footer '+label);
   const old=text(p);flatten(p,(_,b)=>b);const parts=[[],[]];let side=0;for(const n of p.getElementsByTagName("*")){if(n.localName==='br')side=1;else if(n.localName==='t')parts[side].push(n);}
   const vals=[value(e),value(g)];if(!parts[0].length||!parts[1].length)return need(-1,'footer '+label);
   vals.forEach((v,j)=>parts[j].forEach((t,x)=>{t.textContent=x?'':v;t.setAttribute('xml:space','preserve');}));add('Footer',label,old,vals.join(' '));});}
  fp.forEach(p=>flatten(p,resolver('Footer')));fitTables(f,room);if(d.stamp&&/header\d*\.xml$/.test(name)){stampBox(f.documentElement,d.stamp,String(d.executionDate||'').slice(0,4));stamped++;}feet.push(f);zip.file(name,xs(f));}
 need(footer?0:-1,'footer property table');if(d.stamp){need(stamped?0:-1,'page header for the office stamp box');for(const m of all(doc,'pgMar'))m.setAttributeNS(W,'w:header',String(STAMP_TOP));}
 if(d.editsFor==='mail')for(const [i,v] of Object.entries(d.edits))if(ps[+i]&&!dynamic.has(+i))setText(ps[+i],v);
 // Comment markers whose partner was inside a removed block would be invalid.
 const ids=t=>new Set(all(doc,t).map(x=>x.getAttributeNS(W,'id')));
 for(const [a,b] of [['commentRangeStart','commentRangeEnd'],['commentRangeEnd','commentRangeStart'],['bookmarkStart','bookmarkEnd'],['bookmarkEnd','bookmarkStart']]){const keep=ids(b);for(const x of all(doc,a))if(!keep.has(x.getAttributeNS(W,'id')))x.remove();}
 for(const t of all(doc,'t'))if(t.textContent.includes('\n')){const parts=t.textContent.split(/\s*\n\s*/);t.textContent=parts.shift();let a=t;for(const x of parts){const br=doc.createElementNS(W,'w:br'),n=doc.createElementNS(W,'w:t');n.textContent=x;n.setAttribute('xml:space','preserve');a.after(br);br.after(n);a=n;}}
 // The finished deed must not ask Word to reopen the old Excel data source.
 const set=zip.file('word/settings.xml');if(set)zip.file('word/settings.xml',(await set.async('string')).replace(/<w:mailMerge>.*?<\/w:mailMerge>/s,''));
 const rel=zip.file('word/_rels/settings.xml.rels');if(rel)zip.file('word/_rels/settings.xml.rels',(await rel.async('string')).replace(/<Relationship\b[^>]*mailMergeSource[^>]*\/>/g,''));
 if(d.removeHighlight)for(const h of all(doc,'highlight'))h.remove();
 paginate(doc);
 // 7. Verify the finished document, not the intention.
 const problems=[],full=all(doc,'p').map(text).join('\n')+'\n'+feet.map(text).join('\n');
 if(isMail(doc)||feet.some(isMail))problems.push('Some merge fields were not filled.');
 for(const u of unknown)problems.push(`Word field «${u}» has no matching Excel column; its old text was kept.`);
 d.owners.forEach((o,i)=>{for(const k of ['8','12','13'])if(o.values[k]&&!full.includes(tidy(o.values[k])))problems.push(`Farmer ${i+1}: ${o.values[k]} is not in the finished deed.`);});
 const current=new Set(Object.values(d.fields).concat(d.owners.flatMap(o=>Object.values(o.values))).map(tidy));
 const stale=new Set(rows.filter(r=>/^(Name|નામ|PAN|પાન|Survey number|Khata number|«(NAME|Name_in_Guj|Pan_No_|H_Ra_|હેઆરે)»)/.test(r.label)&&r.before.length>2&&r.before!==r.after&&!current.has(r.before)&&!current.has(r.before.replace(/પ/g,'૫'))).map(r=>r.before));
 for(const v of stale){const re=new RegExp('(?<![\\p{L}\\p{M}\\p{N}])'+v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{M}\\p{N}])','u');if(re.test(full))problems.push(`Old text “${v}” is still in the deed. Search for it in the clause review.`);}
 zip.file('word/document.xml',xs(doc));
 return {zip,missing:[...new Set(missing)],rows,problems,dynamic,blob:()=>zip.generateAsync({type:'blob',compression:'DEFLATE'})};
}
window.LeaseMail={merge,isMail};
})();
