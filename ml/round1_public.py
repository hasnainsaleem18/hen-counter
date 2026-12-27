HOURS = 2.6
# Trains the hen + egg finder on public pictures only (credits: CREDITS.md in the hen-counter project).
import pathlib


def read(name):
    return (pathlib.Path(__file__).parent / name).read_text()  # make_job.py puts the file itself here


import os, subprocess, sys, time, shutil, glob, json


def sh(c):
    print("$", c[:120], flush=True)
    return subprocess.run(c, shell=True)


sh("nvidia-smi -L; nproc; df -h /tmp /kaggle/working | cat; ls /kaggle/input /kaggle/input/*")
sh(
    'pip install -q "ultralytics>=8.4.0" onnx onnxslim 2>&1 | tail -2; python -c "import torch,ultralytics;print(torch.__version__,ultralytics.__version__,torch.cuda.device_count())"'
)
open("/tmp/data.py", "w").write(read("public_pictures.py"))
t0 = time.time()
sh("python /tmp/data.py 2>&1 | grep -v WARN")
print("data minutes", (time.time() - t0) / 60, flush=True)
from ultralytics.utils.downloads import attempt_download_asset

os.makedirs("/tmp/w", exist_ok=True)
os.chdir("/tmp/w")
for m in ("yolo26s.pt", "yolo26m.pt"):
    attempt_download_asset(m)
code = """
import sys,json,torch
from ultralytics import YOLO
m,g,b,h=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]);n=YOLO(m).names
y='/tmp/w/d%d.yaml'%g;open(y,'w').write('path: /tmp/hen/ds\\ntrain: images/train\\nval: images/val\\ntest: images/test\\nnames: '+json.dumps({str(k):v for k,v in n.items()}).replace('"0"','0')+'\\n')
YOLO(m).train(data=y,imgsz=960,time=h,epochs=60,batch=b,device=g,optimizer='AdamW',lr0=6e-4,lrf=.05,warmup_epochs=1,mosaic=.6,close_mosaic=3,scale=.5,degrees=10,shear=3,perspective=.0003,fliplr=.5,hsv_h=.02,hsv_s=.6,hsv_v=.5,workers=2,max_det=600,plots=False,project='/kaggle/working/r',name=m[:-3],exist_ok=True,seed=1)
"""
open("t.py", "w").write(code)
P = [
    subprocess.Popen(f"python t.py {m} {g} {b} {h} > /kaggle/working/{m[:-3]}.log 2>&1", shell=True)
    for m, g, b, h in (("yolo26s.pt", 0, 16, HOURS), ("yolo26m.pt", 1, 8, HOURS))
]
[p.wait() for p in P]
for m in ("yolo26s", "yolo26m"):
    sh(f"tr '\\r' '\\n' < /kaggle/working/{m}.log | grep -v '%' | tail -25")
from ultralytics import YOLO
import cv2, numpy as np

T = sorted(glob.glob("/tmp/hen/ds/images/test/*.jpg"))
res = {}
for m in (
    "/tmp/w/yolo26s.pt",
    "/tmp/w/yolo26m.pt",
    "/kaggle/working/r/yolo26s/weights/best.pt",
    "/kaggle/working/r/yolo26m/weights/best.pt",
):
    try:
        M = YOLO(m)
        n = []
        for p in T:
            r = (
                M.predict(p, imgsz=1280, conf=0.1, iou=0.5, classes=[14], max_det=600, verbose=False)[0]
                .boxes.conf.cpu()
                .numpy()
            )
            n.append(
                (
                    sum(1 for l in open(p.replace("images", "labels")[:-3] + "txt")),
                    [int((r >= c).sum()) for c in (0.15, 0.2, 0.25, 0.3, 0.35, 0.4)],
                )
            )
        a = np.array([x[0] for x in n])
        b = np.array([x[1] for x in n])
        res[m] = dict(
            real=int(a.sum()), counted=b.sum(0).tolist(), average_miss=np.abs(b - a[:, None]).mean(0).round(2).tolist()
        )
        print(m, res[m], flush=True)
    except Exception as e:
        print(m, repr(e))
os.makedirs("/kaggle/working/out", exist_ok=True)
for m in ("yolo26s", "yolo26m"):
    for w in ("best", "last"):
        p = f"/kaggle/working/r/{m}/weights/{w}.pt"
        if os.path.exists(p):
            shutil.copy(p, f"/kaggle/working/out/{m}_{w}.pt")
sh(
    "cd /tmp/hen/ds && zip -q -r /kaggle/working/out/test.zip images/test labels/test; cd /tmp/hen/ds && mkdir -p /tmp/s && ls images/train/c*.jpg | head -40 | zip -q -@ /kaggle/working/out/samples.zip; rm -rf /kaggle/working/r; ls -la /kaggle/working/out"
)
