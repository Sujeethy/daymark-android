from playwright.sync_api import sync_playwright
from pathlib import Path
from datetime import datetime
import os
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':393,'height':852},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on("console",lambda msg:print(msg.text) if msg.type=='error' else None)
    page.clock.install(time=datetime(2026,12,16,8,50))
    def open_app():
        page.goto((root/'assets/index.html').as_uri())
        page.wait_for_timeout(300)
        page.evaluate("document.fonts.ready")
        assert not errors,errors
    def click(action):
        page.locator('[data-act="'+action+'"]:visible').last.click(timeout=3500)
    def shot(name):
        page.screenshot(path=str(root/'build'/(name+'.png')))
        assert page.evaluate("document.body.scrollWidth<=window.innerWidth")
    open_app()
    shot('start')
    click('do:s0')
    click('do:s3')
    click('do:s2')
    page.clock.fast_forward(125000)
    shot('timer')
    click('do:s2')
    page.reload()
    assert page.evaluate('record(today).values.s2')>=125
    click('add')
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
    page.fill('#site','https://www.example.com/video')
    click('siteAdd')
    assert page.evaluate('state.sites[0]')=='example.com'
    shot('shield')
    click('insights')
    shot('insights')
    click('review:2026-12-16')
    page.fill('#note','Start early')
    click('note')
    click('today')
    page.set_viewport_size({'width':1250,'height':920})
    shot('wide')
    page.set_viewport_size({'width':320,'height':690})
    shot('small')
    click('settings')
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
    page.evaluate("""() => {
      state.plan[0].strict=true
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
    assert not errors,errors
    browser.close()
    print('UI flows passed')


