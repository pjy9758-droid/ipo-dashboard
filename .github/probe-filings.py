import os,json,urllib.request,urllib.parse,re,sys
K=os.environ['DART_API_KEY']
def get(u,d=None,h={}):
    return urllib.request.urlopen(urllib.request.Request(u,data=d,headers=h),timeout=60).read()
UA={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36','Referer':'https://kind.krx.co.kr/listinvstg/pubofrprogcom.do','Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'}
for a,b in (('2026-11-01','2026-12-25'),('2026-12-01','2027-03-31')):
    try:
        t=get('https://kind.krx.co.kr/listinvstg/pubofrprogcom.do',urllib.parse.urlencode(dict(method='searchPubofrProgComSub',forward='pubofrprogcom_sub',orderMode='1',orderStat='D',marketType='',searchCorpName='',fromDate=a,toDate=b,currentPageSize='100',pageIndex='1')).encode(),UA).decode('utf-8','replace')
        print('KIND',a,b,re.sub(r'\s+',' ',re.sub(r'<[^>]+>',' ',t))[:2500])
    except Exception as e: print('KIND',a,b,type(e).__name__,getattr(e,'code',''))
rows=[]
for ty in ('C001','C005'):
    p=1
    while True:
        j=json.loads(get(f'https://opendart.fss.or.kr/api/list.json?crtfc_key={K}&bgn_de=20261015&end_de=20261225&pblntf_detail_ty={ty}&page_no={p}&page_count=100'))
        rows+=j.get('list',[]); 
        if j['status']!='000' or p>=int(j.get('total_page',1)): break
        p+=1
print('DART',len(rows))
W=('제이앤티지','태석광학','이나인페이','비앤비코리아','범한메카텍','비엔케이제4호','비엔케이','피지티','소노','바이다','카카오페이증권')
for x in sorted(rows,key=lambda x:x['rcept_no']):
    if x['corp_cls'] in 'EN' or any(w in x['corp_name'] for w in W): print(x['rcept_no'],x['corp_cls'],x['corp_code'],x['corp_name'],x['report_nm'].strip())
