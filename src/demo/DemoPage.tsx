import { useEffect, useMemo, useRef, useState } from 'react';
import { demoExitHref, exitFileDemo } from './demoRoute';
import './demoPage.css';

/**
 * This document is deliberately self-contained. The iframe has only allow-scripts:
 * it cannot share the app origin, access the parent's storage, or use an Electron bridge.
 */
export const DEMO_IFRAME_SRC_DOC = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GLEAMEX — عرض آمن</title>
<style>
:root{color-scheme:dark;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#0c1220;color:#eaf2ff}
*{box-sizing:border-box}body{margin:0;background:linear-gradient(135deg,#0c1220 0%,#111d33 55%,#15213a 100%);min-height:100vh;padding:22px}
button{font:inherit;cursor:pointer;border:0}.shell{max-width:1120px;margin:0 auto}.demo-label{display:flex;align-items:center;gap:10px;color:#ffdf85;font-size:13px;font-weight:700;letter-spacing:.01em}.dot{width:9px;height:9px;background:#f5b83d;border-radius:50%;box-shadow:0 0 16px #f5b83d}.top{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-bottom:20px}.top h1{margin:8px 0 4px;font-size:clamp(22px,4vw,32px)}.top p{margin:0;color:#aebbd0;font-size:14px}.reset{background:#273753;border:1px solid #456187;color:#eef5ff;border-radius:10px;padding:10px 14px;font-weight:700}.reset:hover{background:#324766}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px}.stat,.panel{background:#151f31;border:1px solid #293a58;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.16)}.stat{padding:15px 17px}.stat small{color:#9baac1;display:block;font-size:12px}.stat strong{display:block;margin-top:5px;font-size:23px}.grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(280px,.9fr);gap:16px}.panel{padding:18px}.panel h2{font-size:17px;margin:0 0 14px}.products{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.product{background:#1b2940;border:1px solid #334b70;color:#f4f8ff;border-radius:13px;padding:14px;text-align:right;min-height:118px;transition:.15s}.product:hover,.product:focus-visible{border-color:#65c8ff;transform:translateY(-1px)}.product:disabled{opacity:.5;cursor:not-allowed;transform:none}.product-name{display:block;font-weight:800;font-size:15px}.category{display:inline-block;color:#9db9d8;font-size:12px;margin-top:6px}.product-meta{display:flex;justify-content:space-between;align-items:center;margin-top:15px;gap:10px}.price{font-weight:800;color:#6ed8ff}.stock{color:#b9c7d9;font-size:12px}.cart{min-height:100%;display:flex;flex-direction:column}.cart-list{min-height:84px;color:#b9c7d9;font-size:14px}.cart-row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #293a58}.cart-total{display:flex;justify-content:space-between;border-top:1px solid #405578;padding-top:13px;margin-top:auto;font-size:18px;font-weight:800}.checkout{background:#27b88b;color:#06281f;width:100%;border-radius:10px;padding:12px;margin-top:14px;font-weight:900}.checkout:disabled{background:#33445f;color:#91a1b8;cursor:not-allowed}.sales{margin-top:16px}.sale-row{display:grid;grid-template-columns:1.2fr .7fr .7fr .7fr;gap:8px;align-items:center;padding:10px 0;border-bottom:1px solid #293a58;font-size:13px}.sale-row:last-child{border-bottom:0}.sale-head{color:#8fa4c1;font-size:11px;font-weight:700}.payment{color:#84e6bd}.notice{margin-top:16px;border:1px dashed #765f35;background:#2b271d;color:#f7dda0;border-radius:12px;padding:11px 13px;font-size:12px;line-height:1.7}.live-note{color:#9caec7;font-size:12px;margin-top:14px;text-align:center}@media(max-width:760px){body{padding:14px}.top{align-items:flex-start;flex-direction:column}.stats{grid-template-columns:1fr}.grid{grid-template-columns:1fr}.products{grid-template-columns:1fr}.sale-row{grid-template-columns:1fr 1fr}.sale-head{display:none}}
</style>
</head>
<body>
<main class="shell" aria-labelledby="demo-title">
  <header class="top"><div><div class="demo-label"><span class="dot"></span> وضع العرض الآمن — بيانات وهمية فقط</div><h1 id="demo-title">نقطة بيع GLEAMEX للتجربة</h1><p>جرّب إضافة منتجات وتسجيل عملية بيع بدون حفظ أي شيء في المحل الحقيقي.</p></div><button class="reset" id="reset" type="button">مسح بيانات التجربة</button></header>
  <section class="stats" aria-label="ملخص التجربة"><div class="stat"><small>مبيعات العرض</small><strong id="sales-total">0 ج.م</strong></div><div class="stat"><small>عمليات البيع</small><strong id="sales-count">0</strong></div><div class="stat"><small>البيانات</small><strong>في الذاكرة فقط</strong></div></section>
  <div class="grid">
    <section class="panel"><h2>منتجات نموذجية</h2><div class="products" id="products"></div></section>
    <section class="panel cart"><h2>سلة التجربة</h2><div class="cart-list" id="cart" aria-live="polite"></div><div class="cart-total"><span>الإجمالي</span><span id="cart-total">0 ج.م</span></div><button class="checkout" id="checkout" type="button" disabled>تأكيد بيع تجريبي</button></section>
  </div>
  <section class="panel sales"><h2>نشاط نموذجي</h2><div class="sale-row sale-head"><span>الفاتورة</span><span>الإجمالي</span><span>الدفع</span><span>الوقت</span></div><div id="sales"></div></section>
  <p id="stock-error" role="alert" hidden></p>
  <div class="notice">هذا العرض لا يقرأ ولا يكتب LocalStorage أو IndexedDB أو SQLite، ولا يشغّل نسخًا احتياطية أو عدّادات أو جسر Electron. إعادة التحميل أو زر المسح يعيدان البيانات الوهمية فقط.</div>
  <div class="live-note">الخروج يعود لشاشة الدخول للمحل الموجود؛ لا ينشئ محلًا جديدًا ولا يمسح بياناته.</div>
</main>
<script>
(function(){
  var initialProducts=[
    {id:'phone',name:'هاتف GLEAM X1',category:'هواتف',price:12490,stock:8},
    {id:'charger',name:'شاحن سريع 25W',category:'إكسسوارات',price:390,stock:21},
    {id:'case',name:'جراب حماية شفاف',category:'إكسسوارات',price:180,stock:14},
    {id:'earbuds',name:'سماعة لاسلكية',category:'إكسسوارات',price:1290,stock:6}
  ];
  var initialSales=[
    {id:'DEMO-0002',productName:'شاحن سريع 25W',total:390,payment:'نقدي',time:'منذ 8 دقائق'},
    {id:'DEMO-0001',productName:'جراب حماية شفاف',total:180,payment:'بطاقة',time:'منذ 24 دقيقة'}
  ];
  var state;
  function fresh(){return {products:initialProducts.map(function(p){return Object.assign({},p)}),cart:[],sales:initialSales.map(function(s){return Object.assign({},s)})}}
  function money(value){return new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(value)+' ج.م'}
  function total(){return state.cart.reduce(function(sum,id){var p=state.products.find(function(item){return item.id===id});return sum+(p?p.price:0)},0)}
  function reserved(id){return state.cart.filter(function(item){return item===id}).length}
  function stockError(message){var error=document.getElementById('stock-error');error.textContent=message;error.hidden=!message}
  function render(){
    document.getElementById('products').innerHTML=state.products.map(function(p){return '<button class="product" type="button" data-id="'+p.id+'" '+(!Number.isInteger(p.stock)||p.stock<=reserved(p.id)?'disabled':'')+'><span class="product-name">'+p.name+'</span><span class="category">'+p.category+'</span><span class="product-meta"><span class="price">'+money(p.price)+'</span><span class="stock">المتاح '+p.stock+'</span></span></button>'}).join('');
    document.getElementById('cart').innerHTML=state.cart.length?state.cart.map(function(id){var p=state.products.find(function(item){return item.id===id});return '<div class="cart-row"><span>'+(p?p.name:'صنف غير متاح')+'</span><strong>'+money(p?p.price:0)+'</strong></div>'}).join(''):'<p>السلة فارغة — اختر منتجًا للبدء.</p>';
    document.getElementById('cart-total').textContent=money(total());
    document.getElementById('checkout').disabled=!state.cart.length;
    document.getElementById('sales').innerHTML=state.sales.map(function(s){return '<div class="sale-row"><span>'+s.id+'<br><small>'+s.productName+'</small></span><strong>'+money(s.total)+'</strong><span class="payment">'+s.payment+'</span><span>'+s.time+'</span></div>'}).join('');
    document.getElementById('sales-total').textContent=money(state.sales.reduce(function(sum,s){return sum+s.total},0));
    document.getElementById('sales-count').textContent=state.sales.length;
    document.querySelectorAll('[data-id]').forEach(function(button){button.addEventListener('click',function(){var p=state.products.find(function(item){return item.id===button.dataset.id});if(p&&Number.isInteger(p.stock)&&p.stock>reserved(p.id)){state.cart.push(p.id);stockError('');render()}})});
  }
  function reset(){state=fresh();stockError('');render();window.parent.postMessage({type:'demo-cleared'},'*')}
  document.getElementById('reset').addEventListener('click',reset);
  document.getElementById('checkout').addEventListener('click',function(){
    if(!state.cart.length)return;
    var counts=Object.create(null);
    state.cart.forEach(function(id){counts[id]=(counts[id]||0)+1});
    // Validate every repeated line against current stock before changing any state.
    var invalid=Object.keys(counts).some(function(id){var p=state.products.find(function(item){return item.id===id});return !p||!Number.isInteger(p.stock)||counts[id]>p.stock});
    if(invalid){stockError('لا يمكن إتمام البيع التجريبي: الكمية المطلوبة تتجاوز المخزون المتاح أو الصنف غير متاح. امسح السلة وأعد المحاولة.');return}
    var first=state.products.find(function(p){return p.id===state.cart[0]});
    var saleTotal=total();
    state.products=state.products.map(function(p){return Object.assign({},p,{stock:p.stock-(counts[p.id]||0)})});
    state.sales.unshift({id:'DEMO-'+String(state.sales.length+1).padStart(4,'0'),productName:state.cart.length===1?first.name:first.name+' + '+(state.cart.length-1),total:saleTotal,payment:'نقدي',time:'الآن'});
    state.cart=[];stockError('');render();
  });
  window.addEventListener('message',function(event){if(event.data&&event.data.type==='demo-reset')reset()});
  state=fresh();render();window.parent.postMessage({type:'demo-ready'},'*');
})();
</script>
</body>
</html>`;

export default function DemoPage() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState('العرض جاهز — البيانات الوهمية في الذاكرة فقط.');
  const demoOrigin = useMemo(() => 'demo', []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type === 'demo-cleared') setStatus('تم مسح بيانات التجربة فقط. بيانات المحل الحقيقي لم تُلمس.');
      if (event.data?.type === 'demo-ready') setStatus('العرض جاهز — البيانات الوهمية في الذاكرة فقط.');
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const clearDemo = () => {
    iframeRef.current?.contentWindow?.postMessage({ type: 'demo-reset' }, '*');
    setStatus('جارٍ إعادة العرض إلى البيانات النموذجية فقط…');
  };

  return (
    <main className="demo-host" dir="rtl">
      <header className="demo-host-header">
        <div>
          <p className="demo-host-kicker">GLEAMEX · وضع آمن</p>
          <h1>جرّب نقطة البيع قبل بدء المحل</h1>
          <p className="demo-host-subtitle">هذه تجربة تفاعلية معزولة. لا تقرأ أو تغيّر بيانات المحل الموجود.</p>
        </div>
        <div className="demo-host-actions">
          <button type="button" className="demo-button demo-button-secondary" onClick={clearDemo}>مسح بيانات التجربة</button>
          <a className="demo-button demo-button-primary" href={demoExitHref(window.location)} onClick={(event) => {
            if (window.location.protocol !== 'file:') return;
            event.preventDefault();
            exitFileDemo(window.location);
          }}>الخروج إلى شاشة الدخول</a>
        </div>
      </header>
      <section className="demo-safety" aria-label="حدود العرض الآمن">
        <strong>مهم قبل التجربة</strong>
        <span>العرض داخل إطار sandboxed بلا <code>allow-same-origin</code>؛ لا LocalStorage، لا SQLite، لا نسخ احتياطية، لا عدّادات، ولا جسر Electron.</span>
      </section>
      <p className="demo-status" role="status" aria-live="polite">{status}</p>
      <iframe
        ref={iframeRef}
        title="عرض نقطة البيع الآمن — بيانات وهمية فقط"
        className="demo-frame"
        sandbox="allow-scripts"
        srcDoc={DEMO_IFRAME_SRC_DOC}
        data-demo-origin={demoOrigin}
      />
      <footer className="demo-host-footer">
        <span>بيانات النشاط الظاهرة وهمية ومحدودة للعرض.</span>
        <span>الخروج يعود للمحل الموجود ولا ينشئ محلًا جديدًا أو يمسحه. المسح يخص بيانات العرض، وليس ملفات التطبيق التي قد يخزنها المتصفح للعمل دون اتصال.</span>
      </footer>
    </main>
  );
}
