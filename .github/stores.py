"""Public shop pages and official game storefront catalogs."""
import json
import re
from urllib.parse import urlencode

from bs4 import BeautifulSoup

# IDs are relative to fixed storefront URLs. Keep in sync with prices/index.html.
SHOPS = {
    's': ('Steam', 'https://store.steampowered.com/app/'),
    'b': ('SteamBuy', 'https://steambuy.com/'),
    'z': ('Zaka-Zaka', 'https://zaka-zaka.com/game/'),
    'k': ('Kupikod', 'https://steam.kupikod.com/ru-ru/games/'),
    'o': ('GOG', 'https://www.gog.com/en/game/'),
}

def text(tag):
    return tag.get_text(' ', strip=True) if tag else ''

def title(value):
    return ' '.join(value.replace('™','').replace('®','').split())[:200]

def amount(value):
    match = re.search(r'\d+(?:[.,]\d+)?', re.sub(r'\s+', '', value))
    return float(match[0].replace(',', '.')) if match else 0

def steam_page(body):
    for a in BeautifulSoup(body, 'html.parser').select('a.search_result_row[href]'):
        match = re.match(r'https://store\.steampowered\.com/app/(\d+)/', a['href'])
        price = a.select_one('.discount_final_price')
        block = a.select_one('[data-price-final]')
        if match and block and re.search(r'руб|₽|RUB', text(price), re.I):
            yield [match[1], title(text(a.select_one('.title'))),
                   int(block['data-price-final']) / 100, 'Steam · Россия']

def steam_query(body):
    for item in json.loads(body)['items']:
        price = item.get('price') or {}
        if item.get('type')=='app' and price.get('currency')=='RUB':
            yield [str(int(item['id'])), title(item['name']), price['final']/100, 'Steam · Россия']

def steambuy(body):
    soup = BeautifulSoup(body, 'html.parser')
    # Some image cards have a separate text link with exactly the same path.
    labels = {a['href']:text(a) for a in soup.select('a[href]:not(.game-item__link)')
              if text(a) and not a.select_one('img')}
    for a in soup.select('a.game-item__link[href]'):
        url = a['href']
        if not re.fullmatch(r'/(?:steam|good|steamgift|epicgames|origin|uplay|bethesdanet)/[\w-]+/', url, re.ASCII):
            continue
        price = a.select_one('.game-item__price')
        cost = a.select_one('.game-item__cost')
        if not cost or not re.search(r'р\.?$|₽|руб',text(price),re.I):
            continue
        image = a.select_one('.game-item__img img[alt]')
        name = text(a.select_one('.home-product-name')) or (image and image['alt']) or labels.get(url)
        if name:
            platform = a.select_one('.game-item__logo img[alt]')
            yield [url[1:], title(name), amount(text(cost)), platform['alt'] if platform else 'SteamBuy']

def zaka(body, fx):
    soup = BeautifulSoup(body, 'html.parser')
    for a in soup.select('a.game-block[href],a.game-miniblock[href],a.zh-game[href]'):
        match = re.fullmatch(r'(?:https://zaka-zaka\.com)?/game/([a-zA-Z0-9_-]+)/?', a['href'])
        price = a.select_one('.tile__price-now,.mini__price-now,.zh-price')
        name = a.select_one('.tile__title,.mini__title,strong')
        if not (match and price and name):
            continue
        value = text(price)
        if price.select_one('.rouble') or '₽' in value:
            yield [match[1], title(text(name)), amount(value), 'Zaka-Zaka']
        elif '$' in value and fx.get('USD'):
            usd = amount(value)
            yield [match[1], title(text(name)), round(usd*fx['USD'],2), 'Zaka-Zaka', f'{usd:g} USD']

def kupikod(body):
    for a in BeautifulSoup(body, 'html.parser').select('a[href]'):
        match = re.fullmatch(r'(?:https://steam\.kupikod\.com)?/ru-ru/games/([a-zA-Z0-9_-]+)/?', a['href'])
        if not match:
            continue
        price = a.select_one('.topup-game-card__price,.ui-product-card__price')
        name = a.select_one('.topup-game-card__title,.ui-product-card__title')
        if price and name and '₽' in text(price.parent):
            yield [match[1],title(text(name)),amount(text(price)),'Kupikod · Steam']

def gog(body, fx):
    if not fx.get('USD'):
        raise ValueError('USD exchange rate unavailable')
    for item in json.loads(body)['products']:
        money = ((item.get('price') or {}).get('finalMoney') or {})
        if money.get('currency')!='USD' or not re.fullmatch(r'[A-Za-z0-9_-]+',item.get('slug','')):
            continue
        usd = float(money['amount'])
        name = title(item['title'])
        if item.get('productType')=='dlc':
            name += ' (DLC)'
        yield [item['slug'],name,round(usd*fx['USD'],2),'GOG · США',f'{usd:.2f} USD']

def catalogs(fx, query=None):
    """Provide jobs for the scheduled snapshot and on-demand comparison."""
    yield 'buy','b','', 'https://steambuy.com/',steambuy
    yield 'zaka','z','', 'https://zaka-zaka.com/',lambda s:zaka(s,fx)
    yield 'sale','z','', 'https://zaka-zaka.com/game/sale/',lambda s:zaka(s,fx)
    yield 'kupi','k','', 'https://kupikod.com/',kupikod
    yield 'kupigames','k','', 'https://steam.kupikod.com/ru-ru/games',kupikod
    gog_url='https://catalog.gog.com/v1/catalog?'
    params=dict(limit=48,currency='USD',countryCode='US',locale='en-US')
    if query:
        yield 'steam','s','', 'https://store.steampowered.com/api/storesearch/?'+urlencode(
            dict(term=query,l='russian',cc='ru')),steam_query
        yield 'gog','o','',gog_url+urlencode(dict(params,query=query)),lambda s:gog(s,fx)
    else:
        for page in range(1,5):
            url='https://store.steampowered.com/search/?filter=topsellers&cc=ru&l=russian&page='+str(page)
            yield f'steam{page}','s','',url,steam_page
        for page in range(1,4):
            url=gog_url+urlencode(dict(params,page=page,order='desc:bestselling'))
            yield f'gog{page}','o','',url,lambda s:gog(s,fx)
        for word in ('Terraria','Stardew Valley','Rust','The Witcher 3','Red Dead Redemption 2','Elden Ring','Hades','Baldurs Gate 3'):
            yield 'steam-'+word,'s','', 'https://store.steampowered.com/api/storesearch/?'+urlencode(
                dict(term=word,l='russian',cc='ru')),steam_query
