/* Page test. Usage: node tests/mail-ui.cjs <workbook> <mail-merge.docx> <schedule.xlsx> (survey 457) */
const {JSDOM}=require('jsdom'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),dom=new JSDOM(fs.readFileSync(root+'/index.html','utf8'),{runScripts:'outside-only',url:'https://example.test'}),w=dom.window,$=id=>w.document.getElementById(id);
require('./fast-dom.cjs')(w);w.JSZip=require('../../lease-deed/jszip.min.js');for(const f of ['core.js','mail.js','app.js'])w.eval(fs.readFileSync(root+'/'+f,'utf8'));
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
 console.log('PASS page:',$('mergeReport').querySelectorAll('tr').length-1,'rows;',[...$('mergeReport').querySelectorAll('.notice')].map(x=>x.textContent).join(' / '));
})().catch(e=>{console.error(e);process.exitCode=1});
