from pathlib import Path
from playwright.sync_api import sync_playwright
import re,json
root=Path(__file__).parent
source=re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis.com/[^>]+>','',(root/'Mudra-All-Screens.html').read_text())
errors=[]; overflow=[];checks=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1440,'height':950});page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(source,wait_until='domcontentloaded')
 for w in [1440,1280,1024,768,390,320]:
  page.set_viewport_size({'width':w,'height':950})
  for i in range(1,27):
   id=f'{i:03d}';page.evaluate(f"go('{id}')");page.wait_for_function(f"current === '{id}'",timeout=3000)
   if page.evaluate('document.documentElement.scrollWidth>innerWidth+1'):overflow.append([w,id])
   if i in [10,11,12,13,14]:assert page.locator('.preparation-head .steps').count()==1 and page.locator('.preparation-head .steps a').count()==4
  print('Width checked:',w,flush=True)
 page.set_viewport_size({'width':1440,'height':950});page.evaluate("go('012')");page.wait_for_function("current==='012'")
 assert page.locator('.canvas-area .pdf-tools').count()==1
 assert page.locator('.canvas-area .pdf-tools .zoom-group').count()==1
 assert page.locator('.canvas-area [aria-label="Previous page"]').count()==0
 stage=page.locator('.editor-stage');assert stage.locator('.paper').count()==2
 assert page.evaluate("document.querySelector('#editor-page-2').getBoundingClientRect().top>document.querySelector('#editor-page-1').getBoundingClientRect().bottom")
 assert page.evaluate("document.querySelector('.editor-stage').scrollHeight>document.querySelector('.editor-stage').clientHeight")
 checks+=['four steps in header on preparation views','single top toolbar','two vertically stacked pages; internal scroll']
 widths=lambda:page.locator('.editor-stage .paper').evaluate_all('(els)=>els.map(e=>e.getBoundingClientRect().width)')
 start=widths();page.get_by_role('button',name='Zoom in',exact=True).click();assert all(x>y for x,y in zip(widths(),start));page.get_by_role('button',name='Zoom out',exact=True).click();assert widths()==start
 page.get_by_role('button',name='Fit page width').click();assert widths()[0]==widths()[1];checks.append('zoom controls scale both pages; fit works')
 page.evaluate('zoom=100;applyZoom()');page.get_by_role('button',name='Pages',exact=True).click();page.get_by_role('button',name='Schedule A.pdf · Page 2').click();assert stage.evaluate('(el)=>el.scrollTop')>0;checks.append('Pages panel jumps to page 2')
 stage.evaluate('(el)=>el.scrollTop=0');page.screenshot(path='/mnt/data/Mudra-Editor-Revision.png',animations='disabled');stage.evaluate('(el)=>el.scrollTop=430');page.screenshot(path='/mnt/data/Mudra-Editor-Continuous-Pages.png',animations='disabled')
 page.get_by_role('button',name='Hide bar').click();assert page.locator('#review').evaluate('(el)=>getComputedStyle(el).display')=='none';page.screenshot(path='/mnt/data/Mudra-Editor-Clean.png',animations='disabled');checks.append('review bar hidden; canvas uses available height')
 page.get_by_role('button',name='Show review bar').click();page.evaluate("go('010')");page.wait_for_function("current==='010'");page.screenshot(path='/mnt/data/Mudra-Upload-Revision.png',animations='disabled')
 b.close()
result={'viewport_render_checks':156,'page_overflow':overflow,'runtime_errors':errors,'targeted_checks':checks}
(root/'revision-test-results.json').write_text(json.dumps(result,indent=2));print(result);assert not errors and not overflow
