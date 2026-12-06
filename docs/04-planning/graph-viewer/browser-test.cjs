const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(()=>document.querySelector('#graph').dataset.nodes);
  const count=()=>page.locator('#graph').getAttribute('data-nodes').then(Number);
  const initial=await count();assert.equal(initial,8);
  assert.ok(await page.locator('h1').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)<=18),'compact heading');
  assert.ok(await page.locator('#graph').evaluate(e=>e.clientHeight>=650),'desktop graph space');
  assert.ok(await page.locator('#search').evaluate(e=>e.clientHeight>=28),'usable control height');
  await page.locator('#search').fill('WP-0402');
  await page.locator('#records button').first().click();
  assert.ok(await count()>initial);
  assert.match(await page.locator('#detail').innerText(),/WP-0402/);
  await page.getByRole('button',{name:'Explore connected records'}).click();
  assert.equal(await page.locator('#view').inputValue(),'impact');
  assert.ok(await count()>1);
  await page.locator('#depth').selectOption('2');
  await page.locator('#edge').selectOption('depends_on');
  await page.getByRole('button',{name:'Zoom in'}).click();
  await page.getByRole('button',{name:'Zoom out'}).click();
  await page.getByRole('button',{name:'Reset'}).click();
  assert.equal(await count(),initial);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.locator('#graph').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile horizontal overflow');
  await page.getByRole('link',{name:'Architecture diagrams'}).click();
  assert.equal(await page.locator('.diagram-card').count(),7);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'architecture mobile overflow');
  for(const name of ['system','frontend','backend','identity','recipient','finalization','deployment']){
   const res=await page.request.get('http://127.0.0.1:8765/'+name+'.architecture.html');assert.equal(res.status(),200);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: overview, search, expansion, impact, filters, zoom, reset, mobile width and diagram availability');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
