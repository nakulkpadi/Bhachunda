/* Page test. Usage: node tests/mail-ui.cjs <workbook> <mail-merge.docx> <schedule.xlsx> (survey 457) */
const {JSDOM}=require('jsdom'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),dom=new JSDOM(fs.readFileSync(root+'/index.html','utf8'),{runScripts:'outside-only',url:'https://example.test'}),w=dom.window,$=id=>w.document.getElementById(id);
require('./fast-dom.cjs')(w);w.JSZip=require('../../lease-deed/jszip.min.js');for(const f of ['core.js','mail.js','nfa.js','app.js'])w.eval(fs.readFileSync(root+'/'+f,'utf8'));
const file=p=>{const b=fs.readFileSync(p);return {name:path.basename(p),size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};};
const set=(label,v)=>{const l=[...w.document.querySelectorAll('label')].find(x=>x.textContent.startsWith(label));const el=l.querySelector('input,select');el.value=v;el.dispatchEvent(new w.Event('input'));};
(async()=>{const [,,book,word,plan]=process.argv;
 await $('excel').onchange({target:{files:[file(book)]}});$('survey').value='Bhavanipar / 457';$('survey').onchange();
 await $('template').onchange({target:{files:[file(plan)]}});assert($('fileStatus').textContent.includes('not accepted'));
 $('validate').click();assert($('issues').textContent.includes('Word file not accepted'));
 await $('template').onchange({target:{files:[file(word)]}});assert($('fileStatus').textContent.includes('accepted: Mail merge'),$('fileStatus').textContent);
 await $('schedule').onchange({target:{files:[file(plan)]}});assert($('scheduleStatus').textContent.includes('used for this deed'));assert($('calculation').textContent.includes('28,300'));
 set('Execution date','2027-01-01');set('Effective date','2027-01-01');
 w.document.querySelectorAll('.owner').forEach((o,i)=>{const el=[...o.querySelectorAll('label')].at(-1).querySelector('input');el.value=i?'0':'100';el.dispatchEvent(new w.Event('input'));});
 $('confirmed').checked=true;$('confirmed').onchange({target:$('confirmed')});
 $('validate').click();assert.equal($('issues').textContent,'All required checks passed.');
 // A real difference must still be caught, and one click must repair it.
 set('હે.આરે.','૧-૭૩-૪૨');$('validate').click();assert($('issues').textContent.includes('H.Are.Sq.m differ'));[...$('issues').querySelectorAll('button')].find(b=>b.textContent==='Use 1.53.42').click();assert(!$('issues').textContent.includes('differ'));
 const pan=[...w.document.querySelectorAll('.owner')[1].querySelectorAll('label')].find(l=>/· 12$/.test(l.firstChild.textContent)).querySelector('input').value;assert(pan.length===10);
 await $('checkMerge').onclick();const t=$('mergeReport').textContent;assert(t.includes('will be corrected')&&t.includes(pan),t.slice(0,300));
 // The downloaded Word file carries the office stamp box in its headers and the owner box above the rent table.
 let out;w.URL.createObjectURL=b=>{out=b;return '#';};w.URL.revokeObjectURL=()=>{};$('confirmed').checked=true;$('confirmed').onchange({target:$('confirmed')});
 await $('word').onclick();assert(out,$('status').textContent+' '+$('issues').textContent);const zip=await w.JSZip.loadAsync(out.arrayBuffer?await out.arrayBuffer():out),heads=Object.keys(zip.files).filter(n=>/header\d*\.xml$/.test(n));
 assert(heads.length);for(const h of heads){const s=await zip.file(h).async('string');assert(s.includes('>NLY<')&&s.includes('>2027<'),h);}
 assert((await zip.file('word/document.xml').async('string')).includes('Owner Name'));if(process.argv[5])fs.writeFileSync(process.argv[5],await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
 // Excel export: named after the survey number, with the uploaded schedule's figures.
 let saved;const make=w.document.createElement.bind(w.document);w.document.createElement=t=>{const e=make(t);if(t==='a')e.click=()=>saved=e.download;return e;};out=null;w.Blob=Blob;await $('nfa').onclick();assert.equal(saved,'457 NFA Sheet.xlsx');assert($('nfaStatus').textContent.startsWith('Downloaded')&&!$('nfaStatus').textContent.includes('Check the farmers'));
 const book2=await w.JSZip.loadAsync(out.arrayBuffer?await out.arrayBuffer():out),wb=await book2.file('xl/workbook.xml').async('string');assert(wb.includes('name="NFA details"')&&wb.includes('name="457"'));assert((await book2.file('xl/worksheets/sheet2.xml').async('string')).includes('<v>28300</v>'));if(process.argv[6])fs.writeFileSync(process.argv[6],await book2.generateAsync({type:'nodebuffer'}));
 console.log('PASS page:',$('mergeReport').querySelectorAll('tr').length-1,'rows;',[...$('mergeReport').querySelectorAll('.notice')].map(x=>x.textContent).join(' / '));
})().catch(e=>{console.error(e);process.exitCode=1});
