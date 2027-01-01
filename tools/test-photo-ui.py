import io, json, threading, tempfile, subprocess, os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
http=ThreadingHTTPServer(('127.0.0.1',18755),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
threading.Thread(target=http.serve_forever,daemon=True).start()
buf=io.BytesIO()
Image.new('RGB',(320,480),'orange').save(buf,'JPEG')
photo=buf.getvalue()
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':int(os.environ.get('TEST_WIDTH','390')),'height':844},service_workers='block')
    page.add_init_script("localStorage.setItem('pawndesk_token','fixture')")
    page.route('**/limits',lambda r:r.fulfill(json={'ok':True,'shopAuthorized':True,'ebay':{'sold':True}}))
    frame_counts=[]
    def identify(route):
        frame_counts.append(len(route.request.post_data_json['frames']))
        route.fulfill(status=202,json={'job':'00000000-0000-0000-0000-000000000000'})
    page.route('**/photo/identify',identify)
    page.route('**/photo/job/*',lambda r:r.fulfill(json={'items':[{'name':'portable Bluetooth speaker','brand':'Turtlebox','model':'Ranger','evidence':'Tall orange Ranger','tag_price':'25'}]}))
    page.route('**/photo/research',lambda r:r.fulfill(status=202,json={'lookup':'a'*64}))
    page.route('**/photo/research/*',lambda r:r.fulfill(json={'offers':[{'title':'Turtlebox Ranger orange','shop':'Retail','kind':'Asking','condition':'New','price':250,'url':'https://example.com/ranger'}]}))
    comps=[{'what':'Turtlebox Ranger speaker '+str(i),'soldPrice':v,'price':v,'currency':'USD','cond':'Used','when':'2026-12-30','url':'https://www.ebay.com/itm/'+str(100000000+i)} for i,v in enumerate([100,110,120,130])]
    comps.append({'what':'Turtlebox Original Gen 2 speaker','price':500,'cond':'Used','when':'2026-12-30','url':'https://www.ebay.com/itm/100000009'})
    page.route('**/ebay',lambda r:r.fulfill(json={'ok':True,'basis':'sold','source':'soldcomps','comps':comps}))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:18755/')
    page.set_input_files('#photoFile',{'name':'speaker.jpg','mimeType':'image/jpeg','buffer':photo})
    page.wait_for_selector('#photoAsk')
    page.wait_for_function("document.querySelector('#photoSale')?.textContent!=='—'")
    assert 'Turtlebox' in page.inner_text('.photoName')
    assert page.locator('#photoAsk').input_value()=='25'
    assert 'BUY' in page.inner_text('#photoVerdict')
    assert page.locator('#photoLog').is_visible()
    page.fill('#photoAsk','50')
    assert page.locator('#photoProfit').inner_text() != '—'
    page.screenshot(path=str(Path(tempfile.gettempdir())/'pawn-photo-main.png'))
    page.locator('#photoDetails summary').click()
    assert '4 matching sold listings' in page.inner_text('#photoDetails')
    assert 'Original Gen 2' not in page.inner_text('#photoDetails')
    page.fill('#photoFees','5')
    page.click('#photoLog')
    page.wait_for_selector('.logList')
    data=json.loads(page.evaluate("localStorage.getItem('pawnDeskDeals')"))
    assert data[0]['itemName'].startswith('Turtlebox') and data[0]['model']=='Ranger'
    assert data[0]['loan']==50 and data[0]['expenses']==5
    page.locator('nav:visible [data-tab="price"]').first.click()
    page.unroute('**/ebay')
    page.route('**/ebay',lambda r:r.fulfill(json={'ok':True,'basis':'sold','source':'soldcomps','comps':[]}))
    page.set_input_files('#photoFile',{'name':'speaker.jpg','mimeType':'image/jpeg','buffer':photo})
    page.wait_for_function("document.querySelector('.photoDesk [role=status]')?.textContent.includes('complete')")
    assert page.locator('#photoSale').inner_text()=='—'
    page.set_input_files('#photoFile',[{'name':f'{i}.jpg','mimeType':'image/jpeg','buffer':photo} for i in range(2)])
    page.wait_for_selector('#photoAsk')
    assert frame_counts[-1]==2
    page.fill('#photoAsk','36.50')
    page.click('#photoEvaluate')
    page.fill('#photoSell','100')
    page.wait_for_function("document.querySelector('.photoDesk [role=status]')?.textContent.includes('complete')")
    assert page.input_value('#photoAsk')=='36.50'
    assert page.input_value('#photoSell')=='100'
    assert 'Your estimate' in page.inner_text('#photoVerdict')
    page.locator('#photoBack').click()
    page.route('**/photo/barcode',lambda r:r.fulfill(json={'codes':['123456789012']}))
    page.route('**/photo/barcode-lookup',lambda r:r.fulfill(json={'offers':[{'title':'Turtlebox Ranger speaker'}]}))
    page.set_input_files('#photoBarcode',{'name':'barcode.jpg','mimeType':'image/jpeg','buffer':photo})
    page.wait_for_selector('[data-photo-choice]')
    assert '123456789012' in page.inner_text('.photoDesk')
    page.locator('[data-photo-choice]').click()
    assert 'Turtlebox Ranger' in page.inner_text('.photoName')
    page.locator('#photoBack').click()
    clip=Path(tempfile.gettempdir())/'pawn-photo-test.mp4'
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','lavfi','-i','color=c=orange:s=160x160:d=1','-c:v','libx264','-pix_fmt','yuv420p',str(clip)],check=True)
    page.set_input_files('#photoFile',str(clip))
    page.wait_for_selector('#photoAsk')
    assert frame_counts[-1]==3
    assert page.locator('#photoLog').is_hidden()
    page.locator('nav:visible [data-tab="log"]').first.click()
    page.locator('summary').filter(has_text='Saved Scout searches').click()
    saved={'version':1,'items':[{'product':'Saved Ooni','time':1700000000000,'cost':'23','rows':[]}]}
    page.set_input_files('#importPhotoHistory',{'name':'scout.json','mimeType':'application/json','buffer':json.dumps(saved).encode()})
    page.wait_for_selector('[data-saved-photo]')
    page.set_input_files('#importPhotoHistory',{'name':'scout.json','mimeType':'application/json','buffer':json.dumps(saved).encode()})
    page.wait_for_function("document.querySelector('#photoHistory [role=status]')?.textContent.includes('0 saved')")
    assert len(json.loads(page.evaluate("localStorage.getItem('pawndesk_photo_history')")))==1
    assert len(json.loads(page.evaluate("localStorage.getItem('pawnDeskDeals')")))==1
    page.locator('[data-saved-photo]').click()
    assert 'Saved Ooni' in page.inner_text('.photoName')
    assert page.locator('#photoAsk').input_value()=='23'
    assert page.locator('#photoSale').inner_text()=='—'
    assert not errors,errors
    print('PASS photo identification, exact-model sold prices, asking input, expenses and deal log')
    browser.close()
http.shutdown()
