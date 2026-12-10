import threading, http.server, functools
from playwright.sync_api import sync_playwright
h=functools.partial(http.server.SimpleHTTPRequestHandler, directory='/tmp/mockdist')
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8766),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w,name in ((1280,'desk'),(390,'phone')):
        ctx=b.new_context(viewport={'width':w,'height':900},color_scheme='dark'); pg=ctx.new_page()
        pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.goto('http://127.0.0.1:8766/#review'); pg.wait_for_selector('.gradebox',timeout=8000)
        print(name, pg.inner_text('.vhead')[:200].replace('\n',' | '))
        pg.screenshot(path=f'/tmp/rv-{name}.png',full_page=True)
        if name=='desk':
            pg.select_option('select[data-ui=rvRange]','all'); pg.wait_for_selector('.gradebox')
            pg.click('input[data-act=rvrule] >> nth=0'); pg.wait_for_selector('.mini svg')
            pg.click('button[data-act=rvadopt] >> nth=0'); pg.wait_for_timeout(300)
            print('adopted:', pg.locator('.tag.g').count(), '| leaks', pg.locator('.find.b').count(),'edges',pg.locator('.find.g').count(),'fb',pg.locator('.fb').count())
            print(pg.inner_text('.modelbox')[:400])
            pg.screenshot(path='/tmp/rv-all.png',full_page=True)
            pg.select_option('select[data-ui=rvRange]','lweek'); pg.wait_for_selector('.gradebox')
    b.close()
print('errors:',errs)
