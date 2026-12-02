'use strict';
// Actual ordinary Electron UI. No SQL/storage writes, injected faults, forced clicks,
// event dispatch, handler calls, print substitution, counter repair or auth bypass.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {_electron,expect}=require('/home/ubuntu/retail-dec/desktop-work/app/node_modules/@playwright/test');
const ROOT='/home/ubuntu/retail-dec/f19-desktop-runtime', QA=__dirname;
const mode=process.argv[2]||'candidate';assert(['candidate','baseline'].includes(mode));
const run=process.env.F19_RUN||'run1';assert(/^[a-zA-Z0-9_-]+$/.test(run));
const profile=path.join(ROOT,`${mode}-${run}-profile`),appDir=path.join(ROOT,'app-'+mode);
const password=crypto.randomBytes(18).toString('hex')+'Aa!';
const barcode='6901234567991';
let app,page,stage='start',frameAttachments=[],windowEvents=[];
const evidence={mode,run,startedAt:new Date().toISOString(),scope:'Actual Linux unpackaged Electron; genuine public UI; synthetic fresh store; allowlisted mode=ro SQLite observations',events:[]};
const dest=path.join(QA,`${mode}-${run}-reconciliation.json`);
function persist(){fs.writeFileSync(dest,JSON.stringify(evidence,null,2)+'\n');}
function record(name,extra={}){evidence.events.push({stage:name,at:new Date().toISOString(),...extra});persist();console.log(mode+' '+name);}
function sql(name){const r=spawnSync('python3',[QA+'/observe.py',profile+'/user-data/retail_dev.sqlite'],{encoding:'utf8',timeout:10000});assert.equal(r.status,0,r.stderr);const data=JSON.parse(r.stdout);record(name,{ledger:data});return data;}
async function counter(){return page.evaluate(()=>({key:'gx_invoice_counter_sales',value:localStorage.getItem('gx_invoice_counter_sales'),store:'Chromium renderer localStorage; read only'}));}
function visibleNativeWindows(){const r=spawnSync('bash',['-c','for id in $(xdotool search --onlyvisible --name "." 2>/dev/null); do xdotool getwindowname "$id" 2>/dev/null; done'],{encoding:'utf8',timeout:5000});assert.equal(r.status,0,r.stderr);return r.stdout.trim().split('\n').filter(Boolean);}
async function snap(name,locator){await expect(locator).toBeVisible();await page.waitForTimeout(350);const clip=await locator.boundingBox();assert(clip,'Evidence crop must have visible geometry');await page.screenshot({path:path.join(QA,`${mode}-${run}-${name}.png`),clip,animations:'disabled'});}
async function login(){if(await page.getByTestId('login-password').isVisible().catch(()=>false)){await page.getByTestId('login-username').fill('admin');await page.getByTestId('login-password').fill(password);await page.getByTestId('login-submit').click();}await expect(page.getByTestId('app-sidebar')).toBeVisible();}
async function launch(fresh){stage=fresh?'first-launch':'relaunch';const env={...process.env,XDG_CONFIG_HOME:profile,HOME:profile};delete env.ELECTRON_RUN_AS_NODE;delete env.VITE_DEV_SERVER_URL;
 app=await _electron.launch({executablePath:'/home/ubuntu/retail-dec/desktop-work/app/node_modules/electron/dist/electron',args:[appDir,'--user-data-dir='+profile+'/user-data'],env,cwd:ROOT,timeout:25000});
 const runtime=await app.evaluate(({app})=>({packaged:app.isPackaged,userData:app.getPath('userData'),electron:process.versions.electron,node:process.versions.node,abi:process.versions.modules,pid:process.pid,executablePath:process.execPath,appPath:app.getAppPath()}));assert.equal(runtime.userData,profile+'/user-data');assert.equal(runtime.appPath,appDir);assert.equal(runtime.packaged,false);record('launch',runtime);
 app.on('window',()=>windowEvents.push({stage,at:new Date().toISOString()}));
 page=await app.firstWindow({timeout:20000});page.setDefaultTimeout(15000);page.on('frameattached',()=>frameAttachments.push({stage,at:new Date().toISOString()}));
 // Block outbound network in this synthetic session, not local file assets or persistence.
 await page.context().route(/^https?:\/\//,route=>route.abort());
 await page.waitForFunction(()=>document.querySelector('#root')?.children.length>0,null,{timeout:20000});
 record('loaded-renderer',{url:page.url(),fresh});
 if(fresh){await page.getByTestId('setup-password').fill(password);await page.getByTestId('setup-confirm').fill(password);await page.getByTestId('setup-submit').click();record('genuine-first-run-setup');}
 await login();}
async function close(){if(app){const own=app;app=null;const child=own.process(),pid=child.pid;await own.close();assert(child.exitCode!==null,'Main process must exit');record('whole-process-closed',{pid,exitCode:child.exitCode});}}
async function nav(href){const link=page.locator(`a[href="#${href}"],a[href="${href}"]`).first();if(!(await link.isVisible().catch(()=>false))){const group=href==='/sales'?'العمليات':href==='/wallets'?'المالية':null;if(group)await page.getByRole('button',{name:new RegExp(group)}).first().click();}await link.click();}
async function add(){stage='inventory-setup';await nav('/computers');await page.getByRole('button',{name:/إضافة كمبيوتر/}).first().click();await page.getByTestId('computers-name').fill('Synthetic F19 Cash');const m=page.getByTestId('computers-name').locator('xpath=ancestor::div[contains(@class,"max-w")][1]');await m.locator('select').first().selectOption({index:1});await page.getByTestId('computers-name').locator('xpath=../following-sibling::div[1]/input').fill(barcode);await page.getByTestId('computers-quantity').fill('2');await page.getByTestId('computers-cost').fill('100');await page.getByTestId('computers-sale').fill('180');await page.getByTestId('computers-save').click();await expect(page.getByTestId('computers-name')).not.toBeVisible();record('synthetic-product-created-via-ui',{quantity:2,cost:100,salePrice:180});}
async function uiReadbacks(label){stage=label;await nav('/sales');await expect(page.getByPlaceholder('بحث في الفواتير...')).toBeVisible();const history=page.locator('tbody');const text=await history.innerText();assert(text.includes('ACC-000001'));record(label+'-history',{text,counter:await counter()});await snap(label+'-history',history);
 await nav('/computers');const row=page.locator('tr').filter({hasText:'Synthetic F19 Cash'});await expect(row).toHaveCount(1);record(label+'-stock',{text:await row.innerText()});await snap(label+'-stock',row);
 await nav('/wallets');const heading=page.getByText('إجمالي الرصيد الكلي المتاح',{exact:true});await expect(heading).toBeVisible();const hero=heading.locator('xpath=../..');record(label+'-drawer',{text:await hero.innerText()});await snap(label+'-drawer',hero);}
async function main(){
 assert(!fs.existsSync(profile),'Fresh profile required; never silently reset an existing store');fs.mkdirSync(profile,{recursive:true});
 await launch(true);await add();
 const before=sql('before-invalid-inputs'),counterBefore=await counter();assert.equal(before.sales.length,0);assert.equal(before.items.length,0);assert.equal(before.drawer.length,0);assert.equal(before.products.length,1);assert.equal(before.products[0].quantity,2);assert.equal(before.batches.length,1);assert.equal(before.batches[0].remainingQty,2);
 await nav('/pos');const search=page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');await search.fill(barcode);await search.press('Enter');await page.getByRole('button',{name:/إتمام البيع —/}).click();
 const input=page.getByLabel('المبلغ المدفوع من العميل'),confirm=page.getByRole('button',{name:'تأكيد الدفع وإتمام البيع'}),panel=confirm.locator('xpath=../../..');
 for(const [label,amount,isOver] of [['huge-9-digits','999999999',true],['huge-12-digits','999999999999',true],['cap-plus-one-cent','100180.01',true],['underpayment','179.99',false]]){
  stage=label;const frameCount=frameAttachments.length,windowCount=windowEvents.length;const nativeBefore=visibleNativeWindows();await input.fill(amount);await expect(input).toHaveValue(amount);await expect(confirm).toBeDisabled();
  const warning=isOver?await page.getByRole('alert').allTextContents():[await page.getByText('المبلغ غير كافٍ',{exact:true}).innerText()];if(isOver)assert(warning.some(t=>t.includes('الفكة أكبر من 100,000')));await snap(label,panel);
  // Genuine Enter key on the focused public input; never forced click or handler invocation.
  await input.press('Enter');await page.waitForTimeout(900);
  await expect(confirm).toBeDisabled();await expect(page.getByRole('region',{name:'تمت العملية بنجاح'})).toHaveCount(0);assert.equal(await page.locator('#gx-print-frame').count(),0);assert.equal(frameAttachments.length,frameCount);assert.equal(windowEvents.length,windowCount);assert.deepEqual(visibleNativeWindows(),nativeBefore);
  const after=sql(label+'-readonly');assert.deepEqual(after,before,'Invalid UI input must not change selected business ledger');assert.deepEqual(await counter(),counterBefore);
  record(label+'-blocked',{inputValue:await input.inputValue(),warning,confirmDisabled:await confirm.isDisabled(),ordinaryEnterKeyTested:true,successVisible:false,printFrameCount:0,newFrameAttachments:0,newElectronWindows:0,nativeWindowsBefore:nativeBefore,nativeWindowsAfter:visibleNativeWindows(),counterBefore,counterAfter:await counter(),selectedLedgerUnchanged:true});
 }
 stage='normal-200';await input.fill('200');await expect(confirm).toBeEnabled();await expect(page.getByText('الفكة / الباقي',{exact:true})).toBeVisible();const change=await page.getByText('الفكة / الباقي',{exact:true}).locator('xpath=../..').innerText();assert(change.includes('٢٠٫٠٠'));await snap('normal-payment-change20',panel);record('normal-before-confirm',{tendered:200,total:180,changeText:change,confirmDisabled:false,counter:await counter()});
 const clicking=confirm.click();await new Promise(resolve=>setTimeout(resolve,1800));const nativePrintWindows=visibleNativeWindows();const esc=spawnSync('xdotool',['key','Escape'],{encoding:'utf8',timeout:5000});assert.equal(esc.status,0,'Cancel normal native print dialog on this private X display only');await clicking;
 const success=page.getByRole('region',{name:'تمت العملية بنجاح'});await expect(success).toBeVisible();const successText=await success.innerText();assert(successText.includes('ACC-000001'));assert(successText.includes('٢٠'));await snap('normal-sale-success',success);
 const normal=sql('normal-sale-live');assert.equal(normal.sales.length,1);assert.equal(normal.items.length,1);const sale=normal.sales[0],item=normal.items[0];assert.equal(sale.invoiceNumber,'ACC-000001');assert.equal(sale.total,180);assert.equal(sale.totalCost,100);assert.equal(item.saleId,sale.id);assert.equal(item.qty,1);assert.equal(item.price,180);assert.equal(item.cost,100);assert.equal(normal.products[0].quantity,1);assert.equal(normal.batches[0].remainingQty,1);
 const allocations=JSON.parse(item.batches);assert.equal(allocations.length,1);assert.equal(allocations[0].batchId,normal.batches[0].id);assert.equal(allocations[0].qtyFromBatch,1);
 assert.equal(normal.drawer.length,1);assert.equal(normal.drawer[0].amount,180);assert.equal(normal.drawer[0].type,'deposit');assert.equal(normal.drawer[0].subType,'sale_cash');assert.equal(normal.drawer[0].relatedId,sale.id);assert.equal(normal.drawer_balance[0].balance,180);
 const movement=normal.stock.filter(x=>x.referenceId===sale.id);assert.equal(movement.length,1);assert.equal(movement[0].quantityChange,-1);assert.equal(movement[0].previousQuantity,2);assert.equal(movement[0].newQuantity,1);assert.equal(normal.audit.filter(x=>x.action==='sale_completed'&&x.entityId===sale.id).length,1);assert.equal((await counter()).value,'1');
 record('normal-confirmed',{successText,invoiceNumber:sale.invoiceNumber,saleId:sale.id,nativePrintWindows,counter:await counter(),printObservations:frameAttachments.filter(x=>x.stage==='normal-200')});
 await page.getByRole('button',{name:'بدء بيع جديد'}).click();await uiReadbacks('before-restart');assert.deepEqual(sql('before-close'),normal);await close();assert.deepEqual(sql('after-whole-process-exit'),normal);
 await launch(false);assert.deepEqual(sql('after-full-restart'),normal);await uiReadbacks('after-restart');assert.equal((await counter()).value,'1');assert.deepEqual(sql('after-restart-ui-readback'),normal);await close();assert.deepEqual(sql('final-closed'),normal);
 evidence.status='passed';evidence.checks={allFourInvalidInputsBlockedWithoutBusinessMutation:true,warningAndDisabledSubmit:true,ordinaryEnterDidNotConfirmOrPrint:true,normalTender200Total180VisibleChange20:true,oneUniqueDurableReceipt:true,oneLinkedDrawerDeposit180:true,stockAndFifo2To1:true,wholeProcessRestartStable:true};evidence.finishedAt=new Date().toISOString();persist();
}
const timer=setTimeout(()=>{console.error('6-minute acceptance bound exceeded');process.exitCode=1;close().finally(()=>process.exit(1));},360000);
main().catch(async error=>{evidence.status='incomplete';evidence.failureStage=stage;evidence.error=error.message;fs.writeFileSync(path.join(ROOT,`${mode}-${run}-error.private.txt`),error.stack+'\n');if(page)try{await page.screenshot({path:path.join(ROOT,`${mode}-${run}-failure.private.png`)});}catch{}console.error(error.stack);process.exitCode=1;}).finally(async()=>{await close();clearTimeout(timer);persist();});
