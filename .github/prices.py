"""Refresh public offers. A failed category keeps its original timestamp and data."""
import json, re, time, sys, os, math
from pathlib import Path
from urllib.parse import urlencode, quote
from bs4 import BeautifulSoup
import requests
from stores import catalogs
from xml.etree import ElementTree

def rates():
    if CACHE:return {}
    try:
        response=requests.get('https://www.cbr.ru/scripts/XML_daily.asp',timeout=12)
        root=ElementTree.fromstring(response.content)
        return {v.findtext('CharCode'): float(v.findtext('Value').replace(',','.'))/int(v.findtext('Nominal')) for v in root.findall('Valute')}
    except Exception:
        return {}
FX={}

OUT=Path('prices/offers.json')
CACHE=os.getenv('PRICE_FIXTURES')
CATS={
 'fun2':(1015,'Minecraft Ключи'),'funrob':(1264,'Roblox Robux Подарочные карты'),
 'funspo':(1217,'Spotify Premium'),'fundis':(923,'Discord Nitro'),
 'funtel':(1391,'Telegram Premium'),'funstars':(2418,'Telegram Stars'),
 'funxb':(940,'Xbox Game Pass'),'funps':(936,'PlayStation Plus'),
 'fungta':(1001,'GTA 5 Ключи'),'funx':(3559,'ChatGPT Подписка'),
 'funfort':(928,'Fortnite В-баксы'),'funste':(1086,'Steam Пополнение'),
 'funbs':(967,'Brawl Stars Гемы'),'funpass': (3126,'Brawl Stars Brawl Pass'),
 'funpack':(1331,'Roblox Robux Донат'),'funmc':(1016,'Minecraft Minecoins'),
 'youtube':(1287,'YouTube Premium'),'netflix':(1319,'Netflix Подписка'),
 'gemini':(3401,'Gemini Подписка'),'claude':(3173,'Claude Подписка'),
 'midjourney':(1532,'Midjourney Подписка'),'adobe':(3021,'Adobe Подписка'),
 'capcut':(3399,'CapCut Подписка'),'canva':(3400,'Canva Подписка'),
 'playcards':(4381,'Google Play Подарочные карты'),'pswallet':(935,'PlayStation Пополнение'),
 'xwallet':(939,'Xbox Пополнение'),'valorant':(1058,'Valorant Points'),
 'genshin':(1000,'Genshin Impact Кристаллы'),'mlbb':(948,'Mobile Legends Алмазы'),
 'pubg':(1013,'PUBG Mobile UC'),'freefire':(998,'Free Fire Алмазы'),
 'clash':(973,'Clash Royale Гемы'),'clans':(972,'Clash of Clans Гемы'),
 'csprime':(1907,'Counter-Strike 2 Prime'),'spotifycards':(1521,'Spotify Подарочные карты')
}
QUERIES=['Minecraft','Discord Nitro','Telegram Premium','Roblox','Xbox Game Pass','PlayStation Plus','Steam','GTA 5','ChatGPT Plus','Fortnite','Telegram Stars','Spotify Premium','Brawl Stars','Minecraft Java Bedrock','Roblox Gift Card']
QUERIES.extend(['YouTube Premium','Netflix','Claude Pro','Google Gemini','Midjourney',
                'CapCut Pro','Canva Pro','Adobe Creative Cloud','Google Play Gift Card',
                'Apple Gift Card','PUBG Mobile UC','Genshin Impact','Valorant Points',
                'Mobile Legends','Clash Royale','Free Fire','Terraria','Cyberpunk 2077',
                'Red Dead Redemption 2','Elden Ring','Stardew Valley'])
GGCATS={'gcat':''}
def clean(s):
    return ' '.join(re.sub(r'[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufe0f\U0001f000-\U0001faff\u2600-\u27bf]',' ',s or '').split())[:220]
def fun(html):
    soup=BeautifulSoup(html,'html.parser')
    for card in soup.select('a.tc-item[href]'):
        match=re.fullmatch(r'(?:https://funpay\.com)?/lots/offer\?id=(\d+)',card['href'])
        desc=card.select_one('.tc-desc-text')
        seller=card.select_one('.media-user-name')
        price=card.select_one('.tc-price')
        if not (match and desc and price):continue
        text=price.get_text('',strip=True).replace('\xa0','').replace(' ','').replace(',','.')
        val=re.search(r'\d+(?:\.\d+)?',text)
        if not val:continue
        currency=next((code for symbol,code in [('₽','RUB'),('$','USD'),('€','EUR'),('USD','USD'),('EUR','EUR')] if symbol in text),None)
        if currency not in FX:continue
        amount=float(val[0])
        yield [match[1],clean(desc.get_text(' ',strip=True)),round(amount*FX[currency],2),clean(seller.get_text()) if seller else '', '' if currency=='RUB' else f'{amount:g} {currency}']
def gg(html):
    for script in BeautifulSoup(html,'html.parser').select('script'):
        s=script.string or ''
        if 'id_goods' not in s or '.push({"mutations"' not in s:continue
        payload=json.JSONDecoder().raw_decode(s.split('.push(',1)[1])[0]
        for q in payload['queries']:
            if q['queryKey'][0]!='CATEGORY_PRODUCTS':continue
            for x in q['state']['data']['items']:
                if not x.get('is_active') or not x.get('price_wmr') or not re.fullmatch('[a-zA-Z0-9._-]+',x.get('url','')):continue
                yield [x['url'],clean(x['name']),float(x['price_wmr']),clean(x.get('seller_name'))]
def pl(html):
    for x in json.loads(html)['content']['items']:
        if x['currency'] not in ['RUB','RUR']:continue
        title=next((v['value'] for v in x['name'] if v['locale']=='ru-RU'),x['name'][0]['value'])
        yield [quote(x.get('name_url') or 'product',safe='')+'/'+str(int(x['product_id'])),clean(title),math.ceil(x['price']),clean(x.get('seller_name'))]
def collect():
    yield from catalogs(FX)
    for k,path in GGCATS.items():
        yield k,'g','','https://ggsel.net/catalog'+path,gg
    for k,(market_id,label) in CATS.items():
        yield k,'f',label,f'https://funpay.com/lots/{market_id}/',fun
    for i,query in enumerate(QUERIES):
        params=dict(productName=query,ownerId='plati',currency='RUB',page=1,count=100,sortBy='popular',lang='ru-RU',fuzzy='false',getProductsRecursive='true')
        yield 'p'+str(i),'p','','https://api.digiseller.com/api/cataloguer/front/products?'+urlencode(params),pl
def main():
    FX.update(rates())
    FX['RUB']=1
    print('Exchange rates',FX.get('USD'),FX.get('EUR'))
    db=json.loads(OUT.read_text(encoding='utf8')) if OUT.exists() else {}
    ok=0
    for k,market,cat,url,parse in collect():
        try:
            if CACHE:
                file=Path(CACHE)/(k+'.html')
                if not file.exists():continue
                html=file.read_text(encoding='utf8')
                updated=int(file.stat().st_mtime)
            else:
                time.sleep(1.5)
                r=requests.get(url,timeout=(6,15),headers={'Accept-Language':'ru-RU,ru;q=0.9'},allow_redirects=False)
                if r.status_code!=200 or len(r.content)>18000000:raise ValueError(r.status_code)
                html=r.content.decode('utf-8')
                updated=int(time.time())
            rows={}
            for row in sorted(parse(html),key=lambda x:x[2]):
                if not row[1] or not 0<row[2]<10000000:continue
                rows.setdefault((row[1].casefold(),row[3]),row)
            if not rows:
                page=BeautifulSoup(html,'html.parser')
                unit=page.select_one('.tc-price .unit')
                raise ValueError(f'No offers, currency {unit.get_text(strip=True) if unit else "unavailable"}')
            # Keep cheap offers and samples across the range to include longer plans.
            allrows=list(rows.values())
            result=allrows if len(rows)<=180 else allrows[:110]+[allrows[110+i*(len(rows)-110)//70] for i in range(70)]
            db[k]=[market,cat,updated,result]
            ok+=1
            print(k,len(rows),len(result))
        except Exception as e:
            print('Skipped',k,str(e)[:110],file=sys.stderr)
    if not ok:raise SystemExit('No sources available')
    OUT.write_text(json.dumps(db,ensure_ascii=False,separators=(',',':')),encoding='utf8')
if __name__=='__main__':main()
