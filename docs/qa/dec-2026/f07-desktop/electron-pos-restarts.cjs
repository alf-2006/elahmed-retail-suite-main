'use strict';
// Genuine normal Linux unpackaged Electron UI, synthetic profile only. No sale IPC, injections or faults.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const ROOT = '/home/ubuntu/retail-dec/f07-desktop-runtime';
const label = process.argv[2];
assert.ok(['base','candidate'].includes(label));
const work = path.join(ROOT,label), appDir = path.join(work,'app'), profile = path.join(work,'profile');
const out = path.join(work,'ui');
const { _electron, expect } = require(path.join(ROOT,'node_modules/@playwright/test'));
assert.ok(!fs.existsSync(profile), 'Fresh profile required; do not silently rerun');
fs.mkdirSync(profile,{recursive:true}); fs.mkdirSync(out,{recursive:true});
const password = crypto.randomBytes(18).toString('hex') + 'Aa!'; // Never published.
const evidence = {label,scope:'Linux unpackaged Electron; normal UI; isolated synthetic profile; sequential cash sales',startedAt:new Date().toISOString(),sales:[],launches:[],checks:[]};
let app,page;
function persist(){fs.writeFileSync(path.join(work,'ui-evidence.json'),JSON.stringify(evidence,null,2)+'\n');}
async function snapshot(name){fs.writeFileSync(path.join(out,name+'.txt'),await page.locator('body').innerText());await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});}
async function launch(fresh=false){
 const env={...process.env,XDG_CONFIG_HOME:profile,HOME:profile};delete env.ELECTRON_RUN_AS_NODE;delete env.VITE_DEV_SERVER_URL;
 app=await _electron.launch({executablePath:path.join(ROOT,'node_modules/electron/dist/electron'),args:[appDir,`--user-data-dir=${profile}/user-data`],env,cwd:work,timeout:25000});
 app.process().stdout?.on('data',d=>fs.appendFileSync(path.join(work,'electron-stdout.private.log'),d));
 app.process().stderr?.on('data',d=>fs.appendFileSync(path.join(work,'electron-stderr.private.log'),d));
 const runtime=await app.evaluate(({app,session})=>{session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,cb)=>cb({cancel:true}));return {packaged:app.isPackaged,userData:app.getPath('userData'),electron:process.versions.electron,abi:process.versions.modules,pid:process.pid};});
 assert.ok(runtime.userData.startsWith(profile+'/'));
 evidence.launches.push({...runtime,at:new Date().toISOString(),afterSale:evidence.sales.length});
 page=await app.firstWindow({timeout:20000});page.setDefaultTimeout(12000);
 await page.waitForFunction(()=>document.querySelector('#root')?.children.length>0);
 if(fresh){await page.getByTestId('setup-password').fill(password);await page.getByTestId('setup-confirm').fill(password);await page.getByTestId('setup-submit').click();}
 else if(await page.getByTestId('login-password').isVisible().catch(()=>false)){
   // Default first-run owner is selected by normal login UI.
   await page.getByTestId('login-username').fill('admin');
   await page.getByTestId('login-password').fill(password);await page.getByTestId('login-submit').click();
 }
 await expect(page.getByTestId('app-sidebar')).toBeVisible();persist();
}
async function nav(href){
 const link=page.locator(`a[href="#${href}"], a[href="${href}"]`).first();
 if(!(await link.isVisible().catch(()=>false))){
  const group=href==='/sales'?'العمليات':href==='/wallets'?'المالية':null;
  if(group) await page.getByRole('button',{name:new RegExp(group)}).first().click();
 }
 await link.click();
}
async function inventoryAdd(name,barcode,qty,cost,price){
 await nav('/computers');
 await page.getByRole('button',{name:/إضافة كمبيوتر/}).first().click();
 await page.getByTestId('computers-name').fill(name);
 const modal=page.getByTestId('computers-name').locator('xpath=ancestor::div[contains(@class,"max-w")][1]');
 await modal.locator('select').first().selectOption({index:1});
 await page.getByTestId('computers-name').locator('xpath=../following-sibling::div[1]/input').fill(barcode);
 await page.getByTestId('computers-quantity').fill(String(qty));
 await page.getByTestId('computers-cost').fill(String(cost));await page.getByTestId('computers-sale').fill(String(price));
 await page.getByTestId('computers-save').click();await expect(page.getByTestId('computers-name')).not.toBeVisible();
}
async function counter(){return await page.evaluate(()=>({key:'gx_invoice_counter_sales',store:'renderer Chromium localStorage',value:localStorage.getItem('gx_invoice_counter_sales')}));}
function sqlSnapshot(stage){
 const run=spawnSync('python3',[path.join(__dirname,'verify-synthetic-sqlite.py'),path.join(profile,'user-data/retail_dev.sqlite')],{encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);const data=JSON.parse(run.stdout);fs.writeFileSync(path.join(work,`sqlite-${stage}.json`),run.stdout);return data;
}
function validate(data,count){
 const ids=new Set(data.sales.map(s=>s.id)),nums=new Set(data.sales.map(s=>s.invoiceNumber));
 assert.equal(data.sales.length,count);assert.equal(ids.size,count);assert.equal(nums.size,count);
 for(let i=0;i<count;i++){assert.equal(data.sales[i].invoiceNumber,'ACC-'+String(i+1).padStart(6,'0'));assert.equal(data.sales[i].total,i===0?15700:100);assert.equal(data.sales[i].paymentMethod,'cash');}
 assert.equal(data.sale_items.length,count);assert.ok(data.sale_items.every(i=>i.qty===1));
 assert.equal(data.products.find(p=>p.salePrice===15700).quantity,1);assert.equal(data.products.find(p=>p.salePrice===100).quantity,15-(count-1));
 assert.equal(data.stock_movements.filter(m=>ids.has(m.referenceId)).length,count);
 assert.equal(data.audit_logs.filter(m=>m.action==='sale_completed'&&ids.has(m.entityId)).length,count);
 const moves=data.drawer_moves.filter(m=>ids.has(m.relatedId));assert.equal(moves.length,count);assert.equal(new Set(moves.map(m=>m.relatedId)).size,count);
 assert.ok(moves.every(m=>m.type==='deposit'&&m.walletId==='wallet_cash'));for(const s of data.sales)assert.equal(moves.find(m=>m.relatedId===s.id).amount,s.total);
 assert.equal(data.drawer_balance.find(b=>b.walletId==='wallet_cash').derived_balance,data.sales.reduce((n,s)=>n+s.total,0));
 assert.equal(data.integrity,'ok');assert.deepEqual(data.foreign_key_violations,[]);
 return {count,distinctIds:ids.size,distinctNumbers:nums.size,total:data.sales.reduce((n,s)=>n+s.total,0),passed:true};
}
async function uiReadbacks(stage,count){
 await nav('/sales');await expect(page.getByPlaceholder('بحث في الفواتير...')).toBeVisible();
 // Filter each receipt independently; pagination is not mistaken for absence.
 const search=page.getByPlaceholder('بحث في الفواتير...');const numbers=[];
 for(let i=1;i<=count;i++){const n='ACC-'+String(i).padStart(6,'0');await search.fill(n);await expect(page.locator('tbody tr').filter({hasText:n})).toHaveCount(1);numbers.push(n);}
 await search.fill('');await snapshot(stage+'-history');
 await nav('/computers');await expect(page.getByText('Synthetic Desktop Expensive',{exact:true}).first()).toBeVisible();await snapshot(stage+'-stock');
 const data=sqlSnapshot(stage);const summary=validate(data,count);
 evidence.checks.push({stage,...summary,counter:await counter(),uiReceiptReadback:numbers,uiStockTable:await page.locator('tbody').innerText()});persist();
}
async function close(){if(app){const pid=app.process().pid;await app.close();app=null;evidence.checks.push({stage:'whole_process_closed',pid,afterSale:evidence.sales.length});persist();}}
async function main(){
 await launch(true);
 await inventoryAdd('Synthetic Desktop Expensive','6901234567701',2,12000,15700);
 await inventoryAdd('Synthetic Desktop Small','6901234567702',15,60,100);
 evidence.fixture={method:'ordinary computers inventory UI',products:[{name:'Synthetic Desktop Expensive',barcode:'6901234567701',quantity:2,cost:12000,price:15700},{name:'Synthetic Desktop Small',barcode:'6901234567702',quantity:15,cost:60,price:100}]};
 await snapshot('01-fixture-stock');
 for(let i=1;i<=13;i++){
  await nav('/pos');const amount=i===1?15700:100;
  const search=page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');await search.fill(i===1?'6901234567701':'6901234567702');await search.press('Enter');
  await page.getByRole('button',{name:/إتمام البيع —/}).click();await page.getByLabel('المبلغ المدفوع من العميل').fill(String(amount));
  await page.getByRole('button',{name:'تأكيد الدفع وإتمام البيع'}).click();
  await new Promise(r=>setTimeout(r,1200));
  const windows=spawnSync('xdotool',['search','--name','.*','getwindowname'],{encoding:'utf8'});fs.writeFileSync(path.join(out,`native-windows-${i}.txt`),windows.stdout||'');
  const cancel=spawnSync('xdotool',['key','Escape'],{encoding:'utf8'});
  const success=page.getByRole('region',{name:'تمت العملية بنجاح'});await expect(success).toBeVisible();
  const successText=await success.innerText();const number=successText.match(/ACC-\d+/)?.[0];assert.equal(number,'ACC-'+String(i).padStart(6,'0'));
  evidence.sales.push({index:i,amount,invoiceNumber:number,visibleSuccess:true,successText,nativePrintEscapeExit:cancel.status,counter:await counter(),at:new Date().toISOString()});
  await snapshot(`sale-${String(i).padStart(2,'0')}`);await page.getByRole('button',{name:'بدء بيع جديد'}).click();persist();console.log(label+' sale '+i+' acknowledged '+number);
  if(i===11){await close();const data=sqlSnapshot('closed-after-11');evidence.checks.push({stage:'closed-after-11',...validate(data,11)});await launch();await uiReadbacks('reopened-after-11',11);}
 }
 await close();evidence.checks.push({stage:'closed-after-13',...validate(sqlSnapshot('closed-after-13'),13)});
 await launch();await uiReadbacks('reopened-after-13',13);
 await nav('/wallets');await expect(page.getByText('الصندوق',{exact:true}).first()).toBeVisible();await snapshot('reopened-after-13-drawer');
 evidence.checks.push({stage:'drawer_ui_after_reopen',bodyText:await page.locator('body').innerText()});
 await uiReadbacks('repeat-readback-after-13',13);
 await nav('/pos');await expect(page.getByText('السلة فارغة')).toBeVisible();await snapshot('reopened-empty-cart');
 await close();await launch();await uiReadbacks('second-reopen-after-13',13);await close();
 evidence.status='passed';evidence.finishedAt=new Date().toISOString();persist();console.log(label+' DONE PASSED');
}
main().catch(async e=>{evidence.error=e.stack;evidence.status='failed';process.exitCode=1;console.error(e);if(page){try{await snapshot('failure-private');}catch{}}}).finally(async()=>{await close();persist();});
