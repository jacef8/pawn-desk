"""The photo screen, start to finish, with made-up answers. Run: python3 tools/test-photo-ui.py
Set PAWN_BROWSER to a Chromium path, PAWN_SHOTS to a folder to keep pictures."""
import base64, glob, io, json, os, re, threading, time
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
http=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
threading.Thread(target=http.serve_forever,daemon=True).start()
SITE='http://127.0.0.1:%d/'%http.server_port
SHOTS=os.getenv('PAWN_SHOTS')
REAL=os.getenv('PAWN_PHOTO')
def jpg(color='orange'):
    if REAL:return Path(REAL).read_bytes()
    out=io.BytesIO();Image.new('RGB',(900,1200),color).save(out,'JPEG');return out.getvalue()
def file(name='a.jpg',color='orange'):return {'name':name,'mimeType':'image/jpeg','buffer':jpg(color)}
FRESH=(date.today()-timedelta(days=9)).isoformat()
JOB='00000000-0000-0000-0000-00000000000'
RANGER=dict(name='Ranger portable speaker',brand='Turtlebox',model='Ranger',size='',category='elec',condition='good',condition_evidence='small scuff',missing_parts='',tag_price='25',reader_note='Both AIs agree on this item.')
def sold(*prices,title='Turtlebox Ranger speaker'):
    return [dict(what=title,price=v,currency='USD',cond='Used',when=FRESH,url='https://www.ebay.com/itm/%d'%(100000000+i)) for i,v in enumerate(prices)]

def page_for(browser,width=390):
    page=browser.new_page(viewport={'width':width,'height':844},service_workers='block')
    page.add_init_script("localStorage.setItem('pawndesk_token','fixture')")
    page.route(re.compile(r'^https://'),lambda r:r.abort())
    page.errors=[];page.sent=[];page.on('pageerror',lambda e:page.errors.append(str(e)))
    page.answer={'items':[RANGER],'barcodes':[]};page.hold=False;page.comps=sold(100,110,120,130)
    page.asks=[dict(title='Turtlebox Ranger new',price=p,condition='Used',kind='Asking',url='https://www.ebay.com/itm/20000000%d'%i) for i,p in enumerate((140,160))]
    page.offers=[dict(title='Turtlebox Ranger',shop='Academy',kind='Asking',condition='New',price=250,url='https://example.com/ranger',variant_match='exact',match_level='same_product')]
    page.gun=None
    page.route('**/limits',lambda r:r.fulfill(json={'ok':True,'shopAuthorized':True,'gunComps':True,'ebay':{'sold':True}}))
    def start(n,keep=False):
        def go(r):
            if keep:page.sent.append(r.request.post_data_json)
            r.fulfill(status=202,json={'job':JOB+str(n)})
        return go
    page.route('**/photo/identify',start(1,True));page.route('**/photo/match',start(2));page.route('**/photo/asking',start(3))
    def job(r):
        n=r.request.url[-1]
        if n=='1':
            if page.hold:return r.fulfill(status=202,json={'job':JOB+'1','stage':'item','codes':[]})
            if 'fail' in page.answer:return r.fulfill(status=502,json={'detail':page.answer['fail']})
            return r.fulfill(json=page.answer)
        r.fulfill(json={'match':None} if n=='2' else {'offers':page.asks})
    page.route('**/photo/job/*',job)
    page.route('**/photo/research',lambda r:r.fulfill(json={'offers':page.offers}))
    page.route('**/ebay',lambda r:r.fulfill(json={'ok':True,'basis':'sold','source':'soldcomps','comps':page.comps}))
    page.route('**/gun-comps?*',lambda r:r.fulfill(json=page.gun or {'ok':False}))
    page.goto(SITE);page.wait_for_selector('#photoFile',state='attached')
    return page
def pick(page,*files):page.set_input_files('#photoFile',list(files))
def settled(page):page.wait_for_function("document.querySelector('#photoFound')&&!document.querySelector('.spin')")
def text(page,q):return page.inner_text(q)
def shot(page,name,full=False):
    if not SHOTS:return
    if full:
        h=page.evaluate("document.querySelector('#view').scrollHeight+200");size=page.viewport_size
        page.set_viewport_size({'width':size['width'],'height':max(844,h)});page.wait_for_timeout(200);page.screenshot(path=f'{SHOTS}/{name}.png');page.set_viewport_size(size)
    else:page.wait_for_timeout(200);page.screenshot(path=f'{SHOTS}/{name}.png')
def fits(page):assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),'sideways scroll'

def test_result(b):
    p=page_for(b);p.hold=True;pick(p,file())
    p.wait_for_selector('li.now[data-step=item]');assert p.locator('#scanImage').get_attribute('src').startswith('data:image/jpeg')
    assert 'No barcode' in text(p,'#scanSteps');fits(p);shot(p,'1-working')
    p.hold=False;settled(p)
    assert len(p.sent[-1]['frames'])==1 and p.sent[-1]['single'] is False
    w,h=Image.open(io.BytesIO(base64.b64decode(p.sent[-1]['frames'][0]))).size;assert max(w,h)>=1200
    found=text(p,'#photoFound');assert '$100 to $130' in found and '4 sales' in found and '$140 to $160' in found and '$250' in found
    assert p.input_value('#photoAsk')=='25' and 'BUY' in text(p,'#photoVerdict')
    cap=text(p,'#photoCap');assert cap=='$30',cap   # $115 x 25% for a speaker, to the nearest $5
    left,right=p.locator('.found').bounding_box(),p.locator('.yours').bounding_box()
    assert abs(left['y']-right['y'])<2 and right['x']>left['x']+left['width'] and right['y']+right['height']<844
    for q in ('#photoCategory','#photoCond','#photoComplete'):
        assert p.locator(q).evaluate('e=>{const c=document.createElement("canvas").getContext("2d");c.font=getComputedStyle(e).font;return c.measureText(e.selectedOptions[0].textContent).width+34<=e.clientWidth}'),q
    fits(p);shot(p,'2-result',True)
    p.fill('#photoAsk','45');assert 'OFFER $30' in text(p,'#photoVerdict')
    p.fill('#photoAsk','110');assert 'PASS' in text(p,'#photoVerdict')
    p.select_option('#photoCond','fair');assert int(text(p,'#photoCap')[1:])<30
    p.select_option('#photoCond','good');p.fill('#photoAsk','40');p.fill('#photoFees','5');p.click('#photoLog');p.wait_for_selector('.logList')
    row=json.loads(p.evaluate("localStorage.getItem('pawnDeskDeals')"))[0]
    assert row['itemName'].startswith('Turtlebox') and row['model']=='Ranger' and row['loan']==40 and row['expenses']==5 and row['dealKind']=='buy'
    return p
def test_rates_from_setup(b):
    p=page_for(b);p.evaluate("localStorage.setItem('pawnDeskState',localStorage.getItem('pawnDeskState')||'{}')")
    key=p.evaluate("import('./js/storage.js').then(m=>{const r=m.loadRates();r.buys={...r.buys,elec:60};m.saveRates(r)})");p.reload();p.wait_for_selector('#photoFile',state='attached')
    pick(p,file());settled(p);assert int(text(p,'#photoCap')[1:])>30,text(p,'#photoCap');return p
def test_asking_only_is_an_estimate(b):
    p=page_for(b);p.comps=[];pick(p,file());settled(p)
    assert 'None found' in text(p,'#photoFound') and 'asking prices' in text(p,'#photoPay') and text(p,'#photoCap').startswith('$')
    assert 'CHECK FIRST' in text(p,'#photoVerdict')
    p.fill('#photoSell','200');assert 'price you typed' in text(p,'#photoPay') and 'BUY' in text(p,'#photoVerdict')
    p.select_option('#photoCategory','');assert 'item type' in text(p,'#photoPay').lower();return p
def test_nothing_found(b):
    p=page_for(b);p.comps=[];p.asks=[];p.offers=[];pick(p,file());settled(p)
    assert text(p,'#photoCap')=='—' and text(p,'#photoVerdict')=='';p.click('#photoLog');assert 'sells for' in text(p,'#photoSaveMsg');return p
def test_disagreement(b):
    p=page_for(b);p.answer={'choose':True,'items':[dict(RANGER,reader_note='OpenAI says this.'),dict(RANGER,name='Gen 2 portable speaker',model='Gen 2',reader_note='Claude says this.')]}
    pick(p,file());p.wait_for_selector('[data-photo-choice]');assert 'disagree' in text(p,'.listSay') and 'Claude says this.' in text(p,'.photoChoices');fits(p);shot(p,'3-disagree')
    p.locator('[data-photo-choice]').nth(1).click();p.wait_for_selector('.photoName');assert 'Gen 2' in text(p,'.photoName')
    p.click('#photoList');p.locator('[data-photo-choice]').first.click();assert 'Ranger' in text(p,'.photoName');return p
def test_several_photos(b):
    p=page_for(b);pick(p,file('a.jpg'),file('b.jpg'));p.click('#askSame');settled(p);assert len(p.sent[-1]['frames'])==2 and p.sent[-1]['single'] is True
    p.click('#photoBack');pick(p,file('a.jpg'),file('b.jpg'));shot(p,'4-same');p.click('#askDifferent');p.wait_for_selector('[data-photo-choice]')
    assert p.locator('[data-photo-choice]').count()==2 and len(p.sent)==3 and 'Found 2 items' in text(p,'.listSay');return p
def test_failure_retry_and_stop(b):
    p=page_for(b);p.answer={'fail':'The photo service is busy.'};pick(p,file());p.wait_for_selector('#scanAgain');assert 'busy' in text(p,'.scanCard');shot(p,'5-failed')
    p.answer={'items':[RANGER]};p.click('#scanAgain');settled(p)
    p.click('#photoBack');p.hold=True;pick(p,file());p.wait_for_selector('li.now[data-step=item]');p.click('#photoBack');p.hold=False;p.wait_for_timeout(1300);assert p.locator('#q').is_visible() and not p.locator('.photoDesk').count();return p
def test_barcode_only(b):
    p=page_for(b);p.answer={'items':[],'barcodes':[{'code':'012345678905','names':['Lodge 6 Quart Dutch Oven','Lodge Dutch Oven Red']}]}
    pick(p,file());p.wait_for_selector('[data-photo-choice]');assert 'barcode' in text(p,'.listSay').lower();return p
def test_gun_uses_gun_sales_never_ebay(b):
    p=page_for(b);asked=[];p.on('request',lambda r:asked.append(r.url))
    p.answer={'items':[dict(RANGER,name='870 Express shotgun',brand='Remington',model='870',category='guns',tag_price='')]};p.gun={'ok':True,'suggested':300,'usedAvg':300,'soldCount':40}
    pick(p,file());settled(p);assert 'Gun sales' in text(p,'#photoFound') and '40 sales' in text(p,'#photoFound') and text(p,'#photoCap').startswith('$')
    assert 'eBay asking' not in text(p,'#photoFound') and not any(u.endswith('/ebay') or 'asking' in u for u in asked);return p
def test_save_pawn_and_bring_in(b):
    p=page_for(b);pick(p,file());settled(p);p.click('#photoKeep');p.wait_for_function("document.querySelector('#photoKeep').textContent.includes('✓')")
    p.click('#photoPawn');assert p.locator('.priceGrid').is_visible() and 'Ranger' in p.input_value('#q');assert '$' in text(p,'#offerCard');shot(p,'6-pawn')
    p.locator('.dock [data-tab="log"]').click();p.locator('#photoHistory summary').click();assert 'Pay up to $30' in text(p,'#photoHistory');shot(p,'7-saved',True)
    p.click('[data-saved-photo]');assert text(p,'#photoCap')=='$30' and p.input_value('#photoAsk')=='25' and 'Saved' in text(p,'#photoNote')
    p.click('#photoBack');p.locator('.dock [data-tab="log"]').click()
    old={'version':1,'items':[{'product':'Saved Ooni','time':1700000000000,'cost':'23','category':'appl','expectedResale':'300','rows':[]}]}
    for n in ('1 item','0 items'):
        p.set_input_files('#importPhotoHistory',{'name':'s.json','mimeType':'application/json','buffer':json.dumps(old).encode()});p.wait_for_function("n=>document.querySelector('#photoHistory [role=status]').textContent.startsWith(n)",arg=n)
    p.locator('[data-saved-photo]').filter(has_text='Ooni').click();assert p.input_value('#photoAsk')=='23' and text(p,'#photoCap')=='—'
    p.click('#photoBack');p.locator('.dock [data-tab="log"]').click();d=p.locator('[data-drop-photo]').first;d.click();d.click();assert len(json.loads(p.evaluate("localStorage.getItem('pawndesk_photo_history')")))==1
    return p
def test_typing_is_not_interrupted(b):
    p=page_for(b);p.hold=False;pick(p,file());p.wait_for_selector('#photoAsk');p.fill('#photoAsk','');p.locator('#photoAsk').press_sequentially('36.50',delay=250);settled(p);assert p.input_value('#photoAsk')=='36.50';return p
def test_search_again(b):
    p=page_for(b);pick(p,file());settled(p);p.locator('#photoDetails summary').click();p.fill('#photoName','Turtlebox Gen 3 speaker');p.fill('#photoModel','Gen 3');p.click('#photoResearchAgain');settled(p)
    assert 'Gen 3' in text(p,'.photoName') and 'details you typed' in text(p,'#photoNote') and 'None found' in text(p,'#photoFound');return p
def test_wide(b):
    p=page_for(b,1280);pick(p,file());settled(p);assert p.locator('.photoRight').bounding_box()['x']>p.locator('.photoLeft').bounding_box()['x']+300;fits(p);shot(p,'8-wide');return p

with sync_playwright() as pw:
    exe=os.getenv('PAWN_BROWSER') or next(iter(glob.glob('/opt/pw-browsers/chromium-1243/*/chrome')),None)
    browser=pw.chromium.launch(executable_path=exe);bad=0
    for name,fn in [(n,f) for n,f in list(globals().items()) if n.startswith('test_')]:
        page=None
        try:page=fn(browser);assert not page.errors,page.errors;print('PASS',name)
        except Exception as error:bad+=1;print('FAIL',name,type(error).__name__,str(error)[:400],"line",__import__("traceback").extract_tb(error.__traceback__)[1 if len(__import__("traceback").extract_tb(error.__traceback__))>1 else 0].line)
        for c in browser.contexts:c.close()
    browser.close()
http.shutdown()
raise SystemExit(bad)
