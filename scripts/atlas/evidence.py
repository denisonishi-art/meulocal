"""Offline inspection of numbered HTML snapshots and optional Unlighthouse LHRs."""
from html.parser import HTMLParser
from pathlib import Path
from hashlib import sha256
from urllib.parse import urlsplit
import json,re,sys

def require(ok):
    if not ok: raise ValueError('Confira domínio, período, página e evidência')

def norm(s): return ' '.join(s.casefold().split())
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.text=[];self.skip=0;self.blocks=[];self.schema=False;self.dates=False;self.ld=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag in ('head','script','style','noscript','template'):self.skip+=1
        if tag=='script' and (a.get('type') or '').lower().split(';')[0].strip()=='application/ld+json':
            self.ld=True;self.blocks.append('')
        if 'itemscope' in a or 'typeof' in a and 'schema.org' in str(a):self.schema=True
        if a.get('property')=='article:published_time' and a.get('content'):self.dates=True
    def handle_data(self,s):
        if self.ld:self.blocks[-1]+=s
        if not self.skip:self.text.append(s)
    def handle_endtag(self,tag):
        if tag=='script':self.ld=False
        if tag in ('head','script','style','noscript','template'):self.skip=max(0,self.skip-1)

def inspect(plan,folder,questions,reports):
    ctx={k:plan[k] for k in ('site','period','client')}
    require(plan['approved'] is True and all(plan['audit'][k]==v for k,v in ctx.items()))
    pages=[];texts={};answers=[];lab=[]
    for i,r in enumerate(plan['audit']['pages']):
        path=r['path'];data=(folder/f'p{i}').read_bytes()
        require(sha256(data).hexdigest()==r['sha'] and path not in texts)
        h=Page();h.feed(data.decode('utf8'));h.close()
        text=norm(' '.join(h.text));texts[path]=text
        bad=0
        for b in h.blocks:
            try:bad+=not isinstance(json.loads(b),(list,dict))
            except ValueError:bad+=1
        pages.append(dict(path=path,sha=r['sha'],jsonld=len(h.blocks),bad=bad,micro=h.schema,
            registration=bool(re.search(r'\bcro(?:[ -]?[a-z]{2})?\b',text)),published=h.dates))
    for q in questions:
        require(q['path'] in texts and q['reviewed'] is True)
        if q['status']!='gap':
            require(q['quote'].strip() and norm(q['quote']) in texts[q['path']])
        answers.append({k:q[k] for k in ('question','path','status','finding')})
    for f in reports:
        l=json.loads(f.read_text());u=urlsplit(l['finalDisplayedUrl'])
        require('https://'+u.netloc==ctx['site'] and u.scheme=='https' and u.path in texts and not u.query and
            l['requestedUrl']==ctx['site']+u.path and not l.get('runtimeError') and l['fetchTime'][:7]==ctx['period']
            and l['configSettings']['formFactor']=='mobile' and l['audits']['http-status-code']['score']==1)
        def number(k):return l['audits'][k]['numericValue']
        profile={k:l['configSettings'].get(k) for k in ('throttling','screenEmulation','blockedUrlPatterns','formFactor','emulatedUserAgent')}
        lab.append(dict(path=u.path,profile=sha256(json.dumps(profile,sort_keys=True).encode()).hexdigest(),version=l['lighthouseVersion'],method=l['configSettings']['throttlingMethod'],
           date=l['fetchTime'][:10],lcp=number('largest-contentful-paint'),cls=number('cumulative-layout-shift'),
           tbt=number('total-blocking-time'),**{k:round(l['categories'][k]['score']*100) for k in ['performance','accessibility','seo']}))
    return dict(**ctx,pages=pages,answers=answers,lab=lab)

if __name__=='__main__':
    plan,folder,questions,out,*reports=map(Path,sys.argv[1:])
    data=json.loads(plan.read_text())
    data['evidence']=inspect(data,folder,json.loads(questions.read_text()),reports)
    with out.open('x') as f:json.dump(data,f,ensure_ascii=False)
