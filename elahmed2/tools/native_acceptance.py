#!/usr/bin/env python3
"""Native-only E2E. Usage: under an X server + D-Bus on Linux:
TAURI_DRIVER=/path/to/tauri-driver python3 tools/native_acceptance.py TARGET_BINARY FRESH_OUTPUT_DIR
All financial mutations use visible React forms and trusted native WebDriver events.
The independent assertions query the two documented read-only app commands.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
from urllib.error import URLError, HTTPError
from urllib.request import Request, urlopen


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('out', type=Path)
    opt = parser.parse_args()
    binary = opt.binary.resolve(strict=True)
    out = opt.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    executable = os.environ.get('TAURI_DRIVER') or shutil.which('tauri-driver')
    if not executable:
        raise SystemExit('Install tauri-driver (and platform WebDriver) first')
    with socket.socket() as port1, socket.socket() as port2:
        port1.bind(('127.0.0.1', 0)); port2.bind(('127.0.0.1', 0))
        port, native_port = port1.getsockname()[1], port2.getsockname()[1]
    endpoint = f'http://127.0.0.1:{port}'
    def http(method, path, body=None):
        request = Request(endpoint+path, data=None if body is None else json.dumps(body).encode(),
                          headers={'Content-Type':'application/json'}, method=method)
        try:
            with urlopen(request, timeout=55) as response:
                return json.load(response)['value']
        except HTTPError as error:
            raise RuntimeError(f'WebDriver {path}: '+error.read().decode()) from error
    def until(fn, reason, timeout=15):
        limit = time.monotonic()+timeout
        while True:
            result=fn()
            if result: return result
            if time.monotonic()>limit: raise AssertionError(reason)
            time.sleep(.1)
    def ready():
        try: return bool(http('GET','/status'))
        except (URLError, RuntimeError): return False
    session = None
    trail = []
    env={**os.environ, 'TAURI_WEBVIEW_AUTOMATION':'true'}
    with (out/'driver.log').open('w') as logs:
        proc = subprocess.Popen([executable,'--port',str(port),'--native-port',str(native_port)],env=env,stdout=logs,stderr=subprocess.STDOUT)
        try:
            until(ready, 'driver startup')
            created=http('POST','/session',{'capabilities':{'alwaysMatch':{'tauri:options':{'application':str(binary)}}}})
            session='/session/'+created['sessionId']
            def post(path, body): return http('POST',session+path,body)
            def js(script,*args): return post('/execute/sync',{'script':script,'args':list(args)})
            def invoke(name,args):
                value=post('/execute/async',{'script':'''const [name, args, done] = arguments;
                window.__TAURI_INTERNALS__.invoke(name,args).then(v=>done({ok:true,value:v})).catch(e=>done({ok:false,error:e}));''','args':[name,args]})
                assert value['ok'], value
                return value['value']
            def element(testid):
                return post('/element',{'using':'css selector','value':f'[data-testid="{testid}"]'})['element-6066-11e4-a52e-4f735466cecf']
            def click(testid): post('/element/'+element(testid)+'/click',{})
            def fill(testid,value):
                el=element(testid)
                # Explicit selection+replacement: React's controlled inputs receive real input events.
                post('/element/'+el+'/clear',{})
                post('/element/'+el+'/value',{'text':str(value)})
            def visible_text(css): return js('return document.querySelector(arguments[0])?.textContent.trim() || ""',css)
            def receipt():
                return until(lambda:visible_text('[data-testid="receipt-op-id"]'), 'Expected receipt; UI: '+visible_text('main'))
            def error():
                return until(lambda:visible_text('[role="alert"]'), 'Expected user-visible failure')
            def screenshot(filename):
                # DOM/IPC may already be ahead of the composited GTK surface. Wait
                # for actual frames before taking visual (not accounting) evidence.
                post('/execute/async', {'script': 'const done=arguments[arguments.length-1]; requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))', 'args': []})
                time.sleep(0.8)
                (out/filename).write_bytes(base64.b64decode(http('GET',session+'/screenshot')))
            def check(step,cash,debt,free,sold,buys,sales,payments,cogs,payable):
                snap=invoke('snapshot',{})
                exp=dict(cash=cash,receivable=debt,available=free,sold=sold,purchases=buys,sales=sales,payments=payments,cogs=cogs,payable=payable)
                assert all(snap[k]==v for k,v in exp.items()), (step,snap,exp)
                trail.append({'step':step,'actual':snap}); print(step, snap, flush=True)
            until(lambda:js('return !!document.querySelector(\'[data-testid="nav-purchase"]\')'), 'React startup')
            url=js('return location.href')
            assert url.startswith(('tauri://localhost','http://tauri.localhost','https://tauri.localhost')), url
            trail.append({'step':'packaged native launch','url':url,'driver':created['capabilities']})
            check('empty',0,0,0,0,0,0,0,0,0)
            a,b='490154203237518','356938035643809'
            click('nav-purchase'); fill('purchase-supplier','Vendor-QA'); fill('purchase-sku','PHONE-QA')
            fill('purchase-imeis',a+','+b); fill('purchase-unit-cost','6000.00'); click('purchase-submit'); receipt()
            check('received 2 serialized units on account',0,0,2,0,1,0,0,0,1200000)
            click('nav-sale'); fill('sale-imei',a); fill('sale-price','8500.25'); fill('sale-paid-now','8500.25'); click('sale-submit'); cash_id=receipt()
            check('cash sale',850025,0,1,1,1,1,1,600000,1200000)
            click('sale-submit'); assert receipt()==cash_id
            check('retry same sale id',850025,0,1,1,1,1,1,600000,1200000)
            click('sale-new-op'); click('sale-submit'); trail.append({'step':'reject second sale of same IMEI','visible_error':error()})
            check('after rejected duplicate IMEI',850025,0,1,1,1,1,1,600000,1200000)
            fill('sale-imei',b); fill('sale-customer','Customer-QA'); fill('sale-price','9000.00'); fill('sale-paid-now','0'); click('sale-submit'); credit_id=receipt()
            check('pure credit sale',850025,900000,0,2,1,2,1,1200000,1200000)
            assert invoke('customer_balance',{'customer':'Customer-QA'})==900000
            click('nav-collect'); fill('collection-sale-id',credit_id); fill('collection-amount','2500'); click('collection-submit'); receipt()
            check('partial collection',1100025,650000,0,2,1,2,2,1200000,1200000)
            click('collection-new-op'); fill('collection-amount','6500.01'); click('collection-submit'); trail.append({'step':'overcollection refused','visible_error':error()})
            check('after rejected overcollection',1100025,650000,0,2,1,2,2,1200000,1200000)
            click('nav-customers'); fill('customer-search','Customer-QA'); click('customer-search-submit'); until(lambda:'٦٬٥٠٠٫٠٠' in visible_text('.balance-amount'),'visible intermediate customer balance')
            assert invoke('customer_balance',{'customer':'Customer-QA'})==650000
            screenshot('partial-customer.png')
            click('nav-collect'); fill('collection-sale-id',credit_id); fill('collection-amount','6500.00'); click('collection-submit'); receipt()
            check('settled',1750025,0,0,2,1,2,3,1200000,1200000)
            assert invoke('customer_balance',{'customer':'Customer-QA'})==0
            click('nav-overview'); click('refresh-button'); until(lambda:'١٧٬٥٠٠٫٢٥' in visible_text('.metric-card.primary .metric-value'), 'visible final cash to the piastre')
            screenshot('settled.png')
            (out/'result.json').write_text(json.dumps({'status':'passed','currency':'EGP minor units','steps':trail},ensure_ascii=False,indent=2)+'\n')
        except BaseException as exc:
            if session:
                for name,fun in [('failure.txt',lambda: http('GET',session+'/source')),('failure-screenshot.b64',lambda:http('GET',session+'/screenshot'))]:
                    try:(out/name).write_text(fun())
                    except Exception:pass
            (out/'failure.json').write_text(json.dumps({'reason':str(exc),'steps':trail},ensure_ascii=False,indent=2)+'\n'); raise
        finally:
            if session:
                try:http('DELETE',session)
                except Exception:pass
            proc.terminate()
            try:proc.wait(timeout=8)
            except subprocess.TimeoutExpired:proc.kill();proc.wait()

if __name__=='__main__': main()
