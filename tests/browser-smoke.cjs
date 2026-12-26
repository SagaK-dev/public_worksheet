const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'worksheet-browser-'));
const marker = 'WORKSHEET_SMOKE_' + process.pid;

try {
  for (const dir of ['assets', 'scripts', 'vendor']) fs.cpSync(path.join(root, dir), path.join(tmp, dir), {recursive:true});
  fs.copyFileSync(path.join(root,'site.json'),path.join(tmp,'site.json'));
  fs.mkdirSync(path.join(tmp,'materials','数学'),{recursive:true});
  fs.mkdirSync(path.join(tmp,'materials','英語'),{recursive:true});
  fs.mkdirSync(path.join(tmp,'posts'));
  fs.writeFileSync(path.join(tmp,'materials','数学','二次関数.pdf'),'synthetic fixture only');
  fs.writeFileSync(path.join(tmp,'materials','英語','英単語.pdf'),'synthetic fixture only');
  const build = spawnSync(process.execPath, [path.join(tmp,'scripts','build.mjs')], {encoding:'utf8'});
  assert.equal(build.status,0,build.stderr);
  const file=path.join(tmp,'dist','index.html');
  const js='window.addEventListener("DOMContentLoaded",()=>('+function(marker){
    const check=(condition,message)=>{if(!condition)throw new Error(message);};
    try {
      const controls = document.querySelector('[data-filter-controls]');
      const search = document.querySelector('#material-search');
      const visible = () => [...document.querySelectorAll('[data-material]')].filter(e=>!e.hidden);
      const count = document.querySelector('.result-count');
      const noResults = document.querySelector('.no-results');
      check(!controls.hidden && visible().length===2,'initial list');
      document.querySelector('[data-filter-category="数学"]').click();
      check(visible().length===1 && visible()[0].dataset.category==='数学','category filter');
      check(count.textContent==='1件の資料','count');
      search.value='不存在';search.dispatchEvent(new Event('input'));
      check(visible().length===0 && !noResults.hidden,'empty search');
      search.value='';search.dispatchEvent(new Event('input'));
      check(visible().length===1 && noResults.hidden,'clear search');
      document.querySelector('[data-filter-all]').click();
      check(visible().length===2,'all categories');
      search.value='英単語';search.dispatchEvent(new Event('input'));
      check(visible().length===1 && visible()[0].dataset.category==='英語','text search');
      document.documentElement.setAttribute('data-browser-smoke',marker+'_PASS');
    }catch(error){document.documentElement.setAttribute('data-browser-error',error.message);}
  }.toString()+')('+JSON.stringify(marker)+'));';
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/<\/body>/i,'<script>'+js+'</script></body>'));
  const result=spawnSync(process.env.CHROME_BIN||'google-chrome',[
    '--headless','--no-sandbox','--disable-gpu','--disable-background-networking',
    '--disable-dev-shm-usage','--no-first-run','--user-data-dir='+path.join(tmp,'profile'),
    '--host-resolver-rules=MAP * ~NOTFOUND','--dump-dom',pathToFileURL(file).href
  ],{encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024});
  assert.equal(result.status,0,result.error||result.stderr);
  assert.ok(result.stdout.includes('data-browser-smoke="'+marker+'_PASS"'),
    result.stdout.match(/data-browser-error="[^"]*"/)?.[0]||'browser probe did not execute');
  console.log('Chrome generated-site filter/search smoke PASS');
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }
