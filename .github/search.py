"""Live, bounded public marketplace search for the GitHub Actions runner."""
import html
import json
import math
import os
import re
import time
import unicodedata
from datetime import datetime, timezone
from urllib.parse import quote, urlencode

from bs4 import BeautifulSoup
import requests
import prices
from stores import SHOPS, catalogs

SOURCES = {
    **SHOPS,
    'f': ('FunPay', 'https://funpay.com/lots/offer?id='),
    'g': ('GGsel', 'https://ggsel.net/catalog/product/'),
    'p': ('Plati.Market', 'https://plati.market/itm/'),
}
ALIASES = {
    'майнкрафт':'minecraft', 'стим':'steam', 'спотифай':'spotify',
    'роблокс':'roblox','робуксы':'robux','робуксов':'robux','дискорд':'discord',
    'нитро':'nitro','телеграм':'telegram','телеграмм':'telegram','чатгпт':'chatgpt',
    'премиум':'premium','гта':'gta','плюс':'plus','звезды':'stars','звезд':'stars',
    'ключи':'ключ','ключа':'ключ','keys':'ключ','key':'ключ','подписки':'подписка',
    'аккаунты':'аккаунт','аккаунтов':'аккаунт','скины':'скин','фортнайт':'fortnite',
    'иксбокс':'xbox','элден':'elden','ринг':'ring',
    'киберпанк':'cyberpunk','гта5':'gta 5','cs2':'counter strike 2',
    'террария':'terraria','раст':'rust','ведьмак':'witcher','хадес':'hades',
}

def normalize(text):
    text = unicodedata.normalize('NFKC', text.replace('™','')).casefold().replace('ё','е')
    text = re.sub(r'\bgrand theft auto v\b', 'gta 5', text)
    return ' '.join(ALIASES.get(w,w) for w in re.findall(r'[a-zа-я0-9]+',text))

def duration(text):
    text = unicodedata.normalize('NFKC', text).lower().replace('24/7','')
    if re.search(r'\d+\s*[-–—/]\s*\d+|\d+\s*(?:час|ч\b|hours?)', text):
        return None
    periods = set()
    for number,unit in re.findall(r'(\d{1,3})\s*(мес|month|дн|ден|day|год|year)', text):
        n = int(number)
        if unit in ('дн','ден','day'):
            n = {30:1,90:3,180:6,365:12}.get(n)
        elif unit in ('год','year'):
            n *= 12
        periods.add(n)
    return periods.pop() if len(periods)==1 else None

def get(url):
    with requests.get(url,timeout=(6,17),headers={'Accept-Language':'ru-RU,ru;q=0.9'},
                      allow_redirects=False,stream=True) as resp:
        if resp.status_code!=200:
            raise ValueError(f'HTTP {resp.status_code}')
        data=bytearray()
        for part in resp.iter_content(65536):
            data.extend(part)
            if len(data)>18_000_000:
                raise ValueError('слишком большая страница')
        return data.decode('utf-8')

def fun_sections(query):
    words=set(query.split())
    matches=[]
    for number,label in prices.CATS.values():
        topic = normalize(label)
        tokens=set(topic.split())
        if words & tokens and (topic.split()[0] in words or words <= tokens):
            matches.append((len(words & tokens),number,label))
    if matches and not (words & {'аккаунт','скин','услуги','предметы'}):
        best=max(m[0] for m in matches)
        return [(n,label) for score,n,label in matches if score==best][:2]
    # Only use category IDs listed on the site's public game directory.
    soup=BeautifulSoup(get('https://funpay.com/'),'html.parser')
    options=[]
    for item in soup.select('.promo-game-item'):
        name=item.select_one('.game-title')
        if not name:continue
        game=prices.clean(name.get_text(' ',strip=True))
        tokens=set(normalize(game).split())
        if not tokens or not tokens<=words:continue
        for link in item.select('ul a[href]'):
            match=re.fullmatch(r'(?:https://funpay\.com)?/lots/(\d+)/',link['href'])
            if not match:continue
            category=prices.clean(link.get_text(' ',strip=True))
            kind=set(normalize(category).split())
            score=len(kind & words)
            if not score and not kind & {'ключ','подписка','premium','донат','prime'}:
                continue
            options.append(((len(tokens),score,'ключ' in kind),int(match[1]),game+' '+category))
    options.sort(reverse=True)
    return [(n,c) for rank,n,c in options[:2] if rank==options[0][0]]

def safe(text):
    return html.escape(re.sub(r'[\x00-\x1f|*_\x60~\[\]\\#@]',' ',text))[:160]

def relevant(row, query):
    title=normalize(row[1])
    if re.search(r'рулетк|случайн|рандом|спец лот|спецлот|для покупателя|чат ботов|накрутк|продвижен|инструкция|прослушивания|подписчики|просмотры', title):
        return False
    for words in (r'аренд|прокат|rent\b', r'триал|trial|пробн|промокод|promo link',
                  r'dlc|скин|плащ|дроп|саундтрек|soundtrack|add on|helmet|cape\b',
                  r'офлайн|оффлайн|offline',r'аккаунт с |общий аккаунт|new account|steam guard|общий steam|shared steam|login pass(?:word)?\b|логин (?:и )?пароль',
                  r'игровой сервер|хостинг|server hosting|монетизаци|гайд|\bguide\b'):
        if re.search(words,title) and not re.search(words,query):
            return False
    if re.search('game pass|premium|nitro|playstation plus|chatgpt plus|netflix', query):
        if row[2]<60 or re.search(r'карта для активации|смена региона|proxy|впн|буст сервера|\bvpn\b|\d+\s*(ч\b|час)',title):
            return False
    return True

def main():
    raw=os.environ['PRODUCT'].strip()
    query=normalize(raw)
    months=int(os.environ.get('MONTHS','0'))
    if len(raw)>85 or len(query)<2 or months not in (0,1,3,6,12):
        raise SystemExit('Укажи название товара от 2 до 85 символов и срок из списка.')
    db=json.loads(prices.OUT.read_text(encoding='utf8'))
    now=int(time.time())
    prices.FX.update(prices.rates())
    prices.FX['RUB']=1
    errors=[]
    jobs=[('g','Основной каталог','','https://ggsel.net/catalog',prices.gg)]
    jobs.extend((m,k,cat,url,parse) for k,m,cat,url,parse in catalogs(prices.FX,query))
    try:
        sections=fun_sections(query)
        if not sections:errors.append('FunPay — подходящий раздел не найден')
        for n,cat in sections:
            jobs.append(('f',cat,cat,f'https://funpay.com/lots/{n}/',prices.fun))
    except (ValueError,requests.RequestException) as exc:
        errors.append('FunPay — каталог недоступен ('+type(exc).__name__+')')
    for sort in ('price-asc','popular'):
        params=dict(productName=query,ownerId='plati',currency='RUB',page=1,count=100,
                    sortBy=sort,lang='ru-RU',fuzzy='false',getProductsRecursive='true')
        jobs.append(('p',sort,'','https://api.digiseller.com/api/cataloguer/front/products?'+urlencode(params),prices.pl))
    received=set()
    found={m:{} for m in SOURCES}
    tokens=set(query.split())
    for m,label,cat,url,parse in jobs:
        try:
            time.sleep(1)
            rows=list(parse(get(url)))
            if not rows and m not in ('p','s','o'):raise ValueError('нет доступных цен')
            received.add(m)
            for row in rows:
                key,title,price=row[:3]
                if not title or not math.isfinite(price) or not 0<price<10_000_000:continue
                if not tokens<=set(normalize(cat+' '+title).split()):continue
                found[m][key]=(row,cat)
        except (ValueError,KeyError,IndexError,TypeError,requests.RequestException) as exc:
            detail=str(exc) if isinstance(exc,ValueError) and str(exc).startswith('HTTP ') else type(exc).__name__
            errors.append(f'{SOURCES[m][0]} — {safe(label)} ({detail})')
    # A previous snapshot can keep the website usable, never count it as a live result.
    fresh={m:sorted(values.values(),key=lambda x:x[0][2]) for m,values in found.items()}
    site_url='http://onewayticket.site/prices/?q='+quote(raw,safe='')
    summary=['## '+safe(raw),datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC'),
             f'[Открыть поиск на сайте]({site_url})','',
             'Только свежие ответы. Начальная цена может зависеть от региона, тарифа и количества. '
             'Знак ≈ означает пересчёт по курсу ЦБ. GOG показывает цены США. '
             'GGsel, SteamBuy, Zaka-Zaka и Kupikod представлены выборкой из публичных витрин.','']
    if months:summary.extend([f'Только один явно указанный срок, месяцев — {months}.',''])
    for m,(name,prefix) in SOURCES.items():
        subset=[r for r,c in fresh[m] if relevant(r,query) and (not months or duration(r[1])==months)]
        print(f'{name} received={m in received} matched={len(fresh[m])} filtered={len(subset)} minimum={subset[0][2] if subset else None}')
        summary.extend([f'### {name} · {len(subset)} после фильтра из {len(fresh[m])}',''])
        if m not in received or not subset:
            summary.extend(['Нет совпадений в выборке.' if m in received else 'Источник недоступен для этого запроса.',''])
            continue
        summary.extend(['| От | Товар | Продавец |','|---:|:---|:---|'])
        for row in subset[:8]:
            key,title,price,seller,*orig=row
            converted=bool(orig and orig[0])
            cost=('≈ ' if converted else '')+f'{price:.2f} ₽'
            if converted:cost+=' ('+safe(orig[0])+')'
            summary.append(f'| {cost} | [{safe(title)}]({prefix}{key}) | {safe(seller)} |')
        summary.append('')
    summary.extend(errors)
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a',encoding='utf8') as file:
        file.write('\n'.join(summary)+'\n')
    if not received:raise SystemExit('Нет ответов с площадок')
    # Bound the recent search supplement without replacing the scheduled catalog.
    db={k:v for k,v in db.items() if not k.startswith('live:') or
        (v[2]>now-86400 and not k.startswith('live:'+query+':'))}
    for m,items in fresh.items():
        if not items:continue
        cats=sorted({c for r,c in items})
        for i,cat in enumerate(cats):
            subset=[r for r,c in items if c==cat]
            if months:subset.sort(key=lambda r:duration(r[1])!=months)
            db[f'live:{query}:{m}:{i}']=[m,cat,now,subset[:100]]
    recent=sorted((v[2],k) for k,v in db.items() if k.startswith('live:'))
    for _,k in recent[:-24]:del db[k]
    prices.OUT.write_text(json.dumps(db,ensure_ascii=False,separators=(',',':')),encoding='utf8')

if __name__=='__main__':main()
