'use strict';
/** NFA workbook: an "NFA details" sheet and one payment schedule sheet named after the survey number.
 * Same layout and live formulas as the client's schedule workbook, so it can be corrected in Excel. */
(()=>{
const C=window.LeaseCore,BLUE='83CCEB',HEAD='44B3E1',YELLOW='FFFF00',PINK='E6B8B7';
const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const INT='#,##0',DASH='_ * #,##0_ ;_ * -#,##0_ ;_ * "-"??_ ;_ @_ ',DASH2='_ * #,##0.00_ ;_ * -#,##0.00_ ;_ * "-"??_ ;_ @_ ';
const col=n=>String.fromCharCode(64+n),tidy=s=>String(s||'').replace(/\s+/g,' ').trim();

/** Collects the cell styles that are really used. */
function styles(){const fonts=['<font><sz val="11"/><name val="Calibri"/></font>'],fills=['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>'],nums=[],xfs=['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
 const at=(list,x)=>{let i=list.indexOf(x);if(i<0)i=list.push(x)-1;return i;};
 return {id({font='Aptos Narrow',bold,fill,format,align='center',wrap}={}){
   const f=at(fonts,`<font>${bold?'<b/>':''}<sz val="10"/><name val="${font}"/></font>`),l=fill?at(fills,`<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/><bgColor indexed="64"/></patternFill></fill>`):0,n=format?164+at(nums,format):0;
   return at(xfs,`<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center"${wrap?' wrapText="1"':''}/></xf>`);},
  xml(){const side=['left','right','top','bottom'].map(s=>`<${s} style="thin"><color indexed="64"/></${s}>`).join('');
   return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${nums.length?`<numFmts count="${nums.length}">${nums.map((n,i)=>`<numFmt numFmtId="${164+i}" formatCode="${esc(n)}"/>`).join('')}</numFmts>`:''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${side}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;}};}

/** One worksheet. Cells hold text, a number, or {f:formula,v:its value now}. */
function sheet(st,{widths,landscape}){const cells=new Map(),heights={},merges=[];
 const set=(c,r,value,style)=>cells.set(r*100+c,{c,r,value,s:st.id(style)});
 return {set,height(r,h){heights[r]=h;},
  merge(c1,r1,c2,r2,value,style){for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++)set(c,r,r===r1&&c===c1?value:null,style);if(c1!==c2||r1!==r2)merges.push(`${col(c1)}${r1}:${col(c2)}${r2}`);},
  xml(){const rows=new Map();for(const k of [...cells.keys()].sort((a,b)=>a-b)){const x=cells.get(k);if(!rows.has(x.r))rows.set(x.r,[]);rows.get(x.r).push(x);}
   const cell=({c,r,value:v,s})=>{const a=`r="${col(c)}${r}" s="${s}"`;if(v===null||v===undefined||v==='')return `<c ${a}/>`;if(typeof v==='object')return `<c ${a}><f>${esc(v.f)}</f><v>${v.v}</v></c>`;return typeof v==='number'?`<c ${a}><v>${v}</v></c>`:`<c ${a} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;};
   return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${[...rows].map(([r,x])=>`<row r="${r}"${heights[r]?` ht="${heights[r]}" customHeight="1"`:''}>${x.map(cell).join('')}</row>`).join('')}</sheetData>${merges.length?`<mergeCells count="${merges.length}">${merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:''}<printOptions horizontalCentered="1"/><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${landscape?'landscape':'portrait'}" fitToWidth="1" fitToHeight="1"/></worksheet>`;}};}

const sheetName=s=>tidy(s).replace(/[\[\]:*?/\\]/g,'-').replace(/^'+|'+$/g,'').slice(0,31)||'Survey';
/** Before the cheque is entered, the advance is the first two years' rent, as in the client's NFA files. */
function input(d){let assumed=false;const own=Object.values(d.plan||{}).some(x=>x.adjust!==undefined&&x.adjust!=='');
 if(!d.schedule&&!own&&!C.num(d.advanceTotal)){assumed=true;const two=C.scheduleFor({...d,advanceTotal:'0'}).rows.slice(0,2).reduce((a,r)=>a+r.gross,0);d={...d,advanceTotal:String(two)};}
 return {d,s:C.scheduleFor(d),assumed};}
const near=(a,b)=>Math.abs(a-b)<.005;

function scheduleSheet(st,d,s,farmers){const w=sheet(st,{widths:[10.7,11.7,10.7,14.7,14.7,17,14.7]}),f=d.fields,area=C.areaParts(f['17']),b={bold:true},h={bold:true,fill:BLUE,wrap:true},survey=tidy(f['18']);
 w.set(2,2,'Owner Name',h);w.merge(3,2,5,2,farmers.map(o=>o.name).join(', '),h);if(farmers.length>1)w.height(2,15*Math.ceil(farmers.map(o=>o.name).join(', ').length/38));
 [['Village',tidy(f['19']),'Survey No.',/^\d+$/.test(survey)?+survey:survey],['Taluka',tidy(f['20']),'Area Sq. Mtr.',area?+area[0]*10000+ +area[1]*100+ +area[2]:''],['District',tidy(f['21']),'Acres',s.acres]].forEach((x,i)=>x.forEach((v,j)=>w.set(j+2,i+3,v,j%2?{}:b)));
 ['Sr. No.','Year','Area in Acre','Rent per Acre','Rent Per Year','Advance Rent paid and Recovery from every Year Rent','Total Rent'].forEach((t,i)=>w.set(i+1,7,t,h));w.height(7,45);
 const plan=d.plan||{};
 s.rows.forEach((r,i)=>{const n=i+8,y=i+1,step=i>0&&i%3===0,p=s.rows[i-1],typed=plan[y]?.rate!==undefined&&plan[y].rate!=='';
  w.set(1,n,y,{});w.set(2,n,y===30?'11 Month':'Year '+y,step?{fill:YELLOW}:{});w.set(3,n,{f:i?`C${n-1}`:'E5',v:s.acres},{format:'0.000'});
  const follows=i&&!typed&&near(r.rate,p.rate*(step?1.05:1));
  w.set(4,n,follows?{f:`D${n-1}${step?'*1.05':''}`,v:r.rate}:r.rate,{bold:step||i===0,format:INT,align:'right'});
  w.set(5,n,{f:`C${n}*D${n}${y===30?'*11/12':''}`,v:r.gross},{format:INT,align:'right'});
  w.set(6,n,r.adjust&&near(r.adjust,r.gross)?{f:`E${n}`,v:r.gross}:r.adjust,{format:DASH});
  w.set(7,n,{f:`E${n}-F${n}`,v:r.net},{format:DASH});});
 const sum=(c,v)=>({f:`SUM(${c}8:${c}37)`,v}),adv=s.rows.reduce((a,r)=>a+r.adjust,0),tot={bold:true,fill:PINK,format:DASH};
 w.merge(1,38,4,38,'Grand Total Rent Amount of 29 Years 11 Months',{fill:PINK});w.set(5,38,sum('E',s.total),tot);w.set(6,38,sum('F',adv),tot);w.set(7,38,sum('G',s.total-adv),tot);
 w.merge(1,41,7,41,'Stamp Duty Calculation',h);const pages=C.num(d.pages),folio=20*pages;
 [['Grand Total Rent Amount of 29 years 11 Months','E38',s.total],['Divided by 29 years 11 Months',null,s.divisor,DASH2],['Average Rent per Year Amount Rs.','G42/G43',s.average],['More than 10 Years Multiplication Rent amount by Double',null,2],['(A) Final Consideration Amount Rs.','G44*G45',s.consideration],['Stamp Duty Amount Base on Average Per Year Amount + Rs. 300.00 (Extra)','G44*4.2%+300',s.stamp],[`Registration Fees Amount Base on Final Consideration Amount + Rs. 100.00 (Extra) + (Folio Charge - ${pages} Pages)`,`G46*1%+100+${folio}`,s.registration]]
  .forEach(([t,f,v,format=DASH],i)=>{w.merge(1,42+i,6,42+i,t,{wrap:true});w.set(7,42+i,f?{f,v}:v,{format});});w.height(48,29.5);
 w.merge(1,49,6,49,'Final Payable Stamp Round up\n*[Gujarat Stamp Amendment Act 2025 Minimum Amount along with Surcharge (Rs. 28,000/- + Rs. 300 (Extra)]',h);w.set(7,49,{f:'ROUNDUP(IF(G47>28000,G47,28000+300),-1)',v:s.stampRounded},{...tot,fill:BLUE});w.height(49,45);
 w.merge(1,50,6,50,'Final Payable Reg. Fee Round up',h);w.set(7,50,{f:'ROUNDUP(G48,-1)',v:s.registrationRounded},{...tot,fill:BLUE});w.height(50,32.25);
 return w;}

function detailsSheet(st,d,s,farmers,tab){const last=Math.max(2,s.rows.reduce((a,r,i)=>r.adjust>0?i+1:a,0)),years=s.rows.map((r,i)=>({r,y:i+1})).filter(({r,y})=>y<=2||r.adjust>0),k={font:'Calibri'},h={...k,bold:true,fill:HEAD,wrap:true},m={...k,format:DASH},end=8+years.length,f=d.fields,ref=`'${tab.replace(/'/g,"''")}'!`;
 const w=sheet(st,{widths:[8.1,13,36,9,9.5,8.5,11,...years.map(()=>12.5),13],landscape:true});
 ['Sr.No.','Village ','FARMER NAME / LANDOWNER NAME ( AS PER BANK )','SURVEY NO.','Sq. Mtrs','ACRES','Lease Rent per acre per annum'].forEach((t,i)=>w.merge(i+1,1,i+1,2,t,h));
 w.merge(8,1,end,1,'Lease Rent Advance',h);const th=n=>n+(['th','st','nd','rd'][n%100>10&&n%100<14?0:n%10]||'th')+' Year';years.forEach(({y},i)=>w.set(8+i,2,th(y),h));w.set(end,2,'Total',h);w.height(1,24);w.height(2,24);
 const a=3,z=2+farmers.length,share=(x,i,r)=>({f:`${ref}F${years[i].y+7}${x.share===100?'':`*${x.share}%`}`,v:r.adjust*x.share/100});
 w.merge(1,a,1,z,1,k);for(const [c,cell,v,format] of [[4,'E3',/^\d+$/.test(tidy(f['18']))?+tidy(f['18']):tidy(f['18'])],[5,'E4',(x=>x?+x[0]*10000+ +x[1]*100+ +x[2]:'')(C.areaParts(f['17']))],[6,'E5',s.acres],[7,'D8',s.rows[0].rate,INT]])w.merge(c,a,c,z,typeof v==='number'?{f:ref+cell,v}:v,{...k,format});
 farmers.forEach((x,n)=>{const r=a+n;w.height(r,19);w.set(2,r,tidy(f['19']),k);w.set(3,r,x.name,{...k,wrap:true});years.forEach((q,i)=>w.set(8+i,r,share(x,i,q.r),m));w.set(end,r,{f:`SUM(H${r}:${col(end-1)}${r})`,v:years.reduce((t,q)=>t+q.r.adjust*x.share/100,0)},m);});
 return w;}

/** Returns {data:Uint8Array, name:'457 NFA Sheet', assumed:true when no cheque amount was entered, shares:false when rent shares do not add up to 100%}. */
async function build(draft){const {d,s,assumed}=input(draft);if(!(s.acres>0))throw Error('This survey has no acres in the Master Sheet. Correct it in Details first.');if(s.remaining>0)throw Error(`₹${s.remaining} of the advance is not recovered in any year. Correct the payment schedule first.`);
 const paid=d.owners.filter(o=>C.num(o.share)>0),farmers=(paid.length?paid:d.owners.slice(0,1)).map(o=>({name:tidy(o.values['8.1']||o.values['8']),share:paid.length?C.num(o.share):100}));
 const survey=sheetName(d.fields['18']),tab=/^nfa details$/i.test(survey)?'Survey':survey,st=styles(),one=detailsSheet(st,d,s,farmers,tab).xml(),two=scheduleSheet(st,d,s,farmers).xml(),zip=new JSZip(),X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',T='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 zip.file('[Content_Types].xml',`${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${T}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/></Types>`);
 zip.file('_rels/.rels',`${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
 zip.file('xl/workbook.xml',`${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="NFA details" sheetId="1" r:id="rId1"/><sheet name="${esc(tab)}" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
 zip.file('xl/_rels/workbook.xml.rels',`${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${R}/styles" Target="styles.xml"/></Relationships>`);
 zip.file('xl/worksheets/sheet1.xml',one);zip.file('xl/worksheets/sheet2.xml',two);zip.file('xl/styles.xml',st.xml());
 return {data:await zip.generateAsync({type:'uint8array',compression:'DEFLATE'}),name:`${survey} NFA Sheet`,assumed,shares:d.owners.length<2||Math.abs(d.owners.reduce((n,o)=>n+C.num(o.share),0)-100)<.01};}
window.LeaseNfa={build};
})();
