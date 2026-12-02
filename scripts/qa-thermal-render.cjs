const fs = require('fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(require.resolve('playwright', {paths:[process.cwd()]}));
// Run from the repository root with its Vite web server on 127.0.0.1:4768.
// QA_TEMPLATE_DIR replays older generated HTML as a negative control.
const out = process.env.QA_OUTPUT_DIR || path.resolve('artifacts/thermal-qa');
fs.mkdirSync(out,{recursive:true});
(async () => {
 const browser = await chromium.launch({executablePath:'/usr/bin/chromium', headless:true, args:['--no-sandbox']});
 const context = await browser.newContext({locale:'ar-EG', timezoneId:'Africa/Cairo'});
 const page = await context.newPage();
 const external=[];
 await context.route('**/*', route => { const u = route.request().url(); if(u.startsWith('http') && !u.startsWith('http://127.0.0.1:4768')) { external.push(u); return route.abort(); } return route.continue(); });
 await page.route('http://127.0.0.1:4768/__qa_receipt_fixture', route => route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><html lang="ar"><body></body></html>'}));
 await page.goto('http://127.0.0.1:4768/__qa_receipt_fixture',{waitUntil:'domcontentloaded'});
 await page.addScriptTag({content:fs.readFileSync(path.join(path.dirname(require.resolve('jsbarcode',{paths:[process.cwd()]})),'../dist/JsBarcode.all.min.js'),'utf8')});
 const templates = await page.evaluate(async () => {
  localStorage.clear();
  const {STORAGE_KEYS}=await import('/src/config/index.ts');
  const {buildInvoiceHtml}=await import('/src/services/invoicePrinter.ts');
  const {buildRepairReceiptHtml}=await import('/src/services/repairReceiptPrinter.ts');
  const JsBarcode=window.JsBarcode;
  const sale={id:'sale-print-layout',invoiceNumber:'SAL-009876',date:'2026-12-01T10:00:00.000Z',items:[{productId:'p1',name:'هاتف سامسونج جالاكسي ألترا إصدار الشرق الأوسط بذاكرة كبيرة',qty:2,price:9876543.21,cost:8000000,lineDiscount:0}],subtotal:19753086.42,discount:0,total:19753086.42,totalCost:16000000,grossProfit:3753086.42,marginPct:19,paymentMethod:'cash',employee:'اختبار',customerName:'عميل عربي باسم طويل للتأكد من عدم قص الحقل',voidedAt:null,voidReason:null,voidedBy:null};
  const ticket={id:'repair-print-layout',ticket_no:'REP-009876',customer_name:'عميل إصلاح باسم عربي طويل للتأكد من تطابق الحقول',customer_phone:'01012345678',device_category:'mobile',device_brand:'سامسونج',device_model:'جالاكسي ألترا إصدار الشرق الأوسط بسعة تخزين كبيرة',imei_or_serial:'356789012345678',issue_description:'استبدال شاشة مكسورة مع اختبار الكاميرا والشحن ونقل البيانات بالكامل',accessories_received:'علبة وشاحن أصلي وجراب وواقي شاشة',status:'ready',package_price:1234567.89,final_cost:2345678.91,deposit_amount:345678.12,createdAt:'2026-12-01T10:00:00.000Z',updatedAt:'2026-12-01T10:00:00.000Z',receipt_notes:'يرجى مراجعة الجهاز عند الاستلام والتأكد من سلامة كل الوظائف'};
  const parts=[{id:'repair-part-print-layout',ticket_id:ticket.id,part_id:'part-1',partName:'شاشة أموليد أصلية عالية الجودة إصدار الشرق الأوسط',qty:2,unit_cost:765432.1,status:'used',createdAt:ticket.createdAt,updatedAt:ticket.updatedAt}];
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  JsBarcode(svg,ticket.ticket_no,{format:'CODE128',width:1.4,height:38,displayValue:true,fontSize:12,margin:0});
  const results=[];
  for(const width of [58,80]) {
   localStorage.setItem(STORAGE_KEYS.APP_SETTINGS,JSON.stringify({paperWidth:width,printerName:width===58?'80mm legacy name':'58mm legacy name'}));
   results.push({kind:'sale',width,html:buildInvoiceHtml(sale)},{kind:'repair',width,html:buildRepairReceiptHtml(ticket,parts,{barcodeHtml:svg.outerHTML})});
  }
  return results;
 });
 const metrics=[];
 for (const template of templates) {
  const {kind,width}=template;
  const html=process.env.QA_TEMPLATE_DIR ? fs.readFileSync(`${process.env.QA_TEMPLATE_DIR}/${kind}-${width}.html`,'utf8') : template.html;
  const name=`${kind}-${width}`;
  fs.writeFileSync(`${out}/${name}.html`,html);
  const p=await context.newPage();
  await p.setViewportSize({width:Math.ceil(width*96/25.4),height:1000});
  await p.setContent(html); await p.emulateMedia({media:'print'}); await p.evaluate(()=>document.fonts.ready);
  const m=await p.evaluate(()=>{
   const body=document.body.getBoundingClientRect();
   const overflow=[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&(r.left<body.left-.5||r.right>body.right+.5)}).map(el=>({tag:el.tagName,text:el.textContent,client:el.clientWidth,scroll:el.scrollWidth}));
   const textNodes=[];const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
   while(walk.nextNode()){const n=walk.currentNode;if(!n.textContent.trim())continue;const range=document.createRange();range.selectNodeContents(n);textNodes.push({text:n.textContent.trim(),lines:range.getClientRects().length,parent:n.parentElement.tagName});}
   const numeric=[...document.querySelectorAll('.amount,table:not(.details-table):not(.parts-table) tbody td:not(:first-child)')].map(el=>{
    const range=document.createRange();range.selectNodeContents(el);const rects=[...range.getClientRects()];const cell=el.closest('td')||el.parentElement;const r=cell.getBoundingClientRect();
    return {text:el.textContent.trim(),lines:new Set(rects.map(r=>Math.round(r.top))).size,inside:rects.every(x=>x.left>=r.left-.5&&x.right<=r.right+.5)};
   });
   const headers=[...document.querySelectorAll('thead th')].map(el=>{const range=document.createRange();range.selectNodeContents(el);return {text:el.textContent,lines:new Set([...range.getClientRects()].map(r=>Math.round(r.top))).size,inside:el.scrollWidth<=el.clientWidth+1};});
   const pageRule=[...document.styleSheets].flatMap(sheet=>[...sheet.cssRules]).find(rule=>rule.type===CSSRule.PAGE_RULE);
   return {pageSize:pageRule?.style.getPropertyValue("size"),bodyWidth:body.width,height:body.height,overflow,textNodes,numeric,headers,bodyText:document.body.innerText,font:getComputedStyle(document.body).fontFamily};
  });
  await p.screenshot({path:`${out}/${name}.png`,fullPage:true});
  await p.pdf({path:`${out}/${name}.pdf`,width:`${width}mm`,height:`${Math.ceil(m.height*25.4/96)+2}mm`,margin:{top:'0',right:'0',bottom:'0',left:'0'},printBackground:true,preferCSSPageSize:false});
  metrics.push({name,...m}); await p.close();
 }
 fs.writeFileSync(`${out}/metrics.json`,JSON.stringify({chromium:browser.version(),externalBlocked:external,metrics},null,2));
 console.log(JSON.stringify(metrics.map(({name,bodyWidth,height,overflow})=>({name,bodyWidth,height,overflow})),null,2));
 await browser.close();
 for(const m of metrics){
  assert.equal(m.pageSize,"auto",`${m.name}: driver chooses actual roll; CSS must be accepted`);
  assert.ok(Math.abs(m.bodyWidth-Number(m.name.split('-')[1])*96/25.4)<.1,`${m.name}: paper width`);
  assert.equal(m.overflow.length,0,`${m.name}: body overflow`);
  assert.ok(m.numeric.length>0,`${m.name}: numeric evidence`);
  for(const n of m.numeric){assert.equal(n.lines,1,`${m.name}: split amount ${n.text}`);assert.ok(n.inside,`${m.name}: clipped amount ${n.text}`);}
  for(const h of m.headers){assert.equal(h.lines,1,`${m.name}: split heading ${h.text}`);assert.ok(h.inside,`${m.name}: heading overflow ${h.text}`);}
 }
 console.log('PASS: 4 thermal templates; widths, no overflow, single-line amounts and headings.');
})().catch(e=>{console.error(e);process.exit(1)});
