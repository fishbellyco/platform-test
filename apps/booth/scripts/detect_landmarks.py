"""Find reference hand landmarks in the eight pose photographs (public/poses/*.jpg).

Run from apps/booth:  python3 scripts/detect_landmarks.py   (needs: pip install mediapipe opencv-python numpy)
Writes scripts/.work/landmarks.json plus a vis_<pose>.jpg check image per pose; then run
scripts/segment_outlines.py, which turns them into src/poses/poseData.ts.

The palm detector misses hands that fill the frame, so every photo is tried padded,
rotated and flipped; detections are clustered and the median of each cluster is kept.
"""
import json, pathlib, numpy as np, mediapipe as mp, cv2, sys
APP=pathlib.Path(__file__).resolve().parent.parent
WORK=APP/'scripts'/'.work'; WORK.mkdir(exist_ok=True)
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
opts=vision.HandLandmarkerOptions(base_options=python.BaseOptions(model_asset_path=str(APP/'public'/'models'/'hand_landmarker.task')),num_hands=2,min_hand_detection_confidence=0.1,min_hand_presence_confidence=0.1,min_tracking_confidence=0.1,running_mode=vision.RunningMode.IMAGE)
det=vision.HandLandmarker.create_from_options(opts)
need={'main-character':1,'close-up':1,'show-off':1,'soft-launch':1,'cross-my-heart':2,'double-take':2,'better-together':2,'hold-me':2}
EDGES=[(0,1),(1,2),(2,3),(3,4),(0,5),(5,6),(6,7),(7,8),(5,9),(9,10),(10,11),(11,12),(9,13),(13,14),(14,15),(15,16),(13,17),(0,17),(17,18),(18,19),(19,20)]
res={}
for n,k in need.items():
    src=cv2.cvtColor(cv2.imread(str(APP/'public'/'poses'/f'{n}.jpg')),cv2.COLOR_BGR2RGB)
    h,w=src.shape[:2]
    cands=[]
    for flip in [False,True]:
      for ang in [0,-45,45,90,-90,180]:
        for pad in [0.15,0.35,0.6,0.9]:
            P=int(w*pad)
            base=src[:,::-1] if flip else src
            canvas=cv2.copyMakeBorder(base,P,P,P,P,cv2.BORDER_REPLICATE)
            CW,CH=canvas.shape[1],canvas.shape[0]
            M=cv2.getRotationMatrix2D((CW/2,CH/2),ang,1.0)
            rot=cv2.warpAffine(canvas,M,(CW,CH),borderMode=cv2.BORDER_REPLICATE)
            Minv=cv2.invertAffineTransform(M)
            r=det.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(rot)))
            for lm,hd in zip(r.hand_landmarks,r.handedness):
                pts=np.array([[p.x*CW,p.y*CH] for p in lm])
                pts=np.c_[pts,np.ones(21)]@Minv.T
                pts=(pts-P)/[w,h]
                if flip: pts[:,0]=1-pts[:,0]
                cands.append((hd[0].score,(flip,ang,pad),pts))
    clusters=[]
    for c in sorted(cands,key=lambda c:-c[0]):
        for cl in clusters:
            if np.abs(cl[0][2][[0,5,9,13,17]]-c[2][[0,5,9,13,17]]).mean()<0.07: cl.append(c);break
        else: clusters.append([c])
    clusters.sort(key=lambda cl:-(len(cl)*0.2+cl[0][0]*(len(cl)>2)))
    print(n,[(len(cl),round(cl[0][0],2)) for cl in clusters][:5])
    chosen=[]
    for cl in clusters[:k]:
        top=sorted(cl,key=lambda c:-c[0])[:max(3,len(cl)//2)]
        chosen.append(np.median([c[2] for c in top],axis=0))
    res[n]=[p.round(4).tolist() for p in chosen]
    vis=cv2.cvtColor(src,cv2.COLOR_RGB2BGR)
    for hi,p in enumerate(chosen):
        col=[(255,80,0),(0,200,0)][hi]
        q=(p*[w,h]).astype(int)
        for a,b in EDGES: cv2.line(vis,tuple(q[a]),tuple(q[b]),col,2)
        for i,pt in enumerate(q): cv2.circle(vis,tuple(pt),3,(0,0,255),-1)
    cv2.imwrite(str(WORK/f'vis_{n}.jpg'),vis)
json.dump(res,open(WORK/'landmarks.json','w'))
