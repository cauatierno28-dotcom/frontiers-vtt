# Regressão móvel isolada: requer Playwright para Python e Chromium.
from playwright.sync_api import sync_playwright, expect
import math
import os
from urllib.parse import urlparse
origin = os.environ.get("VTT_URL", "http://127.0.0.1:3000")
assert urlparse(origin).hostname in {"127.0.0.1", "localhost", "::1"}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),args=['--no-sandbox'])
    c=browser.new_context(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
    p=c.new_page()
    p.set_default_timeout(6000)
    p.goto(origin)
    p.locator('[data-toggle=create]').tap()
    p.locator('#form-create [name=player]').fill('Teste mobile')
    p.locator('#form-create [type=submit]').tap()
    p.locator('#created-enter').tap()
    expect(p.locator('#stage')).to_be_visible()
    p.locator('#empty-map-actions').get_by_text('Grade vazia',exact=False).click()
    p.evaluate("""async () => {
      const stage=document.querySelector('#stage').getBoundingClientRect();
      const map=document.querySelector('#world').getBoundingClientRect();
      const zoom = new DOMMatrix(getComputedStyle(document.querySelector('#world')).transform).a; await App.api('token.add',{name:'Teste',x:(stage.left+stage.width/2-map.left)/zoom,y:(stage.top+stage.height/2-map.top)/zoom,size:64,layer:'tokens'});
    }""")
    tok=p.locator('.token').first
    expect(tok).to_be_visible()
    sess=c.new_cdp_session(p)
    requests=[]
    p.on('request',lambda r: requests.append(r.post_data_json['payload']) if r.method=='POST' and isinstance(r.post_data_json,dict) and r.post_data_json.get('type')=='token.move' else None)
    def pos():
      b=tok.bounding_box(); return round(b['x']+b['width']/2),round(b['y']+b['height']/2)
    def touch(event,*pnts):
      sess.send('Input.dispatchTouchEvent',{'type':event,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in pnts]})
    x,y=pos()
    assert 0<x<390 and 60<y<780,(x,y)
    w=tok.bounding_box()['width']
    touch('touchStart',(1,x,y))
    touch('touchMove',(1,x+12,y))
    touch('touchStart',(1,x+12,y),(2,x+70,y+35))
    touch('touchMove',(1,x-10,y-10),(2,x+125,y+55))
    touch('touchEnd')
    p.wait_for_timeout(180)
    assert tok.bounding_box()['width']>w+3,(w,tok.bounding_box())
    assert not requests,requests
    x,y=pos()
    touch('touchStart',(3,x,y)); touch('touchMove',(3,x+25,y+10));touch('touchCancel')
    p.wait_for_timeout(150)
    assert pos()==(x,y) and not requests,(pos(),requests)
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+25,y+10)
    p.keyboard.press('Escape');p.mouse.up()
    p.wait_for_timeout(150)
    assert pos()==(x,y) and not requests,(pos(),requests)
    p.evaluate("window.addEventListener('pointerdown', e => { window.testPointerId = e.pointerId; }, {capture:true, once:true})")
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+25,y+10)
    tok.evaluate("el => el.releasePointerCapture(window.testPointerId)")
    p.mouse.move(x+26,y+10);p.mouse.up()
    p.wait_for_timeout(150)
    assert pos()==(x,y) and not requests,(pos(),requests)
    p.touchscreen.tap(x,y)
    btn=p.get_by_role('button',name='Mover por toque')
    expect(btn).to_be_visible()
    btn.tap()
    p.touchscreen.tap(x+47,y+64)
    p.wait_for_timeout(250)
    assert len(requests)==1,requests
    assert pos()!=(x,y),(pos(),requests)
    print('PASS pinch zoom without token move, interrupted drag, Escape, lost capture, and mobile tap-to-move')
