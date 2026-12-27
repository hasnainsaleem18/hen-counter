import sys, glob, os, json, time, torch, cv2, numpy as np, traceback
from ultralytics import YOLO

I = {
    os.path.basename(p)[:-4]: cv2.imread(p)
    for p in sorted(
        glob.glob("/tmp/t/*.jpg")
        + glob.glob("/tmp/e/sw_*.png")
        + glob.glob("/tmp/e/ph_*.jpg")
        + glob.glob("/tmp/s2/s2_*.jpg")
    )
}
a = I["ph_4409"]
K = np.zeros((15, 15), np.float32)
K[7] = 1 / 15
I["ph_4409shaky"] = cv2.filter2D(a, -1, K)
I["ph_4409dark"] = (a * 0.35).astype(np.uint8)
I["ph_4409low"] = cv2.resize(
    cv2.resize(a, None, fx=0.34, fy=0.34, interpolation=cv2.INTER_AREA), (a.shape[1], a.shape[0])
)
for p in glob.glob("/kaggle/input/**/train/images/train_*.png", recursive=True):
    I["io_" + os.path.basename(p)[:-4]] = cv2.imread(p)
M = {
    **{
        os.path.basename(p)[:-3]: p
        for p in glob.glob("/kaggle/input/**/*.pt", recursive=True)
        + glob.glob("/tmp/e/*.pt")
        + glob.glob("/kaggle/working/out/*.pt")
    }
}
M = {k: p for k, p in M.items() if "/working/out/" in p or k in ("live", *sys.argv[2:])}
print(len(I), list(M))
open("/tmp/w/pt.yaml", "w").write(
    "path: /tmp/hen/ds\ntrain: images/test\nval: images/test\nnames: "
    + json.dumps({str(k): v for k, v in YOLO(M["live"]).names.items()})
    + "\n"
)
for t in sorted(M)[int(sys.argv[1]) :: 2]:
    try:
        m = YOLO(M[t])
        try:
            r = m.val(
                data="/tmp/w/pt.yaml",
                imgsz=960,
                batch=8,
                device=0,
                verbose=False,
                plots=False,
                max_det=600,
                project="/tmp/v",
                name=t,
            )
            c = list(r.box.ap_class_index)
            print(
                "PUBLIC",
                t,
                {
                    int(k): (round(float(r.box.p[i]), 3), round(float(r.box.r[i]), 3), round(float(r.box.ap50[i]), 3))
                    for i, k in enumerate(c)
                },
                flush=True,
            )
        except Exception:
            traceback.print_exc()
        m = YOLO(M[t])
        if hasattr(m.model.model[-1], "end2end"):
            try:
                m.model.model[-1].end2end = False
            except Exception:
                pass
        for z in (960, 1280):
            R = {}
            E = {}
            for k, p in I.items():
                r = m.predict(p, imgsz=z, conf=0.02, iou=0.5, classes=[14, 32], max_det=900, verbose=False, device=0)[
                    0
                ].boxes
                for D, c in ((R, 14), (E, 32)):
                    D[k] = [
                        [round(v, 1) for v in b] + [round(q, 4)]
                        for b, q, g in zip(r.xyxy.tolist(), r.conf.tolist(), r.cls.tolist())
                        if g == c
                    ]
            json.dump(R, open(f"/kaggle/working/{t}__{z}.json", "w"))
            json.dump(E, open(f"/kaggle/working/eggs/{t}__{z}.json", "w"))
            print("done", t, z, flush=True)
    except Exception:
        traceback.print_exc()
