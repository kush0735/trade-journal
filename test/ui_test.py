import sys, threading, http.server, functools, os
from playwright.sync_api import sync_playwright
d='/tmp/mockdist'
h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=d)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8765),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w,name in ((1280,'desk'),(390,'phone')):
        pg=b.new_page(viewport={'width':w,'height':900})
        pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.goto('http://127.0.0.1:8765/#dashboard'); pg.wait_for_selector('.kpis')
        print(name,'net:',pg.inner_text('.hero h1'),'| kpi:',pg.inner_text('.kpi b'))
        pg.screenshot(path=f'/tmp/{name}-dash.png',full_page=False)
        pg.goto('http://127.0.0.1:8765/#trades'); pg.wait_for_selector('.tbl'); print(name,'rows',pg.locator('tr[data-go]').count())
        pg.click('tr[data-go] >> nth=0'); pg.wait_for_selector('.facts')
        pg.click('button.chip[data-f=grade] >> nth=0'); pg.fill('textarea[data-f=notes]','Clean entry at OB'); pg.wait_for_timeout(1200)
        pg.set_input_files('input[data-up=reviews]','/home/claude/trade-journal/public/icon-512.png'); pg.wait_for_selector('.shot img[src^=blob]',timeout=5000)
        print(name,'writes',pg.evaluate('window.__writes'),'shots',pg.locator('.shot').count())
        pg.screenshot(path=f'/tmp/{name}-trade.png',full_page=True)
        pg.goto('http://127.0.0.1:8765/#settings'); pg.wait_for_selector('#setf')
        pg.goto('http://127.0.0.1:8765/#import'); pg.wait_for_selector('[data-drop=csv]')
        pg.close()
    b.close()
print('errors:',errs)
