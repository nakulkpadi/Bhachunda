/* Mail-merge engine test. Usage: node tests/mail.cjs merge <workbook> <mail-merge.docx> <survey> <out.docx>
 *                                node tests/mail.cjs data  <workbook> <schedule.xlsx>
 *                                node tests/mail.cjs two   <workbook> <mail-merge.docx> <survey>
 * The modes are independent; run them at the same time.
 * Private inputs and generated output must never enter git. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom'),{webcrypto}=require('node:crypto');
const base=path.resolve(__dirname,'..'),dom=new JSDOM('',{runScripts:'outside-only',url:'https://example.test'}),w=dom.window;
require('./fast-dom.cjs')(w);w.JSZip=require('../../lease-deed/jszip.min.js');Object.defineProperty(w,'crypto',{value:webcrypto});
for(const f of ['core.js','mail.js'])w.eval(fs.readFileSync(path.join(base,f),'utf8'));
const C=w.LeaseCore,M=w.LeaseMail,buffer=p=>{const b=fs.readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
const [,,mode,book,file,survey,out]=process.argv;
(async()=>{const sheet=(await C.readWorkbook(buffer(book)))[0],groups=C.groupRecords(sheet);
 if(mode==='data'){
  const d=C.createDraft(groups.get('Bhavanipar / 457'));assert.equal(d.fields['17'],'1.53.42');assert.equal(d.fields['26'],'૧-૫૩-૪૨');assert.equal(d.fields['25'],'૪૫૭');assert.equal(C.mismatches(d).length,0);assert.equal(d.payments[0]['43'],'0');
  const [x]=await C.readSchedules(buffer(file)),s=C.scheduleFor(d);assert.equal(x.survey,'457');assert.equal(x.pages,90);
  for(const k of ['total','average','consideration','stamp','registration','stampRounded','registrationRounded'])assert(Math.abs(x[k]-s[k])<.01,k+` Excel ${x[k]} page ${s[k]}`);
  x.rows.forEach((r,i)=>{for(const k of ['rate','gross','adjust','net'])assert(Math.abs(r[k]-s.rows[i][k])<.01,`year ${i+1} ${k}`);});
  console.log('PASS data: formula equals schedule Excel; stamp',s.stampRounded,'reg',s.registrationRounded);
  d.plan={1:{adjust:'200000'},4:{rate:'60000'}};const q=C.scheduleFor(d);assert.deepEqual([...q.rows.slice(0,3).map(r=>r.adjust)],[200000,208450,8450]);assert.equal(q.rows[5].rate,60000);assert(Math.abs(q.rows[6].rate-63000)<.01);assert.equal(q.remaining,0);
  d.plan={1:{adjust:'300000'}};assert(C.validate(d).some(m=>/^Schedule year 1/.test(m)));d.plan={};
  const stamps={};for(const [k,g] of groups){const e=C.createDraft(g);const m=C.mismatches(e);if(m.length)console.log(' ',k,m.map(q=>q.message).join(' | '));const z=C.warnings(e);if(z.length)console.log('  warn',k,z.join(' | '));const v=C.scheduleFor(e).stampRounded;stamps[v]=(stamps[v]||0)+1;}
  console.log(groups.size,'surveys; stamp duty amounts:',JSON.stringify(stamps));return;}
 const d=C.createDraft(groups.get('Bhavanipar / '+survey));d.executionDate='2027-01-04';d.effectiveDate='2027-01-05';d.confirmed=true;d.stamp='NLY';d.owners.forEach((o,i)=>o.share=i?'0':'100');
 console.log('validate:',C.validate(d));
 if(mode==='two'){d.owners[0].share='50';d.owners[1].share='50';const t=C.all(C.xml(await (await M.merge(buffer(file),d)).zip.file('word/document.xml').async('string')),'p').map(C.text).join('\n');assert(t.includes('respective percentage shares')&&t.includes('ટકાવારી મુજબ')&&!t.includes('have given consent letter'));console.log('PASS two rent receivers');return;}
 console.time('merge');const r=await M.merge(buffer(file),d);console.timeEnd('merge');assert.deepEqual([...r.missing],[]);console.log('problems:',[...r.problems]);
 for(const x of r.rows)if(x.before!==x.after)console.log(` ${x.where} | ${x.label} | ${x.before.slice(0,50)} => ${x.after.slice(0,50)}`);
 const buf=Buffer.from(await (await r.zip.generateAsync({type:'uint8array'})));fs.writeFileSync(out,buf);
 const z=await w.JSZip.loadAsync(buf),doc=C.xml(await z.file('word/document.xml').async('string')),full=C.all(doc,'p').map(C.text).join('\n');
 assert(!M.isMail(doc));assert(!(await z.file('word/settings.xml').async('string')).includes('mailMerge'));
 for(const o of d.owners)for(const k of ['8','8.1','12','13','13.1'])assert(full.includes(o.values[k].replace(/\s+/g,' ').trim()),k);
 assert.equal((full.match(/Pan No\./g)||[]).length,d.owners.length);assert.equal((full.match(/પાન નં/g)||[]).length,d.owners.length);
 assert(full.includes(d.fields['17'])&&full.includes(d.fields['26']));assert(full.includes('4 January 2027')&&full.includes('commence from 5 January 2027'));assert(full.includes(C.scheduleFor(d).stampRounded.toLocaleString('en-IN')));
 assert(!Object.keys(z.files).some(n=>/comments|people/.test(n)));for(const n of ['word/_rels/document.xml.rels','[Content_Types].xml'])assert(!/comments|people/.test(await z.file(n).async('string')),n);assert(!C.all(doc,'commentReference').length);
 for(const t of C.all(doc,'tbl'))assert(C.all(t,'gridCol').reduce((s,g)=>s+Number(g.getAttribute('w:w')),0)<=9405,'table must stay inside the right margin');
 const box=C.all(doc,'tbl').find(t=>/Owner Name/.test(C.text(t)));assert.deepEqual([...C.all(box,'tc')].map(C.text).filter((_,i)=>i%2),[d.owners[0].values['8.1'].trim(),d.fields['19'],d.fields['18'],d.fields['20'],String(d.fields['17'].split('.').reduce((s,x,i)=>s+x*[10000,100,1][i],0)),d.fields['21'],String(C.scheduleFor(d).acres)],'owner box above the rent table');assert.equal(box.nextElementSibling.nextElementSibling.localName,'tbl');
 const head=C.xml(await z.file('word/header1.xml').async('string')),cells=C.all(head,'tc').map(C.text);assert.deepEqual([...cells],['NLY','','','','2027'],'stamp box on every page');
 assert([...C.all(doc,'p')].every(p=>{const n=[...C.all(p,'*')].filter(x=>x.localName==='br'||x.localName==='t'&&x.textContent.trim());return !n.some(x=>x.localName==='t')||n.at(-1).localName!=='br';}),'no line breaks after the last word'); const body=[...C.all(doc,'body')[0].children].filter(n=>n.localName==='p'&&C.text(n).trim());assert(body.every(p=>C.all(p,'keepLines').length===1),'every clause must stay on one page');assert.equal(C.all(doc,'pageBreakBefore').length,3);
 console.log('PASS merge',survey);
})().catch(e=>{console.error(e);process.exitCode=1});
