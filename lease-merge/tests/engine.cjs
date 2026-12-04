/* Run with jsdom installed and private input paths supplied as arguments.
 * No workbook rows, personal template contents or generated fixtures enter git. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom'),{webcrypto}=require('node:crypto');
const base=path.resolve(__dirname,'..');
const dom=new JSDOM('',{runScripts:'outside-only',url:'https://example.test'}),w=dom.window;
w.JSZip=require('../../lease-deed/jszip.min.js');Object.defineProperty(w,'crypto',{value:webcrypto});
w.eval(fs.readFileSync(path.join(base,'core.js'),'utf8'));
const C=w.LeaseCore,buffer=p=>{const b=fs.readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
(async()=>{
 const sheets=await C.readWorkbook(buffer(process.argv[2]));assert.equal(sheets.length,3);
 const groups=C.groupRecords(sheets[0]),group=groups.get('Bhavanipar / 604');assert.equal(group.length,3);
 const original=C.createDraft(group);assert.equal(original.payments.length,1,'Merged payment must not triple');assert.equal(original.owners.length,3);
 const d=C.createDraft(group);d.executionDate='2026-12-04';d.effectiveDate='2026-11-16';d.advanceTotal='239800';d.advanceWordsEn='Two Lakh Thirty Nine Thousand Eight Hundred';d.advanceWordsGu='બે લાખ ઓગણચાલીસ હજાર આઠસો';d.confirmed=true;d.fields['26']='૦.૮૮.૦૭';
 d.owners.forEach((o,i)=>{o.values['8']='TEST OWNER '+i;o.values['8.1']='AADHAAR TEST '+i;o.values['13']='ટેસ્ટ માલિક '+i;o.values['13.1']='આધાર ટેસ્ટ '+i;o.values['9']='40';o.values['14']='૪૦';o.values['12']=o.values['16']='ABCDE1234F';o.values['11']='TEST ADDRESS';o.values['15']='ટેસ્ટ સરનામું';o.share=i?'0':'100';});
 d.payments=[{owner:'0','42':'239800','43':'0','44':'TEST-UTR','45':'239800','46':'TEST BANK','47':''}];
 assert.equal(C.validate(d).length,0,C.validate(d).join('\n'));
 const wrongArea=structuredClone(d);wrongArea.fields['26']='૦.૮૮.૦૩';assert(C.validate(wrongArea).some(x=>x.includes('H.Are.Sq.m differ')));
 const unassigned=structuredClone(d);unassigned.payments[0].owner='';assert(C.validate(unassigned).some(x=>x.includes('select a recipient')));
 const bad=structuredClone(d);bad.payments[0]['45']='200000';assert(C.validate(bad).some(x=>x.includes('gross − TDS')));
 const calc=C.schedule(1,110000,90);assert.equal(calc.rows.length,30);assert.equal(calc.rows[0].net,0);assert.equal(calc.rows[1].net,0);assert.equal(calc.average,calc.total/(359/12));assert.equal(calc.stampRounded%10,0);
 const map=JSON.parse(fs.readFileSync(path.join(base,'template-map.json')));const template=buffer(process.argv[3]);
 await assert.rejects(()=>C.readTemplate(new Uint8Array([1,2,3]).buffer,map));
 const result=await C.mergeDocx(template,map,d),output=Buffer.from(await result.arrayBuffer());
 fs.writeFileSync(process.argv[4]||'/tmp/test-lease.docx',output);
 const before=await w.JSZip.loadAsync(template),after=await w.JSZip.loadAsync(output);
 for(const name of Object.keys(before.files)){if(['word/document.xml','word/footer1.xml'].includes(name)||before.files[name].dir)continue;assert.deepEqual(await before.file(name).async('uint8array'),await after.file(name).async('uint8array'),name+' must remain byte identical');}
 const doc=new w.DOMParser().parseFromString(await after.file('word/document.xml').async('string'),'application/xml');assert.equal(C.all(doc,'parsererror').length,0);
 const paras=C.all(doc,'p'),full=paras.map(C.text).join('\n');for(let i=0;i<3;i++){assert(full.includes('AADHAAR TEST '+i));assert(full.includes('ટેસ્ટ માલિક '+i));assert(full.includes(`${i+1}. TEST OWNER ${i}`));}
 assert(!full.includes('Survey No.18'));assert(!full.includes('INR.27'));assert(!full.includes('Land A/C No.31'));assert(!full.includes('2.180000000000'));assert(full.includes('4 December 2026'));assert(full.includes('16 November 2026'));assert(!full.includes('October 2026 (the October'));
 const footer=new w.DOMParser().parseFromString(await after.file('word/footer1.xml').async('string'),'application/xml');assert(C.text(footer).includes('Bhavanipar'));assert(!C.text(footer).includes('2461825'));
 const tables=C.all(doc,'tbl');assert.equal(tables[0].getElementsByTagNameNS('*','tr').length,2);assert.equal(tables[1].getElementsByTagNameNS('*','tr').length,3);
 const psBefore=C.all((await C.readTemplate(template,map)).doc,'p');const clause=C.text(psBefore[247]);assert(full.includes(clause),'Unchanged renewal clause must survive');
 const special=C.text(psBefore[826]);assert(special.includes('Ta.20'));assert(!full.includes('Ta.20'),'Non-highlighted taluka placeholder must be filled');
 console.log('PASS: three worksheets, merged co-owners/payment deduplication, validations, 359-month schedule, three-owner DOCX, dates, source ZIP preservation.');
})().catch(e=>{console.error(e);process.exitCode=1});
