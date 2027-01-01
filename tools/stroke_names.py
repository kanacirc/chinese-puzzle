"""依中心軌跡與外框判斷筆畫名稱（名稱依康軒「認識筆畫名稱」表的 28 種）。

判讀結果會再經過 stroke-overrides.json 人工校正。"""
import math
def segs(t):
    out=[]
    for a,b in zip(t,t[1:]):
        L=math.hypot(b['y']-a['y'],b['x']-a['x'])
        if L<1: continue
        out.append([math.degrees(math.atan2(b['y']-a['y'],b['x']-a['x'])),L])
    return out
def diff(a,b): return (b-a+180)%360-180
def merge(S,th):
    # 合併方向相近的相鄰線段（向量相加）
    S=[s[:] for s in S]
    ch=True
    while ch and len(S)>1:
        ch=False
        k=min(range(len(S)-1),key=lambda i:abs(diff(S[i][0],S[i+1][0])))
        if abs(diff(S[k][0],S[k+1][0]))<th:
            a,b=S[k],S[k+1]
            x=a[1]*math.cos(math.radians(a[0]))+b[1]*math.cos(math.radians(b[0]))
            y=a[1]*math.sin(math.radians(a[0]))+b[1]*math.sin(math.radians(b[0]))
            S[k:k+2]=[[math.degrees(math.atan2(y,x)),math.hypot(x,y)]];ch=True
    return S
def flat(outline,n=5):
    P=[];cur=(0,0)
    for o in outline:
        e=(o['end']['x'],o['end']['y'])
        if o['type']=='Q':
            c=(o['control']['x'],o['control']['y'])
            for i in range(1,n+1):
                t=i/n;P.append(((1-t)**2*cur[0]+2*t*(1-t)*c[0]+t*t*e[0],(1-t)**2*cur[1]+2*t*(1-t)*c[1]+t*t*e[1]))
        elif o['type']=='C':
            a=(o['control1']['x'],o['control1']['y']);b=(o['control2']['x'],o['control2']['y'])
            for i in range(1,n+1):
                t=i/n;P.append(tuple((1-t)**3*cur[k]+3*t*(1-t)**2*a[k]+3*t*t*(1-t)*b[k]+t**3*e[k] for k in(0,1)))
        else: P.append(e)
        cur=e
    return P
def width(poly,pt,ang):
    # 沿法線方向量筆畫粗細
    dx,dy=-math.sin(math.radians(ang)),math.cos(math.radians(ang))
    hits=[]
    for (x1,y1),(x2,y2) in zip(poly,poly[1:]+poly[:1]):
        ex,ey=x2-x1,y2-y1;den=dx*ey-dy*ex
        if abs(den)<1e-9: continue
        t=((x1-pt[0])*ey-(y1-pt[1])*ex)/den;u=((x1-pt[0])*dy-(y1-pt[1])*dx)/den
        if 0<=u<1: hits.append(t)
    p=[h for h in hits if h>=0];n=[-h for h in hits if h<0]
    return (min(p) if p else 0)+(min(n) if n else 0)
def at(t,f):
    S=[(a,b,math.hypot(b['x']-a['x'],b['y']-a['y'])) for a,b in zip(t,t[1:])];tot=sum(s[2] for s in S);d=f*tot
    for a,b,L in S:
        if d<=L and L: return (a['x']+(b['x']-a['x'])*d/L,a['y']+(b['y']-a['y'])*d/L),math.degrees(math.atan2(b['y']-a['y'],b['x']-a['x']))
        d-=L
    return (t[-1]['x'],t[-1]['y']),0
def parts(t):
    """切成『以急轉彎分段』的筆段，肩膀小段忽略"""
    S=merge(segs(t),22);tot=sum(s[1] for s in S)
    R=[]
    for i,s in enumerate(S):
        if len(S)>1 and s[1]<min(0.16*tot,190):
            last=i==len(S)-1
            if last and abs(diff(S[i-1][0],s[0]))>60 and not(-38<=s[0]<100): R.append(s)
            continue
        R.append(s)
    return merge(R,22) or S,tot
def hv(a):
    if -45<=a<=28: return 'H'
    if 28<a<66: return 'N'
    if 66<=a<=180: return 'D'
    return 'U'
def name(st):
    t=st['track']
    if len(t)<2: return '點'
    R,tot=parts(t)
    a0,a1=R[0][0],R[-1][0]
    ov=math.degrees(math.atan2(t[-1]['y']-t[0]['y'],t[-1]['x']-t[0]['x']))
    poly=flat(st['outline'])
    hook=False
    last=R[-1]
    if len(R)>1:
        pv=R[-2];turn=abs(diff(pv[0],last[0]))
        if last[1]<150 and turn>70 and hv(last[0])=='U' and tot>600 and last[0]<-95: R=R[:-1]; a1=R[-1][0]
        elif last[1]<0.55*tot and turn>70 and (last[0]<-50 or last[0]>112) and not(hv(pv[0])=='H' and last[0]>0 and last[1]>=330 and last[1]>0.42*sum(x[1] for x in R[:-1])) :
            hook=True
    B=R[:-1] if hook else R
    seq=''.join(hv(s[0]) for s in B)
    # 併掉轉折肩膀 N
    c=seq
    while 'HND' in c: c=c.replace('HND','HD')
    while 'DNH' in c: c=c.replace('DNH','DH')
    for x in 'HDN':
        while x+x in c: c=c.replace(x+x,x)
    if hook:
        L=last[0]
        if c=='H': return '橫鉤'
        if c=='HN':
            h=B[0][1]
            if L>0 and L<122: return '橫折'
            return '橫鉤' if (L<0 or last[1]<.33*h or last[1]<300 and h>1000) else '橫撇'
        if c=='D':
            s0,s1=B[0][0],B[-1][0]
            if s1<80 and -115<L: return '斜鉤'
            sg=[x for x in segs(t) if x[1]>90 and 60<x[0]<150]
            if sg and sg[-1][0]-sg[0][0]>11 and sg[-1][0]>=100: return '彎鉤'
            return '豎鉤'
        if c in('DN',): return '斜鉤' if not(-160<L<-110) else '臥鉤'
        if c in('NH','N') : return '臥鉤' if L<-105 or L>150 else '斜鉤'
        if c=='DH' and 90<L<160: return '豎橫折'
        if c in('DH',): return '臥鉤' if (L<-112 and B[0][0]<78 and B[-1][0]>-25 and B[0][1]<520) else '豎曲鉤'
        if c=='HD':
            return '橫折鉤'
        if c in('ND',): return '彎鉤'
        if c in('HDN',): return '橫斜鉤'
        if c=='HDH':
            d=[s for s in B if hv(s[0])=='D']
            return '橫曲鉤' if d and max(s[0] for s in d)>104 else '橫斜鉤'
        if c=='DHD': return '豎橫折鉤'
        if c=='HDHD': return '橫撇橫折鉤'
        if c=='HDND': return '橫撇彎鉤'
        return '?鉤'+c
    if c=='UHD': c='HD'
    if c in('DHU','DHDU'): return '豎曲鉤'
    if c=='HDHU': return '橫曲鉤'
    if c in('DNUU','DNU','DUU','NU') : return '斜鉤'
    if c=='HNH': return '捺'
    if c in('N','DN','DHN','ND') and any(x[0]>96 and x[1]>90 for x in segs(t)[:3]) and ov<88 and segs(t)[-1][0]<72 and tot>500: return '撇頓點'
    if c=='H' and ov>15: return '點' if tot<600 else '捺'
    if c=='H':
        w0=width(poly,*at(t,.2));w1=width(poly,*at(t,.85))
        return '挑' if (ov<-20 and (w1<w0*0.62 or ov<-28)) else '橫'
    if c=='U': return '挑'
    if c in('N','D','DN','NH','ND') or (c=='DH' and not any(abs(diff(x[0],y[0]))>60 for x,y in zip(B,B[1:])) and B[0][0]<82 and ov<50):
        w0=width(poly,*at(t,.22));w1=width(poly,*at(t,.8))
        if ov>=66:
            if 84<=ov<=99 and tot>330 and abs(diff(a0,a1))<22: return '豎'
            if ov>99 or (ov>93 and w1<.7*w0):
                if tot<420 and w1>w0*1.15: return '點'
                v=sum(s[1] for s in segs(t) if 72<=s[0]<=104)
                return '豎撇' if v>.38*tot else '撇'
            if tot<400: return '點'
            return '豎'
        if c=='N' or c in('DN','NH','DH','ND'):
            big=[x for x in segs(t) if x[1]>70]
            if tot>640 and big and big[-1][0]<big[max(0,len(big)-2)][0]-9 or tot>1000: return '捺'
            if tot>470: return '長頓點'
            return '點'
    if c=='HD':
        d=[s for s in segs(t) if s[0]>66];x=sum(s[1]*math.cos(math.radians(s[0])) for s in d);y=sum(s[1]*math.sin(math.radians(s[0])) for s in d)
        da=math.degrees(math.atan2(y,x))
        w1=width(poly,*at(t,.94));w0=width(poly,*at(t,.7))
        return '橫撇' if da>121 or (da>113 and w1<.55*w0) else '橫折'
    if c in('DH','DT'):
        if B[0][0]>108: return '撇挑' if a1<-15 else '撇橫'
        if a1<-22 or ov<0: return '豎挑'
        return '撇橫' if B[0][0]>108 else '豎折'
    if c=='DU': return '豎挑'
    if c=='DN' : return '撇頓點'
    if c=='HDH': return '橫折橫'
    if c=='DHD': return '豎橫折'
    if c=='HDHD': return '橫折橫撇'
    if c in('HN',): return '橫折' 
    return '?'+c

# ---- 依前後筆畫的相對位置校正 ----
def _near(a, b, d): return math.hypot(a['x'] - b['x'], a['y'] - b['y']) < d

def _corner(t):
    """橫折類：回傳（轉折後的角度, 直段／橫段長度比, 直段終點）"""
    g = segs(t); e = len(t) - 1
    if g[-1][0] < -80: e -= 1
    k = max(range(len(t)), key=lambda q: t[q]['x'] - t[q]['y'] * .3)
    H = math.hypot(t[k]['x'] - t[0]['x'], t[k]['y'] - t[0]['y']) or 1
    V = math.hypot(t[e]['x'] - t[k]['x'], t[e]['y'] - t[k]['y'])
    return math.degrees(math.atan2(t[e]['y'] - t[k]['y'], t[e]['x'] - t[k]['x'])), V / H, t[e]

def names(strokes, radical=''):
    T = [s['track'] for s in strokes]; N = [name(s) for s in strokes]; n = len(N)
    for i in range(n):
        if N[i] not in ('橫折', '橫撇', '橫鉤', '橫折鉤') or len(T[i]) < 3: continue
        va, r, end = _corner(T[i]); p = T[i - 1] if i else None
        box = p and _near(p[0], T[i][0], 170) and abs(p[-1]['y'] - p[0]['y']) > abs(p[-1]['x'] - p[0]['x'])
        if box:
            # 有沒有封口的橫：有就是口／日／目，轉折處的小鉤不算鉤
            shut = any(N[j] in ('橫', '挑') and _near(T[j][-1], end, 260) and abs(T[j][0]['x'] - p[-1]['x']) < 260 and abs(T[j][0]['y'] - p[-1]['y']) < 260 for j in range(i + 1, n))
            if N[i] == '橫折鉤' and shut: N[i] = '橫折'
            elif N[i] in ('橫撇', '橫鉤') and va <= 129 and r < 1.3: N[i] = '橫折'
            elif N[i] == '橫撇' and N[i - 1] == '點' and r < .6: N[i] = '橫鉤'
            if N[i] in ('橫折', '橫折鉤') and N[i - 1] in ('點', '撇'): N[i - 1] = '豎'
        elif N[i] == '橫鉤' and va <= 118: N[i] = '橫折'
    for i in range(n):
        if N[i] == '豎橫折' and segs(T[i])[-1][0] < -80: N[i] = '豎橫折鉤'
        if N[i] == '撇橫' and segs(T[i])[-1][0] > 10: N[i] = '撇頓點'
        if N[i] == '撇頓點' and i + 1 < n and N[i + 1] == '豎撇': N[i + 1] = '撇'      # 女
        if N[i] == '彎鉤':                                                         # 直的其實是豎鉤
            t = T[i][:-1]; a, b = t[0], t[-1]; L = math.hypot(b['x'] - a['x'], b['y'] - a['y']) or 1
            if max(abs((b['x'] - a['x']) * (q['y'] - a['y']) - (b['y'] - a['y']) * (q['x'] - a['x'])) / L for q in t) < .035 * L: N[i] = '豎鉤'
        if N[i].startswith('?') and 'UU' in N[i]: N[i] = '彎鉤'
    if radical == '辵': N[-4:] = ['點', '橫撇', '點', '捺']
    return N
