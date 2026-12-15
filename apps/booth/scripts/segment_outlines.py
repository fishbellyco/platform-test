"""Trace a dotted-line hand outline for each pose photograph.

Run from apps/booth after scripts/detect_landmarks.py:  python3 scripts/segment_outlines.py
Skin is separated from the (pink / pastel) background with a Lab colour classifier,
limited to a band around the detected hand skeleton; the contour is simplified and
smoothed into SVG paths in a 1000x800 viewBox. Writes src/poses/poseData.ts.
"""
import json, pathlib, numpy as np, cv2
APP=pathlib.Path(__file__).resolve().parent.parent
WORK=APP/'scripts'/'.work'
L=json.load(open(WORK/'landmarks.json'))
FINGERS=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]
def fit_lda(X0,X1):
    m0,m1=X0.mean(0),X1.mean(0)
    S=np.cov(X0.T)+np.cov(X1.T)+np.eye(3)*1e-3
    wv=np.linalg.solve(S,m1-m0); c=wv@(m0+m1)/2
    return wv,c
res={}
for n,hands in L.items():
    img=cv2.imread(str(APP/'public'/'poses'/f'{n}.jpg')); h,w=img.shape[:2]
    lab=cv2.cvtColor(img,cv2.COLOR_BGR2LAB).astype(np.float32)
    lab=cv2.GaussianBlur(lab,(0,0),1.2)
    core=np.zeros((h,w),np.uint8); band=np.zeros((h,w),np.uint8); nails=np.zeros((h,w),np.uint8)
    for p in hands:
        q=(np.array(p)*[w,h]).astype(np.float32)
        size=np.linalg.norm(q[0]-q[9])
        w0=q[0]+(q[9]-q[0])*0.3
        palm=np.vstack([[w0],q[[5,9,13,17]],[(q[1]+q[2])/2]]).astype(np.int32)
        cv2.fillPoly(core,[cv2.convexHull(palm)],1)
        cv2.fillPoly(band,[cv2.convexHull(q[[0,1,2,5,9,13,17]].astype(np.int32))],1)
        for f in FINGERS:
            pts=[q[0]]+[q[i] for i in f] if f[0]!=1 else [q[i] for i in f]
            for j,(a,b) in enumerate(zip(pts[:-1],pts[1:])):
                if j==0: a=a+(b-a)*0.4
                cv2.line(core,tuple(a.astype(int)),tuple(b.astype(int)),1,max(3,int(size*0.07)))
                cv2.line(band,tuple(a.astype(int)),tuple(b.astype(int)),1,int(size*0.36))
            tip=q[f[-1]]; dip=q[f[-2]]; d=tip-dip; ln=np.linalg.norm(d)+1e-6
            ang=np.degrees(np.arctan2(d[1],d[0]))
            ctr=tip+d*0.15
            fw=size*0.085 if f[0]!=1 else size*0.10
            cv2.ellipse(nails,(tuple(ctr.astype(int))),(int(ln*0.95),int(fw)),ang,0,360,1,-1)
        fwd=q[0]+(q[0]-q[9])*(0.9 if n=='hold-me' else 0.12)
        cv2.line(band,tuple(q[0].astype(int)),tuple(fwd.astype(int)),1,int(size*0.75))
    band=cv2.dilate(band,np.ones((9,9),np.uint8))
    far=cv2.dilate(band,np.ones((41,41),np.uint8))==0
    fgX=lab[(core>0)&(cv2.erode(np.ones_like(core),np.ones((3,3)))>0)][::3]
    bgX=lab[far][::3]
    if len(bgX)<500: bgX=lab[(band==0)][::3]
    wv,c=fit_lda(bgX,fgX)
    score=lab@wv-c
    # normalise by fg std
    s_fg=np.median(score[core>0]); s_bg=np.median(score[band==0])
    t=(s_fg+s_bg)/2
    mu=fgX.mean(0); C=np.cov(fgX.T)+np.eye(3)*4
    Ci=np.linalg.inv(C); dd=lab-mu
    maha=np.sqrt(np.einsum('hwi,ij,hwj->hw',dd,Ci,dd))
    skin=((score>t)&(maha<4.2)).astype(np.uint8)
    m=(skin&band)|nails&band.astype(np.uint8)|(nails&cv2.dilate(band,np.ones((25,25),np.uint8)))
    m=m|core
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
    n_,labl,st,_=cv2.connectedComponentsWithStats(m)
    keep=np.zeros_like(m)
    for i in range(1,n_):
        if st[i,4]>h*w*0.01: keep[labl==i]=1
    # fill holes
    ff=keep.copy(); cnts,_=cv2.findContours(keep,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    keep=np.zeros_like(keep); cv2.drawContours(keep,cnts,-1,1,-1)
    keep=(cv2.GaussianBlur(keep.astype(np.float32),(0,0),3)>0.5).astype(np.uint8)
    cv2.imwrite(str(WORK/f'mask_{n}.png'),keep*255)
    vis=img.copy()
    cnts,_=cv2.findContours(keep,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(vis,cnts,-1,(255,255,255),2)
    cv2.imwrite(str(WORK/f'seg_{n}.jpg'),vis)

    # ---- export outline as SVG paths in a 1000x800 viewBox ----
    paths=[]
    for c in cnts:
        pts=c[:,0,:].astype(np.float32)
        if len(pts)<40: continue
        onb=(pts[:,0]<=2)|(pts[:,0]>=w-3)|(pts[:,1]<=2)|(pts[:,1]>=h-3)
        # rotate so we start at a border point (if any) to get clean open runs
        if onb.any():
            k=int(np.argmax(onb)); pts=np.roll(pts,-k,0); onb=np.roll(onb,-k)
        runs=[];cur=[]
        for p,b in zip(pts,onb):
            if b:
                if len(cur)>8: runs.append((np.array(cur),False))
                cur=[]
            else: cur.append(p)
        if len(cur)>8: runs.append((np.array(cur),not onb.any()))
        for run,closed in runs:
            ap=cv2.approxPolyDP(run.reshape(-1,1,2),1.0,closed)[:,0,:]
            P=ap/[w,h]*[1000,800]
            # catmull-rom -> cubic bezier
            d=f"M{P[0][0]:.1f} {P[0][1]:.1f}"
            n_=len(P)
            for i in range(n_-1 if not closed else n_):
                p0=P[i-1] if (i>0 or closed) else P[i]; p1=P[i]; p2=P[(i+1)%n_]; p3=P[(i+2)%n_] if (i+2<n_ or closed) else p2
                c1=p1+(p2-p0)/6; c2=p2-(p3-p1)/6
                d+=f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}"
            if closed: d+="Z"
            paths.append(d)
    res[n]=paths
json.dump(res,open(WORK/'outlines.json','w'))
data={n:{'landmarks':L[n],'outline':res[n]} for n in L}
(APP/'src'/'poses'/'poseData.ts').write_text(
    "// GENERATED by scripts/detect_landmarks.py + scripts/segment_outlines.py from the supplied\n"
    "// Fishbelly pose photographs. Landmarks are MediaPipe hand landmarks (21 per hand),\n"
    "// normalised to the reference photo (0..1). Outlines are SVG paths in a 1000x800 viewBox.\n"
    "export const REFERENCE_ASPECT = 1000 / 800;\n"
    "export const POSE_REFERENCE_DATA: Record<string, { landmarks: [number, number][][]; outline: string[] }> = "
    + json.dumps(data) + ";\n")
