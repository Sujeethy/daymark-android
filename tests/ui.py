from playwright.sync_api import sync_playwright
from pathlib import Path
from datetime import datetime
import sys, zipfile
root=Path(__file__).resolve().parent.parent
edition=sys.argv[1] if len(sys.argv)>1 else 'Tracker'
assert edition in ('Shield','Tracker')
out=root/'build'/('ui-'+edition)
out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(root/'dist'/('Daymark-'+edition+'.apk')) as apk:
    assert {'assets/'+name for name in ['app.js','mode.js','ui.js','learning.js','learning.css','index.html','manrope.ttf','style.css','peaks.svg']} <= set(apk.namelist())
    assert 'assets/personal.json' not in apk.namelist()
    for item in apk.namelist():
        if item.startswith('assets/'):
            apk.extract(item,out)
    if edition=='Tracker':
        assert b'Landroid/accessibilityservice/AccessibilityService;' not in apk.read('classes.dex')
        assert b'BIND_ACCESSIBILITY_SERVICE' not in apk.read('AndroidManifest.xml').replace(bytes([0]),b'')
        assert 'res/xml/shield.xml' not in apk.namelist()
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':393,'height':852},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on("console",lambda msg:print(msg.text) if msg.type=='error' else None)
    page.clock.install(time=datetime(2026,12,16,8,50))
    def open_app():
        page.goto((out/'assets/index.html').as_uri())
        page.wait_for_timeout(300)
        page.evaluate("document.fonts.ready")
        assert not errors,errors
    def click(action):
        page.locator('[data-act="'+action+'"]:visible').last.click(timeout=3500)
    def shot(name):
        page.clock.fast_forward(3300)
        page.screenshot(animations='disabled',path=str(out/(name+'.png')))
        assert page.evaluate("document.body.scrollWidth<=window.innerWidth")
    open_app()
    assert page.evaluate('withShield')==(edition=='Shield')
    page.emulate_media(color_scheme='light')
    assert page.evaluate('getComputedStyle(document.documentElement).colorScheme')=='dark'
    assert page.evaluate('getComputedStyle(document.documentElement).backgroundColor')=='rgb(16, 16, 19)'
    shot('start')
    click('do:s0')
    click('do:s3')
    click('do:s2')
    page.clock.fast_forward(125000)
    shot('timer')
    click('do:s2')
    page.reload()
    assert page.evaluate('record(today).values.s2')>=125
    assert page.evaluate('stats(today).learning')>=125
    click('add')
    assert page.evaluate("getComputedStyle(document.querySelector('#modal section')).backgroundColor")=='rgb(29, 29, 34)'
    shot('editor')
    page.fill('#name','Practice Spanish')
    page.select_option('#kind','timer')
    page.fill('#goal','1')
    page.fill('#time','17:30')
    click('save')
    assert page.locator('.routine').count()==7
    page.get_by_role('button',name='Start Practice Spanish').click()
    page.clock.fast_forward(62000)
    assert page.evaluate('stats(today).count')==2
    click('today')
    shot('today')
    click('shield')
    if edition=='Tracker':
        assert 'cannot block apps or websites' in page.locator('#main').inner_text()
        assert not page.locator('[data-act="grant:service"]').count()
    else:
        page.fill('#site','https://www.example.com/video')
        click('siteAdd')
        assert page.evaluate('state.sites[0]')=='example.com'
    shot('shield')
    click('insights')
    shot('insights')
    click('review:2026-12-16')
    shot('review')
    page.fill('#note','Start early')
    click('note')
    click('today')
    page.set_viewport_size({'width':1250,'height':920})
    shot('wide')
    page.set_viewport_size({'width':320,'height':690})
    shot('small')
    click('settings')
    shot('settings')
    click('templates')
    click('clear')
    click('confirm:all')
    assert page.evaluate('state.plan.length')==0
    click('templates')
    click('examples')
    click('example:6')
    click('save')
    page.clock.fast_forward(86400000)
    assert page.evaluate('tasks("2026-12-16").length')==1
    assert page.evaluate('record("2026-12-16").note')=='Start early'
    if edition=='Tracker':
        click('settings')
        assert 'Accessibility' not in page.locator('#modal').inner_text()
        click('close')
    else:
        page.evaluate("""() => {
          state.plan[0].strict=true
          state.plan[0].block='standard'
          state.plan[0].time='23:50'
          state.armed=true
          access.service=true
          render()
        }""")
        assert page.evaluate('locked().length')==0
        page.locator('.action').click()
        assert page.evaluate('locked().length')==1
        page.locator('#main .primary').click()
        assert page.evaluate('locked().length')==1
        click('shield')
        click('siteRemove:0')
        click('arm')
        assert page.evaluate("state.armed && state.sites.length===1")
        click('exit')
        page.fill('#reason','Urgent call')
        click('release')
        assert page.evaluate('locked().length')==1
        page.clock.fast_forward(21000)
        click('release')
        assert page.evaluate('locked().length')==0
    click('today')
    previous=page.evaluate('state.plan[0].id')
    sample=dict(format='daymark-plan-1', name='Example plan', night='21:00',
                buffers=[], problems=[], routines=[dict(
                    name='Read a chapter', icon='book', category='hobby',
                    kind='timer', time='15:00', days='0123456', habit=True,
                    minimum=300, goal=1200, bonus=1800, block='off')])
    page.evaluate("previewPlan('{}')")
    assert page.evaluate('state.plan[0].id')==previous
    page.evaluate("data=>previewPlan(JSON.stringify(data))",sample)
    click('acceptPlan')
    task=page.evaluate("state.plan[0].id")
    click('details:'+task)
    click('offline:'+task)
    page.fill('#offlineMinutes','35')
    click('addMinutes:'+task)
    page.reload()
    assert page.evaluate('value(state.plan[0])===2100 && level(state.plan[0])==="Bonus"')
    if edition=='Shield':
        assert page.evaluate("""() => {
          const task=state.plan[0]
          task.block='standard'
          state.armed=true
          const canBypass=canLog({...task,id:'missing'})
          record(today).values[task.id]=0
          const protectedGoal=!canLog(task)
          task.block='off'
          return !canBypass && protectedGoal && canLog(task)
        }""")
    click('settings')
    click('switchPlan')
    click('switchPlan')
    assert page.evaluate('state.plan[0].id')==previous
    assert page.evaluate('record("2026-12-16").note')=='Start early'
    assert not errors,errors
    browser.close()
    print('UI flows passed')
