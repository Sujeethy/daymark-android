from pathlib import Path
from datetime import datetime
from playwright.sync_api import sync_playwright
import sys
root=Path('build/ui-'+sys.argv[1])
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    p=browser.new_page(viewport={'width':393,'height':852},reduced_motion='reduce')
    p.set_default_timeout(7000)
    p.set_default_navigation_timeout(30000)
    p.clock.install(time=datetime(2030,1,6,7,0))
    p.goto((root/'assets/index.html').resolve().as_uri(),wait_until='networkidle')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    js=p.evaluate
    def click(action):
        p.locator('[data-act="'+action+'"]:visible').last.click()
        assert not errors,errors
    js("""()=>{
      state.busy={}
      for(let i=1;i<=35;i++){
        const d=shift(today,i)
        state.busy[d]=[{start:480,end:i%7===0?775:545},{start:650,end:690}]
      }
      persist()
    }""")
    click('plan')
    click('weekOptions')
    p.fill('#early','08:00')
    p.fill('#late','13:00')
    p.locator('summary').first.click()
    p.select_option('#ps2','high')
    p.fill('#ds2','12:45')
    click('weekPreview')
    p.screenshot(path=str(root/'week.png'))
    click('weekApply')
    click('weekUndo')
    assert js('!Object.keys(state.guided).length && !Object.keys(state.weekBlocks).length')
    for w in range(5):
        click('plan')
        click('repeatWeek')
        assert 'Calendar unavailable' in p.locator('#modal').inner_text()
        click('weekApply')
        if w==0:
            js("state.busy[selected].push({start:545,end:605});render()")
            assert js("targetBy(find('s2'),selected).priority==='high'")
            assert 'No open slot' in p.locator('#main').inner_text()
            js('state.busy[selected][1].end=655;render()')
            click('repair:s2')
            assert js("dayTime(find('s2'),selected)!=='09:05'")
        js("""()=>{
          for(const d of weekDates()){
            const {planned,outside}=state.weekBlocks[d]
            const ids=[...planned,...outside].map(x=>x.id)
            if(new Set(ids).size!==2||ids.length!==2)throw Error('duplicate or lost timer')
            for(const x of planned){
              if(x.from<480||x.until>780||x.id==='s2'&&x.until>765)throw Error('deadline violation')
              if(blocksFor(d).some(b=>b.end>x.from&&b.start<x.until))throw Error('calendar collision')
              if(planned.some(y=>y!==x&&x.from<y.until+5&&x.until+5>y.from))throw Error('overlap')
              if(dayTime(find(x.id),d)!==hhmm(x.from))throw Error('reminder mismatch')
            }
            for(const x of outside)if(!skipped(find(x.id),d))throw Error('unmarked defer')
            const h=state.history[d]=newDay()
            h.note='Keep this note'
            if(!outside.some(x=>x.id==='s2')&&date(d).getDay()!==3)h.values.s2=3600
          }
          persist()
        }""")
        p.clock.fast_forward(7*86400000)
        p.reload()
        assert js("record(today).note==='Keep this note'")
        assert not errors,errors
    click('insights')
    p.locator('summary').first.click()
    text=p.locator('details').first.inner_text()
    assert 'Missed' in text and 'Completed' in text and 'Deferred' in text,text[:300]
    assert js("Object.keys(state.weekBlocks).length===35")
    click('impact')
    for i,d in enumerate(js('impactData().weeks')):
        click('diary:'+d)
        p.fill('#beforeM','60')
        p.fill('#afterM','90' if i==0 else '20')
        click('saveDiary:'+d)
        if i==0:assert '30 min more' in p.locator('#modal').inner_text()
    assert js('impactData().saved===90')
    p.reload()
    assert js('impactData().recorded.length===4')
    assert not errors,errors
    print('35 simulated dates, priority outcomes, conflict and persistence checks passed')
    browser.close()
