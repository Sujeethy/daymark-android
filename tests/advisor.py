from datetime import datetime
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

root=Path('build/ui-'+sys.argv[1])
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':393,'height':852},reduced_motion='reduce')
    page.set_default_timeout(8000)
    page.set_default_navigation_timeout(45000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.clock.install(time=datetime(2030,1,7,12,0))
    page.goto((root/'assets/index.html').resolve().as_uri(),wait_until='networkidle')
    js=page.evaluate
    def click(a):
        page.locator('[data-act="'+a+'"]:visible').last.click()
        assert not errors,errors
    def shot(n):
        page.evaluate("document.getElementById('toast').hidden=true")
        page.screenshot(path=str(root/(n+'.png')),animations='disabled')
        assert js('document.body.scrollWidth<=innerWidth')
    js("""()=>{
      state.since=shift(today,-14)
      state.archives=[{from:state.since,to:today,plan:clone(state.plan)}]
      for(let i=1;i<=14;i++){
        const d=shift(today,-i),h=state.history[d]=newDay()
        h.values.s2=3600
        if(![2,4,6,8].includes(i))h.values.s1=1200
        if(i===3||i===5)h.sessions=[{id:'s1',start:+new Date(d+'T18:30'),seconds:1200}]
      }
      Object.assign(record(today),{pause:{id:'s2',limit:3600},values:{s2:900},
        sessions:[{id:'s2',title:'Study',start:+new Date(today+'T11:40'),seconds:900,interruptions:0,notes:'Resume at chapter 12'}]})
      state.busy={[shift(today,1)]:[{start:1080,end:1200}]}
      persist();render()
    }""")
    click('plan')
    click('busy')
    click('askCalendar')
    js("busyResult([[+new Date(today+'T12:45'),+new Date(today+'T13:45')]])")
    assert js("blocksFor(today)[0].start===765")
    click('advise')
    assert js('draftPlan.preview.choices[0].t.id==="s2"&&draftPlan.preview.choices[0].length===45')
    shot('advice')
    click('acceptAdvice')
    assert js("dayTime(find('s1'))>='13:45'")
    assert 'Resume at chapter 12' in page.locator('.horizon').inner_text()
    click('queueStart')
    page.clock.fast_forward(600000)
    click('takeBreak:s2')
    click('startRest:s2,5')
    page.reload()
    page.clock.fast_forward(300500)
    click('restDone:resume')
    assert 'Resume at chapter 12' in page.locator('#main').inner_text()
    assert js("state.session.start+(state.session.limit-state.session.base)*1000<=+new Date(today+'T12:45')")
    page.clock.fast_forward(1801000)
    assert js('!state.session&&value(find("s2"))<=3300&&value(find("s2"))>3250')
    shot('recovery')
    click('recover:s2')
    assert js("dayTime(find('s2'))==='13:45'")
    assert 'has passed' not in page.locator('#main').inner_text() and not page.locator('[data-act="recover:s2"]').count()
    page.clock.fast_forward(3600000)
    click('queueStart')
    page.clock.fast_forward(380000)
    assert js('value(find("s2"))===3600')
    click('insights')
    click('trialPreview')
    click('runTrial')
    assert js("state.trial.dates.length===6")
    js("()=>{for(const d of state.trial.dates){state.history[d]=newDay();state.history[d].values.s1=1200}persist()}")
    page.clock.fast_forward(86400000*8)
    click('insights')
    assert '6 / 6' in page.locator('.experiment').inner_text()
    assert '+29 percentage points' in page.locator('.experiment').inner_text()
    shot('evidence')
    click('endTrial')
    click('trialHistory')
    assert '6 / 6' in page.locator('#modal').inner_text()
    assert not errors,errors
    browser.close()
    print('Calendar constraints, recovery, exact totals and experiment outcome passed')
