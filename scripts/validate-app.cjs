const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const js=fs.readFileSync('app.js','utf8');
const htmlIds=new Set([...html.matchAll(/\\bid="([^"]+)"/g)].map(m=>m[1]));
const refs=new Set([...js.matchAll(/\\$\\('([^']+)'\\)/g)].map(m=>m[1]));
const missing=[...refs].filter(id=>!htmlIds.has(id));
if(missing.length){console.error('Missing HTML IDs:',missing.join(', '));process.exit(1);}
for(const id of ['home','portfolio','price21','decisionResult','decisionReasons','refreshBtn','tradeList'])if(!htmlIds.has(id))throw new Error('Missing required simple screen element: '+id);
if(!js.includes('setInterval(()=>{if(document.visibilityState===\'visible\')updateMarket()},60000)'))throw new Error('One-minute automatic price refresh is missing');
if(!js.includes('Date.now()-t<=5*60*1000'))throw new Error('Price freshness protection is missing');
if(!js.includes('function renderDecision()')||!js.includes('decisionReasons'))throw new Error('Explainable recommendation is missing');
if(!js.includes('https://xaus.com/api/v1/spot')||!js.includes('https://xaus.com/api/v1/history'))throw new Error('Live or historical market feed is missing');
for(const obsolete of ['technical','alerts','settings','calcTrade','renderScenarios'])if(htmlIds.has(obsolete))throw new Error('Obsolete screen remains: '+obsolete);
console.log('Passed: two screens, live refresh, freshness protection, and recommendation reasons.');
