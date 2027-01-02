/* NFA workbook test. Usage: node tests/nfa.cjs <workbook> <survey> <folder for the results> */
const {JSDOM}=require('jsdom'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),w=new JSDOM('',{runScripts:'outside-only'}).window;require('./fast-dom.cjs')(w);w.JSZip=require('../../lease-deed/jszip.min.js');for(const f of ['core.js','nfa.js'])w.eval(fs.readFileSync(root+'/'+f,'utf8'));
const C=w.LeaseCore,[,,book,survey,out]=process.argv;
(async()=>{const b=fs.readFileSync(book),sheets=await C.readWorkbook(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)),find=n=>{for(const s of sheets)for(const [k,g] of C.groupRecords(s))if(k.endsWith('/ '+n))return C.createDraft(g);};
 const save=async(name,d)=>{const r=await w.LeaseNfa.build(d),s=C.scheduleFor(d);fs.writeFileSync(path.join(out,name+'.xlsx'),r.data);return {...r,s};};
 const d=find(survey);d.owners.forEach((o,i)=>o.share=i?'0':'100');const a=await save('one',d);assert.equal(a.name,survey+' NFA Sheet');assert.equal(a.assumed,false);assert.equal(a.shares,true);
 const z=await w.JSZip.loadAsync(a.data),two=await z.file('xl/worksheets/sheet2.xml').async('string');assert(two.includes('<f>SUM(E8:E37)</f>')&&two.includes('ROUNDUP(G48,-1)'));
 // Corrections, two rent receivers, a survey number that is not a plain number, and no advance yet.
 const p=structuredClone(d);p.owners.forEach((o,i)=>o.share=i===0?'60':i===1?'40':'0');p.fields['18']="457/P1 O'x";p.plan={1:{adjust:'200000'},2:{adjust:'200000'},4:{rate:'60000'}};const q=await save('two',p);assert.equal(q.name,"457-P1 O'x NFA Sheet");
 const n=structuredClone(d);n.advanceTotal='';assert.equal((await save('none',n)).assumed,true);
 const u=structuredClone(d);u.owners.forEach(o=>o.share='');assert.equal((await w.LeaseNfa.build(u)).shares,false);
 const bad=structuredClone(d);bad.fields['41']='';await assert.rejects(w.LeaseNfa.build(bad),/no acres/);
 console.log('PASS nfa',survey);})().catch(e=>{console.error(e);process.exitCode=1;});
