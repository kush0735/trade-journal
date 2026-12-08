import threading, http.server, functools
from playwright.sync_api import sync_playwright
h=functools.partial(http.server.SimpleHTTPRequestHandler, directory='/tmp/mockdist')
h.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8766),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':900})
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8766/#trades'); pg.wait_for_selector('.tbl')
    pg.click('text=+ Add trade'); pg.wait_for_selector('#entryf')
    pg.select_option('[name=root]','MNQ'); pg.click('button[data-act=dir][data-v=Short]')
    pg.fill('[name=ep]','21500'); pg.fill('[name=et]','2026-12-08T09:45:10')
    pg.fill('[name=xq]','1'); pg.fill('[name=xp]','21450'); pg.fill('[name=xt]','2026-12-08T10:05')
    pg.click('[data-act=addexit]'); r=pg.locator('.xrow').nth(1)
    r.locator('[name=xq]').fill('1'); r.locator('[name=xp]').fill('21400'); r.locator('[name=xt]').fill('2026-12-08T10:20')
    print('preview:',pg.inner_text('#entryprev'))
    pg.screenshot(path='/tmp/entry.png',full_page=True)
    pg.click('button[type=submit]'); pg.wait_for_selector('.facts')
    print('trade:',pg.inner_text('.thead h1'),'|',pg.inner_text('.panel b >> nth=0'),'| hash',pg.evaluate('location.hash'))
    pg.click('text=Edit trade'); pg.wait_for_selector('#entryf'); pg.fill('[name=ep]','21510'); pg.click('button[type=submit]'); pg.wait_for_selector('.facts')
    print('after edit:',pg.inner_text('.panel b >> nth=0'))
    pg.goto('http://127.0.0.1:8766/#trades'); pg.wait_for_selector('.tbl'); print('rows',pg.locator('tr[data-go]').count())
    b.close()
print('errors',errs)
