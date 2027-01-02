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
    page.gun=None;page.match={'match':None};page.asked=[]
    page.route('**/limits',lambda r:r.fulfill(json={'ok':True,'shopAuthorized':True,'gunComps':True,'ebay':{'sold':True}}))
    def start(n,keep=False):
        def go(r):
            if keep:page.sent.append(r.request.post_data_json)
            r.fulfill(status=202,json={'job':JOB+str(n)})
        return go
    page.route('**/photo/identify',start(1,True));page.route('**/photo/match',start(2));page.route('**/photo/asking',lambda r:(page.asked.append(r.request.post_data_json),start(3)(r)))
    def job(r):
        n=r.request.url[-1]
        if n=='1':
            if page.hold:return r.fulfill(status=202,json={'job':JOB+'1','stage':'item','codes':[]})
            if 'fail' in page.answer:return r.fulfill(status=502,json={'detail':page.answer['fail']})
            return r.fulfill(json=page.answer)
        r.fulfill(json=page.match if n=='2' else {'offers':page.asks})
    page.route('**/photo/job/*',job)
    page.route('**/photo/research',lambda r:r.fulfill(json={'offers':page.offers}))
    page.route('**/ebay',lambda r:r.fulfill(json={'ok':True,'basis':'sold','source':'soldcomps','comps':page.comps}))
    page.route('**/gun-comps?*',lambda r:r.fulfill(json=page.gun or {'ok':False}))
    page.goto(SITE);page.wait_for_selector('#photoFile',state='attached')
    return page
def pick(page,*files):page.set_input_files('#photoFile',list(files))
def settled(page):page.wait_for_function("document.querySelector('#photoFound')&&!document.querySelector('.spin')")
def text(page,q):return page.inner_text(q)
def unfold(page):
    if not page.evaluate("document.querySelector('#photoFix').open"):page.click('#photoFix>summary')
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
    cap=text(p,'#photoCap');assert cap=='$30',cap   # the Electronics rate, same as the Price tab
    left,right=p.locator('.found').bounding_box(),p.locator('.yours').bounding_box()
    assert abs(left['y']-right['y'])<2 and right['x']>left['x']+left['width'] and right['y']+right['height']<844
    assert not p.locator('#photoCond').is_visible() and text(p,'#photoFixNow')=='Good · Everything · 1 item',text(p,'#photoFixNow')
    unfold(p)
    for q in ('#photoCategory','#photoCond','#photoComplete'):
        assert p.locator(q).evaluate('e=>{const c=document.createElement("canvas").getContext("2d");c.font=getComputedStyle(e).font;return c.measureText(e.selectedOptions[0].textContent).width+34<=e.clientWidth}'),q
    fits(p);shot(p,'2-result',True)
    p.fill('#photoAsk','70');assert 'PASS' in text(p,'#photoVerdict')
    p.fill('#photoAsk','45');assert 'OFFER $30' in text(p,'#photoVerdict');p.fill('#photoAsk','110');assert 'PASS' in text(p,'#photoVerdict')
    p.select_option('#photoCond','fair');assert int(text(p,'#photoCap')[1:])<30
    p.select_option('#photoCond','good');p.fill('#photoAsk','40');p.fill('#photoFees','5');p.click('#photoLog');p.wait_for_selector('.logList')
    row=json.loads(p.evaluate("localStorage.getItem('pawnDeskDeals')"))[0]
    assert row['itemName'].startswith('Turtlebox') and row['model']=='Ranger' and row['loan']==40 and row['expenses']==5 and row['dealKind']=='buy'
    return p
def test_rates_from_setup(b):
    p=page_for(b);p.evaluate("localStorage.setItem('pawnDeskState',localStorage.getItem('pawnDeskState')||'{}')")
    key=p.evaluate("import('./js/storage.js').then(m=>{const r=m.loadRates();r.buys={...r.buys,elec:60};m.saveRates(r)})");p.reload();p.wait_for_selector('#photoFile',state='attached')
    pick(p,file());settled(p);assert text(p,'#photoCap')=='$60',text(p,'#photoCap')
    p.locator('.dock [data-tab="setup"]').click();p.evaluate("import('./js/storage.js').then(m=>m.saveRates({...m.loadRates(),buys:{}}))");p.reload();p.wait_for_selector('#buyMult');assert 'What Scout pays' not in text(p,'#view');p.locator('.dock [data-tab="price"]').click();pick(p,file());settled(p);assert text(p,'#photoCap')=='$30'
    return p
def test_asking_only_is_an_estimate(b):
    p=page_for(b);p.comps=[];pick(p,file());settled(p)
    assert 'None found' in text(p,'#photoFound') and 'asking prices' in text(p,'#photoPay') and text(p,'#photoCap').startswith('$')
    assert 'CHECK FIRST' in text(p,'#photoVerdict')
    unfold(p);p.fill('#photoSell','200');assert 'price you typed' in text(p,'#photoPay') and 'BUY' in text(p,'#photoVerdict')
    p.select_option('#photoCategory','');assert 'item type' in text(p,'#photoPay').lower();return p
def test_buy_limit_without_sales(b):
    p=page_for(b);p.comps=[];p.asks=[]
    p.offers[0]['price']=115
    pick(p,file());settled(p)
    p.fill('#photoAsk','129.99');p.click('#photoRate summary');p.fill('#rateAmount','55')
    assert p.locator('#limitOnce').count()==1
    assert not p.locator('[data-rate=cat]').is_visible()
    p.click('#limitOnce')
    assert text(p,'#photoCap')=='$55' and 'PASS' in text(p,'#photoVerdict')
    assert not p.locator('#photoSale').count()
    p.fill('#photoAsk','40');assert 'CHECK FIRST' in text(p,'#photoVerdict')
    p.click('[data-deal=loan]');assert text(p,'#photoCap')!='$55'
    p.click('[data-deal=buy]');assert text(p,'#photoCap')=='$55'
    p.click('#photoBack');pick(p,file());settled(p);assert text(p,'#photoCap')!='$55'
    p.click('#photoRate summary');p.fill('#rateAmount','55');p.click('#limitModel')
    p.click('#photoBack');pick(p,file());settled(p);assert text(p,'#photoCap')=='$55'
    original=p.input_value('#photoCond')
    p.select_option('#photoCond','fair');settled(p);assert text(p,'#photoCap')!='$55'
    p.select_option('#photoCond',original);settled(p);assert text(p,'#photoCap')=='$55'
    p.click('#photoRate summary');p.click('#limitReset');assert text(p,'#photoCap')!='$55'
    fits(p);return p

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
    p.click('#photoBack');p.hold=True;pick(p,file());p.wait_for_selector('li.now[data-step=item]');p.click('#photoBack');p.hold=False;p.wait_for_timeout(1300);assert p.locator('.scoutStart').is_visible() and not p.locator('.scanCard').count();return p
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
    p.click('#photoBack')
    p.locator('.dock [data-tab="price"]').click();assert 'Pay up to $30' in text(p,'#photoHistory');shot(p,'7-home')
    p.click('[data-saved-photo]');assert text(p,'#photoCap')=='$30' and p.input_value('#photoAsk')=='25' and 'Saved' in text(p,'#photoNote')
    p.click('#photoBack')
    old={'version':1,'items':[{'product':'Saved Ooni','time':1700000000000,'cost':'23','category':'appl','expectedResale':'300','rows':[]}]}
    for n in ('1 item','0 items'):
        p.set_input_files('#importPhotoHistory',{'name':'s.json','mimeType':'application/json','buffer':json.dumps(old).encode()});p.wait_for_function("n=>document.querySelector('#photoHistory [role=status]').textContent.startsWith(n)",arg=n)
    p.locator('[data-saved-photo]').filter(has_text='Ooni').click();assert p.input_value('#photoAsk')=='23' and text(p,'#photoCap')=='—'
    p.click('#photoBack');d=p.locator('[data-drop-photo]').first;d.click();d.click();assert len(json.loads(p.evaluate("localStorage.getItem('pawndesk_photo_history')")))==1
    return p
def test_fix_box(b):
    p=page_for(b);pick(p,file());settled(p);box="document.querySelector('#photoFix').open"
    assert not p.evaluate(box);assert 'Fix what Scout got wrong' in text(p,'#photoFix') and 'About this one' not in text(p,'#view')
    p.click('#photoFix>summary');assert p.evaluate(box);p.select_option('#photoCond','fair');p.fill('#photoUnits','2');p.fill('#photoFees','5')
    assert text(p,'#photoFixNow')=='Fair · Everything · 2 items · $5 selling costs',text(p,'#photoFixNow');fits(p);shot(p,'16-fix-open',True)
    p.click('#photoFix>summary');assert not p.evaluate(box);p.fill('#photoAsk','20');assert not p.evaluate(box)
    p=page_for(b);p.comps=[];p.asks=[];p.offers=[];pick(p,file());settled(p);assert p.evaluate(box),'no price should open it'
    p.locator('#photoSell').press_sequentially('120',delay=60);assert p.evaluate(box) and p.input_value('#photoSell')=='120' and 'You typed $120' in text(p,'#photoFixNow')
    p.click('#photoFix>summary');p.fill('#photoAsk','30');assert not p.evaluate(box),'closed stays closed';return p
def test_typing_is_not_interrupted(b):
    p=page_for(b);p.hold=False;pick(p,file());p.wait_for_selector('#photoAsk');p.fill('#photoAsk','');p.locator('#photoAsk').press_sequentially('36.50',delay=250);settled(p);assert p.input_value('#photoAsk')=='36.50';return p
def test_search_again(b):
    p=page_for(b);pick(p,file());settled(p);unfold(p);p.locator('#photoDetails summary').click();p.fill('#photoName','Turtlebox Gen 3 speaker');p.fill('#photoModel','Gen 3');p.click('#photoResearchAgain');settled(p)
    assert 'Gen 3' in text(p,'.photoName') and 'details you typed' in text(p,'#photoNote') and 'None found' in text(p,'#photoFound');return p
def deals(p,rows):
    p.evaluate("rows=>localStorage.setItem('pawnDeskDeals',JSON.stringify(rows))",[dict(_id='d%d'%i,ts=i,updated=i,day=FRESH,soldDay=FRESH,status='sold',dealKind='buy',loan=10,cond='good',catLabel='Electronics',**{'source':'Photo. From 4 sales',**r}) for i,r in enumerate(rows)])
    p.evaluate("location.hash=''");p.reload();p.wait_for_selector('#photoFile',state='attached')
def rename(p,name,model):
    unfold(p);p.locator('#photoDetails summary').click();p.fill('#photoName',name);p.fill('#photoModel',model);p.click('#photoResearchAgain');settled(p)
TITLES=[('TurtleBox Thunderhead Gray Waterproof Bluetooth Gen 3 Speaker',379.99,'New'),('Turtlebox Portable Waterproof Speaker Ivory',199.95,'New'),('Turtlebox Ranger Outdoor Bluetooth Speaker (Gray)',209.99,'New'),('NIB Turtlebox Gen 3 Portable Speaker',455,'New'),('TurtleBox Grande Outdoor Speaker',650,'New'),('Turtlebox Ranger Wireless Speaker Orange',152.99,'Used'),('Turtlebox Ranger Loud Outdoor Speaker Orange',169.99,'Used'),('Turtlebox Ranger Speaker',180,'Used'),('NIB Turtlebox Gen 3 Speaker Fall Foliage',1099.99,'New')]
def turtlebox(b,**extra):
    p=page_for(b);p.answer={'items':[dict(RANGER,name='portable speaker',model='',tag_price='250.00',reader_note='OpenAI only. Claude’s account is out of money. Check the name.',**extra)]}
    p.asks=[dict(title=t,price=v,condition=c,kind='Asking',url='https://www.ebay.com/itm/30000000%d'%i) for i,(t,v,c) in enumerate(TITLES)];p.comps=sold(140,150,160,170);return p
def only_rangers(p):
    settled(p);f=text(p,'#photoFound');assert '$140 to $170' in f and '4 sales' in f and '$152.99 to $180' in f and '$209.99' in f and '1099' not in f and '650' not in f,f
    assert 'Gen 3' not in text(p,'#photoListings') and 'Turtlebox Ranger'==text(p,'#photoTitle') and text(p,'#photoKind')=='Portable speaker',text(p,'#photoTitle')
def test_brand_only_recognized_by_shape(b):
    p=turtlebox(b,looks_like='Ranger');pick(p,file());only_rangers(p);assert 'by its shape' in text(p,'#photoNote') and len(p.asked)==1;fits(p);shot(p,'9-ranger',True);return p
def test_brand_only_matched_online(b):
    p=turtlebox(b);p.match={'match':{'title':'Turtlebox Ranger Speaker | Bass Pro','url':'https://x.com/r','thumbnail':'https://x.com/r.jpg','reason':'same','source':'Bass Pro'},'titles':[]};pick(p,file());only_rangers(p);assert 'online photo matches' in text(p,'#photoNote');return p
def test_brand_only_asks_when_unsure(b):
    p=turtlebox(b);pick(p,file());p.wait_for_selector('[data-line]');assert text(p,'#photoCap')=='—' and 'Pick which one' in text(p,'#photoPay') and text(p,'#photoVerdict')=='';fits(p);shot(p,'10-which')
    p.locator('[data-line="Ranger"]').click();only_rangers(p);assert 'You picked' in text(p,'#photoNote')
    p.locator('[data-line="Gen 3"]').click();settled(p);assert 'Gen 3' in text(p,'#photoTitle') and 'Ranger' not in text(p,'#photoTitle')+text(p,'#photoListings');return p
def test_teach_it_what_you_would_pay(b):
    p=page_for(b);pick(p,file());settled(p);assert '30% from Setup, less 5' in text(p,'#photoNumbers');p.locator('#photoRate summary').click();p.fill('#rateAmount','40');assert '35%' in text(p,'#rateSay'),text(p,'#rateSay')
    shot(p,'11-rate',True);p.locator('[data-rate=item]').click();assert text(p,'#photoCap')=='$40',text(p,'#photoCap');p.fill('#rateAmount','90');assert 'stops this one at $58' in text(p,'#rateSay') and p.locator('[data-rate=item]').is_disabled()
    p.click('#photoBack');pick(p,file());settled(p);assert text(p,'#photoCap')=='$40'
    p.locator('#photoRate summary').click();p.fill('#rateAmount','50');p.locator('[data-rate=cat]').click();assert text(p,'#photoCap')=='$40'   # the item's own rate still wins
    p.locator('.dock [data-tab="setup"]').click();assert '35%' in text(p,'#learned') and p.input_value('[data-buy=elec]')=='49';p.click('[data-drop-rate]');p.locator('.dock [data-tab="price"]').click();assert text(p,'#photoCap')=='$50',text(p,'#photoCap');return p
def test_type_a_name(b):
    p=page_for(b);p.fill('#q','Turtlebox Ranger');p.press('#q','Enter');settled(p);assert 'Turtlebox Ranger' in text(p,'#photoTitle') and not p.sent and '$250' in text(p,'#photoFound');return p
def choose(p,name):
    p.fill('#q',name);p.locator('[data-pick]').filter(has_text=name).first.click()
def count(p,path):
    p.hits=getattr(p,'hits',{});p.hits[path]=0
    p.on('request',lambda q:p.hits.__setitem__(path,p.hits[path]+1) if q.url.split('?')[0].endswith(path) else None)
def test_pawn_loan(b):
    p=page_for(b);pick(p,file());settled(p);assert text(p,'#photoCap')=='$30' and 'Or loan $25' in text(p,'#photoPay')
    p.click('[data-deal=loan]');assert text(p,'#photoCap')=='$25' and 'Or buy it for $30' in text(p,'#photoPay') and 'They want' in text(p,'.askBox') and 'LOAN' in text(p,'#photoVerdict')
    p.fill('#photoAsk','60');assert 'OFFER $25' in text(p,'#photoVerdict') and text(p,'#photoLog')=='I loaned $25'
    p.click('#terms summary');assert '$31' in text(p,'#terms') and '$37' in text(p,'#terms');fits(p);shot(p,'20-loan',True)
    p.click('#logMore summary');p.fill('#actual','20');p.fill('#ticket','1042');assert text(p,'#photoLog')=='I loaned $20' and '$25' in text(p,'#terms');p.click('#photoLog');p.wait_for_selector('.logList')
    row=json.loads(p.evaluate("localStorage.getItem('pawnDeskDeals')"))[0];assert (row['dealKind'],row['loan'],row['ticket'],row['charge'],row['pawnPct'])==('loan',20,'1042',5,25),row
    p.reload();p.locator('.dock [data-tab="price"]').click();p.wait_for_selector('#photoFile',state='attached');pick(p,file());settled(p);assert p.get_attribute('[data-deal=loan]','aria-pressed')=='true';return p
def test_pick_from_the_list(b):
    """A saved price shows at once and spends nothing until a button is tapped."""
    book=json.loads((ROOT/'prices.json').read_text());row=next(x for x in book['rows'] if x[2]=='JBL Charge 5');row[6]=FRESH
    p=page_for(b);p.route('**/prices.json',lambda q:q.fulfill(json=book));p.reload();p.wait_for_selector('#q')
    for path in ('/ebay','/photo/research','/photo/asking','/photo/match'):count(p,path)
    choose(p,'JBL Charge 5');p.wait_for_selector('#photoFound');p.wait_for_timeout(300);assert set(p.hits.values())=={0},p.hits
    assert 'Your price list' in text(p,'#photoFound') and text(p,'#photoCap').startswith('$') and 'None found' not in text(p,'#photoFound');assert not p.locator('#photoTag').is_visible();fits(p);shot(p,'21-pick',True);p.set_viewport_size({'width':1280,'height':800});shot(p,'21-pick-wide');p.set_viewport_size({'width':390,'height':844})
    p.comps=sold(70,75,80,85,title='JBL Charge 5 speaker');p.click('#moreLive');settled(p);assert p.hits['/ebay']==1 and p.hits['/photo/research']==0 and '4 sales' in text(p,'#photoFound')
    p.offers=[dict(p.offers[0],title='JBL Charge 5',price=150)];p.click('#moreStores');settled(p);assert p.hits['/ebay']==1 and p.hits['/photo/research']==1 and '$150' in text(p,'#photoFound') and '4 sales' in text(p,'#photoFound');assert not p.locator('#moreStores').count();return p
def test_old_price_checks_itself(b):
    book=json.loads((ROOT/'prices.json').read_text());row=next(x for x in book['rows'] if x[2]=='JBL Charge 5');row[6]='2026-01-02'
    p=page_for(b);p.comps=[];p.asks=[];p.route('**/prices.json',lambda q:q.fulfill(json=book));p.reload();p.wait_for_selector('#q');count(p,'/ebay');count(p,'/photo/research')
    choose(p,'JBL Charge 5');settled(p);assert p.hits['/ebay']>=1 and p.hits['/photo/research']==0;p.fill('#photoAsk','5');assert 'CHECK FIRST' in text(p,'#photoVerdict');return p
def test_kind_of_item_and_models(b):
    """A plain "drill" gives a rough guess, then real sales, then one exact model."""
    p=page_for(b);p.asks=[];p.comps=[];p.fill('#q','dewalt drill');p.locator('[data-pick]').filter(has_text='DeWalt drill').first.click();settled(p)
    assert 'Rough guess' in text(p,'#photoFound') and 'rough guess' in text(p,'#photoPay').lower();p.fill('#photoAsk','1');assert 'CHECK FIRST' in text(p,'#photoVerdict')
    p.click('#photoBack');p.comps=sold(50,55,title='DeWalt DCD771 drill')+[dict(x,url=x['url']+'9') for x in sold(90,95,100,title='DeWalt DCD800 drill')];p.fill('#q','dewalt drill');p.locator('[data-pick]').filter(has_text='DeWalt drill').first.click();settled(p)
    assert '5 sales' in text(p,'#photoFound') and 'DCD800' in text(p,'#photoCodes');shot(p,'22-models',True)
    p.click('[data-code=DCD800]');settled(p);assert '3 sales' in text(p,'#photoFound') and '$90 to $100' in text(p,'#photoFound') and 'DCD800' in text(p,'#photoTitle'),text(p,'#photoFound');return p
def test_gun_from_the_list(b):
    p=page_for(b);count(p,'/ebay');seen=[];p.on('request',lambda q:seen.append(q.url) if '/gun-comps' in q.url else None)
    sale=lambda n,c:dict(price=n,caliber=c,title='Remington 870 Express',soldDate=FRESH,condition='Used',marketplace='GunBroker')
    p.gun={'ok':True,'suggested':300,'usedAvg':300,'soldCount':40,'filterMatched':0,'recentSales':[sale(290,'12 GA'),sale(310,'20 GA')]}
    choose(p,'Remington 870 Express');settled(p);assert 'Gun sales' in text(p,'#photoFound') and p.hits['/ebay']==0 and '20 GA' in text(p,'#photoGun') and 'GunBroker' in text(p,'#photoListings')
    assert all(p.locator('.gunLinks a').nth(i).get_attribute('rel')=='noopener noreferrer' for i in range(3));fits(p);shot(p,'23-gun',True)
    p.gun.update(filterMatched=1);p.locator('[data-variant="20 GA"]').click();settled(p);assert 'Too few 20 GA sales' in text(p,'#photoGun') and '20' in seen[-1]
    p.gun.update(filterMatched=5,suggested=350,filteredRange={'lo':330,'hi':370});p.fill('#gunVariant','28 GA');p.press('#gunVariant','Enter');settled(p);assert '$330 to $370' in text(p,'#photoFound') and '28' in seen[-1] and 'Too few' not in text(p,'#photoGun')
    p.click('#photoLog');p.wait_for_selector('.logList');assert json.loads(p.evaluate("localStorage.getItem('pawnDeskDeals')"))[0]['model']=='28 GA';return p
def test_maker_not_on_the_list(b):
    p=page_for(b);p.gun={'ok':True,'suggested':600,'usedAvg':600,'soldCount':12};p.fill('#q','RRA');p.locator('[data-pick]').filter(has_text='Rock River').first.click()
    assert p.input_value('#makerName')=='Rock River Arms' and p.locator('[data-type="0"]').is_disabled();p.fill('#makerModel','LAR-15');shot(p,'24-maker');p.click('[data-type="0"]');settled(p)
    assert 'Rock River Arms LAR-15' in text(p,'#photoTitle')+text(p,'#photoKind') and '12 sales' in text(p,'#photoFound') and p.input_value('#photoCategory')=='guns'
    p.click('#photoBack');p.fill('#q','ar-15');p.locator('[data-pick]').first.click();assert p.locator('#arDirectory option').count()>50;p.click('#makerBack');assert p.locator('#q').is_visible();return p
def test_old_name_is_gone(b):
    p=page_for(b);assert p.title()=='Scout' and p.locator('.dock .navBtn').count()==4
    for tab in ('price','gold','log','setup'):
        p.locator('.dock [data-tab="%s"]'%tab).click();assert 'pawn desk' not in text(p,'body').lower(),tab
    p.goto(SITE+'#scout');p.reload();p.wait_for_selector('#q');shot(p,'25-home');p.fill('#q','remington');shot(p,'26-hits');p.set_viewport_size({'width':1280,'height':800});shot(p,'27-home-wide');p.goto(SITE+'?scout=Turtlebox%20Ranger');settled(p);assert 'Turtlebox Ranger' in text(p,'#photoTitle');return p
def test_learns_names(b):
    p=page_for(b);pick(p,file());settled(p);assert p.sent[-1]['lessons']==[]
    rename(p,'Turtlebox Gen 3 speaker','Gen 3');p.click('#photoBack')
    pick(p,file());settled(p);assert p.sent[-1]['lessons'][0]['right']=='Turtlebox Gen 3 speaker'
    assert 'Ranger' in text(p,'.photoName') and 'Gen 3' in text(p,'.askFix');shot(p,'9-ask')   # one fix only offers
    p.click('#useFix');settled(p);assert 'Gen 3' in text(p,'.photoName');p.click('#photoBack')
    pick(p,file());settled(p);assert 'Gen 3' in text(p,'.photoName') and 'fixed this 2 times' in text(p,'#photoNote')   # twice and it is automatic
    p.click('#photoBack');p.locator('.dock [data-tab="setup"]').click();assert 'Gen 3' in text(p,'#learned');p.locator('[data-forget]').first.click();p.locator('.dock [data-tab="price"]').click()
    pick(p,file());settled(p);assert 'Ranger' in text(p,'.photoName') and not p.locator('.askFix').count();return p
def test_a_right_reading_is_never_swapped(b):
    p=page_for(b);pick(p,file());settled(p);p.click('#photoKeep');p.wait_for_function("document.querySelector('#photoKeep').textContent.includes('✓')");p.click('#photoBack')
    for _ in range(3):pick(p,file());settled(p);rename(p,'Turtlebox Gen 3 speaker','Gen 3');p.click('#photoBack')
    pick(p,file());settled(p);assert 'Ranger' in text(p,'.photoName') and 'Gen 3' in text(p,'.askFix');return p
def test_learns_barcode_and_type(b):
    p=page_for(b);p.answer={'items':[RANGER],'barcodes':[{'code':'012345678905','names':[]}]};pick(p,file());settled(p);unfold(p);p.select_option('#photoCategory','music');rename(p,'Turtlebox Gen 3 speaker','Gen 3');p.click('#photoBack')
    pick(p,file());settled(p);assert 'Gen 3' in text(p,'.photoName') and 'barcode' in text(p,'#photoNote');p.click('#photoBack')
    p.answer={'items':[RANGER]};pick(p,file());settled(p);assert p.input_value('#photoCategory')=='music';return p
def test_learns_from_sales(b):
    p=page_for(b);other=dict(itemName='JBL Flip',model='Flip 6',catId='elec')
    deals(p,[dict(other,resale=100,sold=80)]*4);pick(p,file());settled(p);assert p.input_value('#photoSell')=='115'   # four is not enough
    deals(p,[dict(other,resale=100,sold=80)]*5);pick(p,file());settled(p);assert p.input_value('#photoSell')=='92' and 'lowered 20%' in text(p,'#photoNumbers');shot(p,'10-lowered',True)
    p.fill('#photoAsk','15');p.click('#photoLog');row=json.loads(p.evaluate("localStorage.getItem('pawnDeskDeals')"))[0];assert row['resale']==92 and row['rawResale']==115
    deals(p,[dict(other,resale=100,sold=20)]*6);pick(p,file());settled(p);assert p.input_value('#photoSell')=='86.25'   # never more than 25%
    deals(p,[dict(other,resale=100,sold=120)]*6);pick(p,file());settled(p);assert p.input_value('#photoSell')=='115'   # will not raise by itself
    p.click('#photoBack');p.locator('.dock [data-tab="setup"]').click();shot(p,'11-learned',True);p.click('[data-learn-up]');p.locator('.dock [data-tab="price"]').click();pick(p,file());settled(p);assert p.input_value('#photoSell')=='138'
    deals(p,[dict(other,resale=100,sold=80,source='Photo. From the price you typed')]*6);pick(p,file());settled(p);assert p.input_value('#photoSell')=='115';return p
def test_your_own_sales_count(b):
    p=page_for(b);p.comps=[];deals(p,[dict(itemName='Turtlebox Ranger speaker',model='Ranger',catId='elec',resale=100,sold=v) for v in (90,100,110)]);pick(p,file());settled(p)
    assert 'You sold it for' in text(p,'#photoFound') and '$90 to $110' in text(p,'#photoFound') and p.input_value('#photoSell')=='100' and 'Your sale' in text(p,'#photoListings');return p
def test_which_ai_is_right(b):
    p=page_for(b);p.answer={'choose':True,'items':[dict(RANGER,reader_note='OpenAI says this.'),dict(RANGER,name='Gen 2 speaker',model='Gen 2',reader_note='Claude says this.')]}
    for _ in range(5):
        pick(p,file());p.wait_for_selector('[data-photo-choice]');p.locator('[data-photo-choice]').filter(has_text='Claude').click();settled(p);p.click('#photoKeep');p.wait_for_function("document.querySelector('#photoKeep').textContent.includes('✓')");p.click('#photoBack')
    pick(p,file());p.wait_for_selector('[data-photo-choice]');assert 'Claude' in p.locator('[data-photo-choice]').first.inner_text()
    p.click('#photoBack');p.locator('.dock [data-tab="setup"]').click();assert 'Claude was right 5 of 5' in text(p,'#learned');return p
def test_lessons_are_shared(b):
    p=page_for(b);got=[]
    def sync(r):
        d=r.request.post_data_json;got.append(d);r.fulfill(json={'ok':True,'mode':'disk','rows':[dict(id='type:turtlebox|ranger',kind='type',saw='turtlebox|ranger',name='Ranger',catId='music',ts=5)]})
    p.route('**/sync',sync);p.reload();p.wait_for_timeout(600);assert got and got[0]['store']=='lessons';pick(p,file());settled(p);assert p.input_value('#photoCategory')=='music';return p
def test_unnamed_photo_looks_online(b):
    p=page_for(b);p.answer={'items':[],'barcodes':[],'note':'Claude’s account is out of money.'};p.match={'match':None,'titles':['Turtlebox Ranger Speaker | Bass Pro','Turtlebox Ranger Speaker - REI','Turtlebox Gen 3 Speaker']}
    pick(p,file());p.wait_for_selector('[data-photo-choice]');assert p.locator('[data-photo-choice]').count()==2 and 'look like it online' in text(p,'.listSay');fits(p)
    p.locator('[data-photo-choice]').first.click();settled(p);assert text(p,'#photoTitle')=='Turtlebox Ranger Speaker' and '$250' in text(p,'#photoFound')
    p.click('#photoBack');p.match={'match':None};pick(p,file());p.wait_for_selector('#scanAgain');assert 'out of money' in text(p,'.scanCard');return p
def test_title_is_short(b):
    p=page_for(b);p.answer={'items':[dict(RANGER,name='Turtlebox Cub portable waterproof speaker',model='Cub',size='Tan',tag_price='330.00',reader_note='OpenAI only. Claude’s account is out of money. Check the name.')]};p.match={'match':{'title':'Turtlebox Cub','url':'https://x.com/r','thumbnail':'https://x.com/r.jpg','reason':'same','source':'x'},'titles':[]}
    p.route('https://x.com/**',lambda r:r.fulfill(body=jpg('tan'),content_type='image/jpeg'));pick(p,file());settled(p)
    assert text(p,'#photoTitle')=='Turtlebox Cub' and text(p,'#photoKind')=='Portable waterproof speaker · Tan' and p.input_value('#photoName')=='Turtlebox Cub portable waterproof speaker Tan'
    assert p.locator('#photoTitle').bounding_box()['height']<40;fits(p);shot(p,'14-title');return p
def test_a_price_far_off_is_left_out(b):
    p=page_for(b);p.comps=[];p.asks=[];p.offers=[dict(title='Turtlebox Ranger',shop='S%d'%i,kind='Asking',condition='New',price=v,url='https://example.com/%d'%i,variant_match='exact',match_level='same_product') for i,v in enumerate((288.99,330,330,1349,5675.76,349,310))]
    pick(p,file());settled(p);f=text(p,'#photoFound');assert '$288.99 to $349' in f and '5 stores' in f and '5,675' not in f,f
    assert 'Left out 2 prices' in text(p,'#photoListings') and '5,675' not in text(p,'#photoListings');return p
def test_used_on_other_sites_shows(b):
    p=page_for(b);p.comps=[];p.offers+=[dict(title='Turtlebox Ranger',shop=n,kind='Asking',condition='Used',price=v,url='https://%s/item/1'%n,variant_match='exact',match_level='same_product') for n,v in (('mercari.com',150),('offerup.com',135))]
    pick(p,file());settled(p);f=text(p,'#photoFound');assert 'Used, other sites' in f and '$135 to $150' in f and '2 sites' in f,f
    assert p.input_value('#photoSell')=='145';shot(p,'15-used',True);return p
def test_add_a_device(b):
    p=page_for(b);p.route('**/pair/new',lambda r:(p.sent.append((r.request.headers.get('x-pawn-token'),r.request.post_data_json)),r.fulfill(json={'ok':True,'code':'042917','seconds':300})))
    p.evaluate("import('./js/storage.js').then(m=>m.saveRates({...m.loadRates(),buys:{elec:33}}))");p.reload()
    p.locator('.dock [data-tab="setup"]').click();p.wait_for_selector('#addDevice');p.click('#addDevice');p.wait_for_selector('#deviceCode strong');assert '042 917' in text(p,'#deviceCode') and 'Good for' in text(p,'#deviceCode');fits(p);shot(p,'12-code')
    assert p.sent[-1][0]=='fixture' and p.sent[-1][1]['rates']['buys']=={'elec':33}
    c=b.new_context(viewport={'width':800,'height':1000},service_workers='block');q=c.new_page();q.route(re.compile(r'^https://'),lambda r:r.abort())
    q.route('**/limits',lambda r:r.fulfill(json={'ok':True,'shopAuthorized':r.request.headers.get('x-pawn-token')=='fixture','gunComps':True,'ebay':{'sold':True}}));q.route('**/sync',lambda r:r.fulfill(json={'ok':True,'rows':[]}))
    q.route('**/pair/claim',lambda r:r.fulfill(json={'ok':True,'token':'fixture','rates':p.sent[-1][1]['rates']}) if r.request.post_data_json['code']=='042917' else r.fulfill(status=403,json={'ok':False,'code':'bad_code'}))
    q.goto(SITE+'#setup');q.wait_for_selector('#claimForm');q.wait_for_timeout(400);assert not q.locator('#srvTok').is_visible();shot(q,'13-claim')
    q.fill('#claimCode','12');q.click('#claimForm button');assert 'all 6' in text(q,'#claimSay')
    q.fill('#claimCode','111 111');q.click('#claimForm button');q.wait_for_function("document.querySelector('#claimSay').textContent.includes('didn’t work')")
    q.fill('#claimCode','042 917');q.click('#claimForm button');q.wait_for_selector('#addDevice');assert 'Connected' in text(q,'#connectionStatus')
    assert q.input_value('[data-buy=elec]')=='33' and q.evaluate("localStorage.getItem('pawndesk_token')")=='fixture';q.reload();q.wait_for_selector('#addDevice');return p
def test_wide(b):
    p=page_for(b,1280);pick(p,file());settled(p);assert p.locator('.sCol').nth(1).bounding_box()['x']>p.locator('.sCol').first.bounding_box()['x']+300;fits(p);shot(p,'8-wide');return p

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
