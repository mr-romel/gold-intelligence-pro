'use strict';
const $=id=>document.getElementById(id),KEY='gold-desk-v2';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const purity={24:1,21:.875,18:.75,14:.5833},bars=[1,2.5,5,10,20,31.1035,50,100,250,500,1000],barNames=['1g','2.5g','5g','10g','20g','1 oz','50g','100g','250g','500g','1kg'];
let market=null,localFeed=null,localFeedAt=0,localFeedBusy=false,history=[],alerts=read(KEY+'-alerts',[]),trades=read(KEY+'-trades',[]),lang=read(KEY+'-lang','ar'),busy=false;
const tr=(ar,en)=>lang==='ar'?ar:en,fmt=n=>new Intl.NumberFormat(lang==='ar'?'ar-EG':'en-US',{maximumFractionDigits:2}).format(n),cash=n=>fmt(n)+' EGP';
const spot=()=>Number(market?.xau?.price)>0?Number(market.xau.price):Number(market?.spot_usd_oz)*Number(market?.fx_rate)/31.1034768;
const current=()=>{let stamp=Date.parse(market?.price_as_of||market?.data_state?.as_of||market?.updated_at||'');return spot()>0&&!market?.stale&&market?.data_state?.status!=='unavailable'&&Number.isFinite(stamp)&&Date.now()-stamp<600000;};
function products(){return [...Object.keys(purity).map(k=>({id:'k'+k,name:tr('عيار '+k,'Karat '+k),karat:+k,grams:1,price:(+k===21&&Number(market?.karat21_price)>0?Number(market.karat21_price):spot()*purity[k])})),...bars.map((g,i)=>({id:'b'+i,name:tr('سبيكة '+barNames[i],'Bar '+barNames[i]),karat:24,grams:g,price:spot()*g}))]}
function findLocalAssets(){
 const assets=Array.isArray(localFeed?.assets)?localFeed.assets:[];
 const gold=assets.find(x=>/gold.*21|21.*gold/i.test(String(x.slug||x.id)))||assets.find(x=>/gold.*24|24.*gold/i.test(String(x.slug||x.id)))||assets.find(x=>/gold/i.test(String(x.slug||x.id)));
 const usd=assets.find(x=>x.slug==='us-dollar'||x.id==='USD-EGP');
 return{gold,usd};
}
function bestLocalBuy(asset){const n=Number(asset?.directions?.buy?.best?.value);return n>0?n:Number(asset?.sellers?.map(x=>Number(x.sell)).filter(x=>x>0).sort((a,b)=>a-b)[0])||0}
function seriesChange(asset,keys){
 const rows=(Array.isArray(asset?.series)?asset.series:[]).map(x=>({date:x.date,value:keys.map(k=>Number(x?.[k])).find(v=>v>0)})).filter(x=>x.value>0).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 if(rows.length<2)return null;
 const n=Math.min(7,rows.length-1),first=rows[rows.length-1-n].value,last=rows.at(-1).value;
 return{pct:(last/first-1)*100,days:n,count:rows.length};
}
function renderDecision(){
 const fresh=current(),p24=spot(),{gold,usd}=findLocalAssets();
 const localFresh=!!gold&&gold.freshness?.state==='fresh'&&!gold.freshness?.stale&&(!gold.observedAt||Date.now()-Date.parse(gold.observedAt)<3*3600000);
 const localPrice=bestLocalBuy(gold),globalRef=Number(gold?.global?.value)||0;
 const localTrend=seriesChange(gold,['sellLo','sellHi','benchSell']);
 const fxTrend=seriesChange(usd,['global','sellLo','sellHi']);
 const globalVals=history.map(x=>Number(x.c)).filter(v=>v>0);
 const globalTrend=globalVals.length>=2?{pct:(globalVals.at(-1)/globalVals[Math.max(0,globalVals.length-1-Math.min(7,globalVals.length-1))]-1)*100,days:Math.min(7,globalVals.length-1)}:null;
 const localVerdict=gold?.directions?.buy?.verdict||'calibrating';
 $('decisionPrice24').textContent=fresh?cash(p24):'—';
 $('decisionPrice21').textContent=fresh?cash(Number(market?.karat21_price)>0?Number(market.karat21_price):p24*purity[21]):'—';
 $('decisionSpot').textContent=fresh&&Number(market?.spot_usd_oz)>0?fmt(market.spot_usd_oz)+' USD':'—';
 const localEl=$('decisionLocalPrice');if(localEl)localEl.textContent=localFresh&&localPrice?cash(localPrice):'—';
 $('decisionFreshness').textContent=fresh&&localFresh?tr('الأسواق محدثة','Markets updated'):tr('بيانات سوق ناقصة أو قديمة','Market data incomplete / stale');
 $('decisionFreshness').className='decision-status '+(fresh&&localFresh?'fresh':'stale');
 $('recommendationValue').className='wait';
 $('recommendationValue').textContent=tr('انتظار ومراقبة','Wait and monitor');
 $('recommendationReason').textContent=tr('التوصية تنتظر التحقق من السوق المحلي والأونصة العالمية وسعر الصرف معًا.','Recommendation is waiting for verified local gold, global spot and FX readings.');
 const pctText=x=>x===null?'غير متاح':(x.pct>0?'+':'')+fmt(x.pct)+'%';
 $('localTrendValue').textContent=localTrend?pctText(localTrend):'غير متاح';
 $('globalTrendValue').textContent=globalTrend?pctText(globalTrend):'غير متاح';
 $('fxTrendValue').textContent=fxTrend?pctText(fxTrend):'غير متاح';
 $('localTrendNote').textContent=localTrend?'التغير في آخر '+localTrend.days+' قراءات متاحة':'لا توجد بيانات تاريخية كافية';
 $('globalTrendNote').textContent=globalTrend?'التغير في آخر '+globalTrend.days+' قراءات متاحة':'سجل الأونصة غير متاح حاليًا';
 $('fxTrendNote').textContent=fxTrend?'التغير في آخر '+fxTrend.days+' قراءات متاحة':'لا توجد بيانات تاريخية كافية';
 $('recommendationMeta').textContent='تحديث السعر العالمي: '+(market?.updated_at?new Date(market.updated_at).toLocaleTimeString('ar-EG'):'غير معروف')+' — تحديث السوق المحلي: '+(gold?.observedAt?new Date(gold.observedAt).toLocaleTimeString('ar-EG'):'غير معروف');
 if(!fresh||!localFresh||!localPrice||!localTrend||!globalTrend||!fxTrend||localTrend.count<5||fxTrend.count<3)return;
 let label,reason,cls;
 const g=globalTrend.pct,l=localTrend.pct,x=fxTrend.pct;
 if(localVerdict==='favorable'&&g<=1&&x<=.5&&l<=1.5){
  label=tr('شراء تدريجي','Gradual buy');
  reason=tr('السوق المحلي يصنف سعر الشراء اليوم بأنه مناسب مقارنة بتاريخه، مع عدم وجود صعود قوي متزامن في الأونصة أو الدولار. الشراء يكون على دفعات صغيرة وليس بكامل السيولة.','The local feed rates today’s buy price favorably versus its history, while global gold and USD/EGP are not rising sharply. Use small staged purchases, not a full allocation.');
  cls='buy';
 }else if(g>=2||l>=2||x>=1.5){
  label=tr('احتفاظ / تجنب مطاردة السعر','Hold / avoid chasing');
  reason=tr('هناك صعود ملحوظ في أحد محركات السعر: '+tr('العالمي','global')+' '+fmt(g)+'%، '+tr('المحلي','local')+' '+fmt(l)+'%، والدولار '+fmt(x)+'% خلال الفترة المقاسة. تجنب الشراء الاندفاعي وانتظر هدوء الحركة.','At least one price driver is rising materially: global '+fmt(g)+'%, local '+fmt(l)+'%, USD/EGP '+fmt(x)+'% over the measured window. Avoid chasing and wait for calmer conditions.');
  cls='hold';
 }else if(localVerdict==='weak'||localVerdict==='mixed'){
  label=tr('انتظار','Wait');
  reason=tr('تقييم السوق المحلي لا يؤيد الشراء الآن ('+localVerdict+'). راقب تراجع سعر الشراء المحلي أو تحسن التقييم قبل الدخول.','The local market assessment does not support buying now ('+localVerdict+'). Wait for a better local entry price or an improved assessment.');
  cls='wait';
 }else{
  label=tr('انتظار / شراء متدرج بحذر','Wait / cautious staged buying');
  reason=tr('الإشارات متباينة: المحلي '+fmt(l)+'%، العالمي '+fmt(g)+'%، الدولار '+fmt(x)+'%. لا توجد أفضلية قوية مؤكدة؛ احتفظ بالسيولة وراجع القرار مع التحديث التالي.','Signals are mixed: local '+fmt(l)+'%, global '+fmt(g)+'%, USD/EGP '+fmt(x)+'%. No strong confirmed edge; retain liquidity and reassess on the next update.');
  cls='hold';
 }
 $('recommendationValue').textContent=label;$('recommendationValue').className=cls;$('recommendationReason').textContent=reason;
}
function drawPrices(){let p=products();$('priceGrid').innerHTML=p.map(x=>'<article class="quote"><span>'+x.name+'</span><small>'+(x.grams===1?tr('سعر الجرام','Per gram'):fmt(x.grams)+' g')+'</small><strong>'+(current()?cash(x.price):'—')+'</strong><em>'+(x.grams===1?tr('سعر استرشادي','Indicative'):tr('قيمة المعدن دون علاوة','Metal value only'))+'</em></article>').join('');$('alertItem').innerHTML=p.filter(x=>x.id[0]==='k').map(x=>'<option value="'+x.id+'">'+x.name+'</option>').join('');$('globalSpot').textContent=market?cash(market.spot_usd_oz*market.fx_rate):'—';$('fxRate').textContent='USD / EGP '+(market?fmt(market.fx_rate):'—');$('lastUpdated').textContent=market?.updated_at?new Date(market.updated_at).toLocaleString(lang==='ar'?'ar-EG':'en-GB'):'—';$('feedStatus').textContent=current()?tr('الأسعار متاحة · آخر تحديث ','Prices available · Updated ')+new Date(market.updated_at).toLocaleTimeString():tr('تعذر جلب سعر حديث — جرّب التحديث','No fresh quote — tap refresh');$('footerState').textContent=current()?tr('مصدر البيانات: ','Data source: ')+(market?.source||'—'):tr('السعر غير متاح حاليًا','Price currently unavailable');renderAlerts();renderPortfolio();calc();renderDecision()}
async function fetchJSON(url){const r=await fetch(url,{cache:'no-store',mode:'cors',headers:{Accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status+' من '+new URL(url).hostname);const j=await r.json();if(j?.error)throw Error(j.error);return j?.data&&typeof j.data==='object'?j.data:j}
async function fetchEgyptGold(){const d=await fetchJSON('https://www.zahabtoday.com/api/v1/prices');const eg=d?.countries?.eg,price24=Number(eg?.karats?.['24']?.price),price21=Number(eg?.karats?.['21']?.price);let stamp=d?.timestamp;if(typeof stamp==='number')stamp=new Date(stamp<1e12?stamp*1000:stamp).toISOString();const age=Date.now()-Date.parse(stamp||'');if(!(price24>0&&price21>0&&Number.isFinite(age)))throw Error('استجابة ذهب اليوم لا تحتوي سعرَي 21 و24 وتوقيتًا صالحًا');const live=d.is_live===true&&age>=-60000&&age<600000;return{xau:{price:price24,currency:'EGP',unit:'gram'},karat21_price:price21,spot_usd_oz:Number(d.spot_usd_per_ounce)||0,fx_rate:Number(eg.rate_per_usd)||0,updated_at:stamp,price_as_of:stamp,stale:!live,data_state:{status:live?'fresh':'stale',as_of:stamp,source:'zahabtoday.com'},source:'zahabtoday.com',fx_stale:!!eg.fx_delayed}}
async function fetchXausGold(){let d;try{d=await fetchJSON('https://xaus.com/api/v1/spot?currency=EGP&unit=gram&compact=1')}catch(first){d=await fetchJSON('https://xaus.com/api/v1/spot?unit=gram&compact=1');const fx=Number(d?.fx_rates?.EGP);if(!(fx>0))throw Error('تعذر طلب EGP من XAUS، ولم يتوفر سعر صرف EGP في الاستجابة البديلة: '+first.message);d.xau={...(d.xau||{}),price:Number(d?.xau?.price)*fx,currency:'EGP',unit:'gram'};d.fx_rate=fx}const gram=Number(d?.xau?.price),raw=Number(d?.spot_usd_oz),fx=Number(d?.fx_rate),stamp=d?.price_as_of||d?.updated_at;if(!(gram>0)&&!(raw>0&&fx>0))throw Error(d?.error||'XAUS لم يرجع سعرًا صالحًا');if(!(gram>0))d.xau={...(d.xau||{}),price:raw*fx/31.1034768,currency:'EGP',unit:'gram'};d.source='xaus.com';d.updated_at=d.updated_at||stamp;d.price_as_of=stamp;d.stale=!!d.stale||d?.data_state?.status==='stale'||d?.data_state?.status==='unavailable';return d}

async function refreshLocalMarket(force=false){
 if(localFeedBusy||(!force&&localFeedAt&&Date.now()-localFeedAt<300000))return;
 localFeedBusy=true;
 try{
  const d=await fetchJSON('https://getdaleelak.com/api/v1/feed.json?category=metals,currencies');
  if(!Array.isArray(d.assets))throw Error('Daleelak feed has no assets array');
  localFeed=d;localFeedAt=Date.now();save(KEY+'-local-feed',{data:d,at:localFeedAt});
 }catch(e){
  const cached=read(KEY+'-local-feed',null);
  if(cached?.data){localFeed=cached.data;localFeedAt=Number(cached.at)||0}
 }finally{localFeedBusy=false;renderDecision()}
}
async function refresh(){if(busy)return;busy=true;$('refreshBtn').classList.add('spinning');$('feedStatus').textContent=tr('جارٍ الاتصال بمصادر الأسعار…','Connecting to price feeds…');let primaryError='';try{try{market=await fetchEgyptGold()}catch(e){primaryError=e.message;market=await fetchXausGold()}save(KEY+'-market',market);drawPrices();$('feedStatus').textContent=current()?tr('تم تحديث الأسعار · المصدر: ','Prices updated · Source: ')+market.source:tr('وصلت بيانات قديمة؛ تم إيقاف التوصية','Stale quote received; recommendation disabled')}catch(e){market=read(KEY+'-market',null);drawPrices();const detail=(primaryError?'ذهب اليوم: '+primaryError+' | ':'')+'XAUS: '+e.message;$('feedStatus').textContent=tr('تعذر جلب السعر — ','Could not fetch price — ')+detail}finally{busy=false;$('refreshBtn').classList.remove('spinning')}}
function drawChart(){let pts=history.filter(x=>Number(x.c)>0);if(pts.length<2){$('historyChart').innerHTML='<div class="loading">'+tr('البيانات التاريخية غير متاحة حاليًا','History unavailable')+'</div>';return}let vals=pts.map(x=>+x.c),min=Math.min(...vals),max=Math.max(...vals),range=max-min||1,w=700,h=210,xy=vals.map((v,i)=>(i/(vals.length-1)*w)+','+(h-(v-min)/range*(h-24)-12)).join(' '),change=(vals.at(-1)/vals[0]-1)*100,avg=vals.slice(-7).reduce((a,b)=>a+b,0)/Math.min(7,vals.length),prev=vals.slice(-14,-7),slope=prev.length?avg-prev.reduce((a,b)=>a+b,0)/prev.length:0,forecast=vals.at(-1)+slope;
$('historyChart').innerHTML='<svg viewBox="0 0 700 210" role="img" aria-label="Gold price chart"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c6a35e" stop-opacity=".3"/><stop offset="1" stop-color="#c6a35e" stop-opacity="0"/></linearGradient></defs><polygon points="0,210 '+xy+' 700,210" fill="url(#fill)"/><polyline points="'+xy+'" fill="none" stroke="#c6a35e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
$('change30').textContent=(change>=0?'+':'')+fmt(change)+'%';$('change30').className=change>=0?'positive':'negative';$('historyStart').textContent=pts[0].d;$('historyEnd').textContent=pts.at(-1).d;$('forecastValue').textContent=fmt(forecast)+' USD';$('trendText').textContent=slope>=0?tr('صاعد','Upward'):tr('هابط','Downward');$('trendBadge').textContent=change>=0?tr('ارتفاع خلال الفترة','Period gain'):tr('انخفاض خلال الفترة','Period decline')}
async function loadHistory(){try{const d=await fetchJSON('https://xaus.com/api/v1/history');const pts=Array.isArray(d.points)?d.points:[];history=pts.filter(x=>Number(x.c)>0&&x.d).sort((a,b)=>String(a.d).localeCompare(String(b.d))).slice(-30);drawChart();renderDecision()}catch(e){history=[];drawChart();renderDecision();$('historyChart').innerHTML='<div class="loading">'+tr('تعذر تحميل بيانات 30 يومًا؛ ستظل التوصية الحذرة ظاهرة حتى تتوفر بيانات موثوقة','30-day history unavailable; a cautious recommendation remains visible until reliable data arrives')+'</div>'}}
function switchTab(id){document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));if(id==='analysis'&&!history.length)loadHistory()}
function renderAlerts(){$('alertList').innerHTML=alerts.map(a=>'<div class="list-row"><span>'+a.name+' · '+(a.condition==='above'?'≥':'≤')+' '+cash(a.target)+'<small>'+(a.repeat==='once'?tr('مرة واحدة','Once'):tr('يوميًا '+a.time,'Daily '+a.time))+'</small></span><button data-del-alert="'+a.id+'" class="remove">حذف</button></div>').join('')||'<div class="empty">'+tr('لا توجد تنبيهات محفوظة','No saved alerts')+'</div>';document.querySelectorAll('[data-del-alert]').forEach(b=>b.onclick=()=>{alerts=alerts.filter(a=>a.id!==Number(b.dataset.delAlert));save(KEY+'-alerts',alerts);renderAlerts()})}
function notify(title,body){if('Notification'in window&&Notification.permission==='granted')new Notification(title,{body})}
function checkAlerts(){let now=new Date();alerts.forEach(a=>{if(a.done||Date.now()-(a.last||0)<60000)return;let p=products().find(x=>x.id===a.item),hit=p&&(a.condition==='above'?p.price>=a.target:p.price<=a.target);if(current()&&hit){notify('Au · Gold Intelligence',a.name+' '+cash(p.price));a.last=Date.now();if(a.repeat==='once')a.done=true;save(KEY+'-alerts',alerts);renderAlerts()}if(a.repeat==='daily'&&a.time===now.toTimeString().slice(0,5)&&now.getSeconds()<20&&a.lastDate!==now.toDateString()){notify('Au · Gold Intelligence',tr('موعد مراجعة الذهب','Gold check reminder'));a.lastDate=now.toDateString();save(KEY+'-alerts',alerts)}})}
$('alertForm').onsubmit=async e=>{e.preventDefault();if(!('Notification'in window))return alert(tr('المتصفح لا يدعم الإشعارات','Notifications unsupported'));let perm=await Notification.requestPermission();if(perm!=='granted')return alert(tr('اسمح بالإشعارات من إعدادات المتصفح','Allow browser notifications'));let item=products().find(x=>x.id===$('alertItem').value);alerts.push({id:Date.now(),item:item.id,name:item.name,condition:$('alertCondition').value,target:+$('alertTarget').value,repeat:$('alertRepeat').value,time:$('alertTime').value,last:0,done:false});save(KEY+'-alerts',alerts);e.target.reset();renderAlerts()};
function renderPortfolio(){let balances={24:0,21:0,18:0,14:0},cost=0;trades.forEach(t=>{let sign=t.side==='buy'?1:-1;balances[t.karat]+=sign*t.grams;cost+=sign*t.grams*t.price});let value=Object.entries(balances).reduce((s,[k,g])=>s+g*spot()*purity[k],0);$('portfolioValue').textContent=current()?cash(value):'—';$('portfolioPnl').textContent=current()?tr('الربح/الخسارة التقديرية: ','Estimated P/L: ')+cash(value-cost):'—';$('tradeList').innerHTML=trades.slice().reverse().map(t=>'<div class="list-row"><span>'+(t.side==='buy'?tr('شراء','Buy'):tr('بيع','Sell'))+' · '+t.karat+'K · '+fmt(t.grams)+'g<small>'+new Date(t.date).toLocaleDateString()+'</small></span><b>'+cash(t.grams*t.price)+'</b><button class="remove" data-del-trade="'+t.id+'">×</button></div>').join('')||'<div class="empty">'+tr('سجل عمليات الشراء والبيع هنا','Record your buys and sells here')+'</div>';document.querySelectorAll('[data-del-trade]').forEach(b=>b.onclick=()=>{trades=trades.filter(t=>t.id!==Number(b.dataset.delTrade));save(KEY+'-trades',trades);renderPortfolio()})}
$('tradeForm').onsubmit=e=>{e.preventDefault();let t={id:Date.now(),side:$('tradeSide').value,karat:+$('tradeKarat').value,grams:+$('tradeGrams').value,price:+$('tradePrice').value,date:new Date().toISOString()};if(t.grams<=0||t.price<=0)return;trades.push(t);save(KEY+'-trades',trades);e.target.reset();renderPortfolio()};
function calc(){let k=+$('calcKarat').value,g=+$('calcWeight').value||0,manual=+$('manualGramPrice').value||0,gram=manual>0?manual:current()?spot():0,base=gram*purity[k]*g,ok=gram>0&&g>0;$('buyEstimate').textContent=ok?cash(base*(1+(+$('sellMargin').value||0)/100)):'—';$('sellEstimate').textContent=ok?cash(base*(1-(+$('buyMargin').value||0)/100)):'—';$('calcSource').textContent=manual>0?tr('الحساب بسعر جرام أدخلته يدويًا','Using your manual gram price'):current()?tr('الحساب بسعر XAUS المباشر','Using live XAUS quote'):tr('أدخل سعر جرام 24 يدويًا لبدء الحساب','Enter a manual 24K gram price to calculate')}
const translations={ar:{subtitle:'مركز متابعة الذهب في مصر',market:'السوق المصري · تحديث مباشر',hero:'قرارك في الذهب<br><em>مبني على أرقام</em>',globalSpot:'الأونصة العالمية',prices:'الأسعار',analysis:'التحليل',alerts:'التنبيهات',portfolio:'محفظتي',calculator:'الحاسبة',localPrices:'التسعير المحلي',allPrices:'أسعار الأعيرة والسبائك',disclaimer:'أسعار استرشادية محسوبة من السعر العالمي وسعر الصرف، ولا تشمل المصنعية أو الضريبة أو هامش التاجر. سعر الشراء والبيع تقديري ويمكن تعديله من الحاسبة.'},en:{subtitle:'Egypt gold market desk',market:'EGYPT MARKET · LIVE',hero:'Gold decisions<br><em>backed by data</em>',globalSpot:'Global spot / oz',prices:'Prices',analysis:'Analysis',alerts:'Alerts',portfolio:'Portfolio',calculator:'Calculator',localPrices:'LOCAL PRICING',allPrices:'Karat and bar prices',disclaimer:'Indicative prices from global spot and FX. Excludes workmanship, tax and dealer spread. Buy/sell estimates can be adjusted in Calculator.'}};
function setLanguage(){let dict=translations[lang];document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.querySelectorAll('[data-i18n]').forEach(el=>{let key=el.dataset.i18n;if(dict[key])el.innerHTML=dict[key]});$('langBtn').textContent=lang==='ar'?'EN':'عربي';save(KEY+'-lang',lang);drawPrices();if(history.length)drawChart()}
$('langBtn').onclick=()=>{lang=lang==='ar'?'en':'ar';setLanguage()};$('themeBtn').onclick=()=>{document.body.classList.toggle('dark');save(KEY+'-dark',document.body.classList.contains('dark'))};$('refreshBtn').onclick=refresh;document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));['calcKarat','calcWeight','sellMargin','buyMargin','manualGramPrice'].forEach(id=>$(id).addEventListener('input',calc));
if(read(KEY+'-dark',false))document.body.classList.add('dark');setLanguage();refresh();loadHistory();refreshLocalMarket(true);setInterval(()=>{if(document.visibilityState==='visible')refresh()},60000);setInterval(()=>{if(document.visibilityState==='visible')refreshLocalMarket()},300000);setInterval(checkAlerts,15000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){refresh();refreshLocalMarket()}});if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js?v=20261201').catch(()=>{});
