from playwright.sync_api import sync_playwright
from pathlib import Path
import json,re
root=Path('/mnt/data/mudra-screen-review'); source=Path('/mnt/data/Mudra-All-Screens.html').read_text(); result=[];errors=[]; checks=[]
source=re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis.com/[^>]+>','',source)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1440,'height':1000});page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(source,wait_until='domcontentloaded');
 # set_content about:blank hash navigation may be browser restricted; verify
 for w in [1440,390,320,1024,768,1280]:
  page.set_viewport_size({'width':w,'height':950})
  for i in range(1,27):
   id=f'{i:03d}';page.evaluate(f"go('{id}')");page.wait_for_function(f"current === '{id}'",timeout=3000)
   a=page.evaluate("({width:document.documentElement.scrollWidth, viewport:innerWidth, html:document.querySelector('#app').innerHTML.length})")
   if a['width']>w+1 or a['html']<100:result.append([w,id,a])
   if w==1440 and i in [1,6,12,17,22,23]:page.screenshot(path=f'/mnt/data/mudra-screen-{id}.png',full_page=False,animations='disabled')
 print('OVERFLOW',result,'ERRORS',errors,flush=True)
 page.set_viewport_size({'width':1440,'height':950});page.evaluate("go('001')");page.wait_for_function("current==='001'");page.locator('input[type=email]').fill('alex@example.com');page.locator('input[type=password]').fill('demo123');page.locator('button[type=submit]').click();page.wait_for_function("current==='006'");checks.append('sign-in demo');page.locator('#review-theme').select_option('Voltage');page.wait_for_function("document.documentElement.dataset.theme==='Voltage'");checks.append('theme switch');page.evaluate("go('007')");page.wait_for_function("current==='007'");page.locator('#doc-search').fill('mutual');assert page.locator('#doc-results .doc-row').count()==2;checks.append('document search');page.evaluate("go('018')");page.wait_for_function("current==='018'");page.get_by_role('button',name='Apply signature').click();page.wait_for_function("current==='017'");assert '2 of 2' in page.locator('#app').inner_text();checks.append('apply typed signature');page.evaluate("go('019')");page.wait_for_function("current==='019'");page.get_by_role('link',name='Finish signing').click();page.wait_for_function("current==='020'");checks.append('submit signing');page.evaluate("go('021')");page.wait_for_function("current==='021'");assert 'Final download unavailable' in page.locator('#app').inner_text();page.get_by_role('button',name='Preview finalized version').click();assert 'Download finalized PDF' in page.locator('#app').inner_text();checks.append('viewer status specimens');print('FLOW TESTS PASSED',checks,errors);b.close()
(root/'test-results.json').write_text(json.dumps({'viewport_render_checks':156,'overflow':result,'runtime_errors':errors,'flow_tests':checks},indent=2))
