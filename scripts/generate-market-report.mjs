const endpoint = 'https://xaus.com/api/v1/spot?currency=EGP&unit=gram&compact=1';
const historyEndpoint = 'https://xaus.com/api/v1/history';
const [spotResponse, historyResponse] = await Promise.all([fetch(endpoint), fetch(historyEndpoint)]);
if (!spotResponse.ok || !historyResponse.ok) throw new Error('Market data provider unavailable');
const spot = await spotResponse.json();
const history = await historyResponse.json();
const points = Array.isArray(history.points) ? history.points.filter(p => Number(p.c) > 0).map(p => ({date:p.d, close:Number(p.c)})).sort((a,b)=>a.date.localeCompare(b.date)) : [];
if (!(Number(spot.spot_usd_oz)>0 && Number(spot.fx_rate)>0)) throw new Error('Incomplete spot or FX quote');
const closes = points.map(p=>p.close), last=closes.at(-1);
const ret = n => closes.length>n ? (last/closes.at(-n-1)-1)*100 : null;
const avg = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : null;
const sma7=avg(closes.slice(-7)), sma21=avg(closes.slice(-21));
let up=0,down=0,rsi=null;
if(closes.length>14){for(let i=closes.length-14;i<closes.length;i++){const d=closes[i]-closes[i-1];if(d>0)up+=d;else down-=d;}rsi=down===0?100:100-100/(1+(up/14)/(down/14));}
const fx=Number(spot.fx_rate), theoretical21=Number(spot.spot_usd_oz)*fx/31.1034768*.875;
const signal=sma7===null||sma21===null||Math.abs(sma7-sma21)/sma21<.001?'neutral':sma7>sma21?'positive':'negative';
const hour=new Date().getUTCHours(), label=hour<12?'morning':'evening';
const now=new Date(), date=now.toISOString().slice(0,10);
const report={
 report_id:now.toISOString(),generated_at:now.toISOString(),label,
 spot_usd_oz:Number(spot.spot_usd_oz),fx_rate:fx,theoretical_21_egp:theoretical21,
 price_as_of:spot.price_as_of||spot.updated_at||null,stale:!!spot.stale,fx_stale:!!spot.fx_stale,
 change_1d:ret(1),change_7d:ret(7),change_30d:ret(30),sma7,sma21,rsi_14:rsi,signal,
 signal_label:signal==='positive'?'المتوسط القصير أعلى من المتوسط الأطول':signal==='negative'?'المتوسط القصير أقل من المتوسط الأطول':'الاتجاه غير حاسم',
 commentary:'قراءة فنية وصفية من بيانات الذهب العالمية. السعر النظري لعيار 21 لا يشمل المصنعية أو الدمغة أو علاوة التاجر، ولا تمثل المؤشرات توصية استثمارية.'
};
await import('node:fs/promises').then(fs=>fs.mkdir('reports',{recursive:true}));
await import('node:fs/promises').then(fs=>fs.writeFile('reports/latest.json',JSON.stringify(report,null,2)+'\n'));
await import('node:fs/promises').then(fs=>fs.writeFile(`reports/${date}-${label}.json`,JSON.stringify(report,null,2)+'\n'));
console.log(`Generated ${label} report at ${report.generated_at}`);
