import fs from 'node:fs/promises';
const names = ['index.html','app.js','charts.js','style.css',
  'fonts/Vazirmatn-Variable.woff2','fonts/Vazirmatn-OFL.txt','CapitalPulse-Opening-Template.xlsx'];
const assets = {};
for (const name of names) assets[name] = (await fs.readFile('web/'+name)).toString('base64');
const modules = ['xlsx','finance','archive'];
const parts = [];
for (const module of modules) {
  parts.push((await fs.readFile('lib/'+module+'.js','utf8')).replace(/^import .*;$/gm,'').replace(/^export /gm,''));
}
const worker = await fs.readFile('worker.js','utf8');
await fs.mkdir('dist/server',{recursive:true});
await fs.mkdir('dist/.openai',{recursive:true});
await fs.rm('dist/.openai/hosting.json',{force:true});
try { await fs.copyFile('.openai/hosting.json','dist/.openai/hosting.json'); }
catch(e) { if(e.code!=='ENOENT')throw e; }

await fs.writeFile('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+parts.join('\n')+'\n'+worker);
