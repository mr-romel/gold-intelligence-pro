const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const js=fs.readFileSync('app.js','utf8');
const htmlIds=new Set([...html.matchAll(/\\bid="([^"]+)"/g)].map(m=>m[1]));
const refs=new Set([...js.matchAll(/\\$\\('([^']+)'\\)/g)].map(m=>m[1]));
const missing=[...refs].filter(id=>!htmlIds.has(id));
if(missing.length){console.error('Missing HTML element IDs:',missing.join(', '));process.exit(1);}
const requiredTabs=['home','technical','trade','portfolio','alerts','settings'];
for(const id of requiredTabs){if(!htmlIds.has(id))throw new Error('Missing app view: '+id);}
if(!js.includes('https://xaus.com/api/v1/spot')||!js.includes('https://xaus.com/api/v1/history'))throw new Error('Primary market feed endpoints missing');
console.log('DOM contract passed: '+refs.size+' referenced IDs found; all primary app views and feed endpoints exist.');
