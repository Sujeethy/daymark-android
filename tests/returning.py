from pathlib import Path
from playwright.sync_api import sync_playwright
from datetime import datetime
import sys

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    p=browser.new_page(viewport={'width':393,'height':852},reduced_motion='reduce')
    p.set_default_timeout(4500)
    p.set_default_navigation_timeout(30000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    root=Path('build/ui-'+sys.argv[1])
    p.clock.install(time=datetime(2026,12,21,6,31))
    p.goto((root/'assets/index.html').resolve().as_uri(),wait_until='networkidle')
    js=p.evaluate
    def click(a):
        p.locator('[data-act="'+a+'"]:visible').last.click()
    def snap(n):
        p.screenshot(path=str(root/(n+'.png')),animations='disabled')
        assert js('document.body.scrollWidth<=innerWidth')
    click('skip:s1')
    assert js('skipped(find("s1"))&&!done(find("s1"))')
    click('restore:s1')
    click('do:s1')
    click('capture')
    p.fill('#scratch','Finish the last set')
    click('saveScratch:'+str(js('state.session.start')))
    p.clock.fast_forward(480000)
    click('do:s1')
    p.reload()
    assert 'Finish the last set' in p.locator('.horizon').inner_text()
    assert 'Resume' in p.locator('.horizon').inner_text()
    snap('paused')
    click('continue:s1')
    click('takeBreak:s1')
    click('startRest:s1,5')
    saved=js('value(find("s1"))')
    p.reload()
    p.clock.fast_forward(301000)
    assert js('value(find("s1"))')==saved
    assert 'Resume timer' in p.locator('.horizon').inner_text()
    click('restDone:resume')
    p.clock.fast_forward(721000)
    assert js('!state.session&&value(find("s1"))===1200')
    assert 'Session saved' in p.locator('#main').inner_text()
    snap('receipt')
    click('startRest:s1,5')
    p.reload()
    p.clock.fast_forward(301000)
    assert 'Resume' not in p.locator('.horizon').inner_text()
    click('restDone')
    p.clock.fast_forward(17*3600000-600000)
    assert 'Close out today' in p.locator('.horizon').inner_text()
    snap('late')
    click('tomorrow')
    assert js('selected===shift(today,1)')
    assert not errors,errors
    browser.close()
    print('Returning user checks passed')
