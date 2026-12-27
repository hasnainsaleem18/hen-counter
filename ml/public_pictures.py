# Builds a training set from PUBLIC pictures only. Hens = class 14, eggs = class 32 (same numbers as the website model).
import os, sys, io, csv, json, glob, random, re, subprocess, zipfile, shutil, urllib.request, math
import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool

SMALL = os.environ.get("SMALL") == "1"
T = os.environ.get("TMPD", "/tmp/hen")
OUT = T + "/ds"
IN = os.environ.get("INP", "/kaggle/input")
OI = "https://storage.googleapis.com/openimages/"
HEN = "/m/09b5t"
cv2.setNumThreads(1)
random.seed(1)
np.random.seed(1)
os.makedirs(T, exist_ok=True)


def sh(c):
    return subprocess.run(c, shell=True, check=False)


def get(u, p, t=60):
    if os.path.exists(p):
        return p
    for _ in range(3):
        try:
            with (
                urllib.request.urlopen(
                    urllib.request.Request(u, headers={"User-Agent": "dataset-download"}), timeout=t
                ) as r,
                open(p + ".t", "wb") as f,
            ):
                shutil.copyfileobj(r, f)
            os.replace(p + ".t", p)
            return p
        except Exception as e:
            err = e
    return None


def rd(p, m=1536):  # read, longest side at most m
    a = cv2.imread(p)
    if a is None:
        return None, 1
    k = min(1, m / max(a.shape[:2]))
    return (cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else a), k


def oi():  # Open Images: photos of chickens of all colours, from all sides
    R = {}
    o = T + "/oi"
    os.makedirs(o, exist_ok=True)
    for sp, f in (("test", "v5/test-annotations-bbox.csv"), ("validation", "v5/validation-annotations-bbox.csv")) + (
        () if SMALL else (("train", "v6/oidv6-train-annotations-bbox.csv"),)
    ):
        sh(f"curl -s --retry 3 {OI}{f} | grep '{HEN},' > {T}/{sp}.csv")
        for r in csv.reader(open(f"{T}/{sp}.csv")):
            R.setdefault((sp, r[0]), []).append(
                (
                    float(r[4]),
                    float(r[6]),
                    float(r[5]),
                    float(r[7]),
                    r[10] == "1",
                    r[11] == "1",
                    r[12] == "1" if len(r) > 12 else False,
                )
            )
    J = list(R)
    if SMALL:
        J = J[:40]
    with ThreadPoolExecutor(24) as ex:
        ok = list(
            ex.map(
                lambda k: get(f"https://s3.amazonaws.com/open-images-dataset/{k[0]}/{k[1]}.jpg", f"{o}/{k[1]}.jpg"), J
            )
        )
    L = []
    for k, p in zip(J, ok):
        b = R[k]
        if p and not any(x[4] or x[5] for x in b):
            L.append((p, "rel", [x[:4] for x in b], k[0]))  # skip pictures where a flock is one box, and drawings
    print("open images", len(J), "pictures,", len(L), "usable,", sum(len(x[2]) for x in L), "hens", flush=True)
    M = []  # cut-outs
    for sp in ("validation", "test") if SMALL else ("train", "validation", "test"):
        sh(f"curl -s --retry 3 {OI}v5/{sp}-annotations-object-segmentation.csv | grep '{HEN},' > {T}/m_{sp}.csv")
        rows = list(csv.reader(open(f"{T}/m_{sp}.csv")))
        by = {}
        for r in rows:
            by.setdefault(r[0][0], []).append(r)

        def one(h):
            z = f"{T}/mz_{sp}_{h}.zip"
            if not get(f"{OI}v5/{sp}-masks/{sp}-masks-{h}.zip", z, 300):
                return []
            q = []
            with zipfile.ZipFile(z) as Z:
                have = set(Z.namelist())
                for r in by[h]:
                    if r[0] in have:
                        open(f"{o}/{r[0]}", "wb").write(Z.read(r[0]))
                        q.append((f"{o}/{r[1]}.jpg", f"{o}/{r[0]}", sp, r[1]))
            os.remove(z)
            return q

        H = sorted(by)[: 2 if SMALL else 16]
        with ThreadPoolExecutor(3) as ex:
            [M.extend(q) for q in ex.map(one, H)]
    need = sorted({(q[2], q[3]) for q in M if not os.path.exists(q[0])})
    with ThreadPoolExecutor(24) as ex:
        list(
            ex.map(
                lambda k: get(f"https://s3.amazonaws.com/open-images-dataset/{k[0]}/{k[1]}.jpg", f"{o}/{k[1]}.jpg"),
                need[:20] if SMALL else need,
            )
        )
    M = [q for q in M if os.path.exists(q[0])]
    print("cut-out masks", len(M), flush=True)
    return L, M


ALIVE = """
import sys,json,torch
from ultralytics import YOLO
P=json.load(open(sys.argv[1]));M=YOLO(sys.argv[3]);D={};FOOD={39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,60}
for i in range(0,len(P),16):
    for p,r in zip(P[i:i+16],M.predict(P[i:i+16],imgsz=640,conf=.12,device=0 if torch.cuda.is_available() else 'cpu',verbose=False)):
        c=r.boxes.cls.int().tolist();f=r.boxes.conf.tolist();b=r.boxes.xyxyn.tolist();D[p]=dict(bird=[b[j]+[f[j]] for j in range(len(c)) if c[j]==14],food=max([f[j] for j in range(len(c)) if c[j] in FOOD] or [0]))
json.dump(D,open(sys.argv[2],'w'))
"""


def ov(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    if w <= 0 or h <= 0:
        return 0
    return w * h / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - w * h)


def alive(L, M):  # Open Images also calls roast chicken "chicken": keep only living birds
    P = sorted({x[0] for x in L} | {x[0] for x in M})
    json.dump(P, open(T + "/p.json", "w"))
    open(T + "/alive.py", "w").write(ALIVE)
    sh(f"{sys.executable} {T}/alive.py {T}/p.json {T}/alive.json " + os.environ.get("CHECK", "yolo26x.pt"))
    D = json.load(open(T + "/alive.json"))

    def good(p, b, c, food):
        d = D.get(p)
        return bool(d) and d["food"] < food and any(q[4] >= c and ov(q, b) >= 0.4 for q in d["bird"])

    L2 = [
        x
        for x in L
        if D.get(x[0]) and D[x[0]]["food"] < 0.4 and sum(good(x[0], b, 0.12, 1) for b in x[2]) >= 0.6 * len(x[2])
    ]
    M2 = []
    for x in M:
        k = cv2.imread(x[1], 0)
        if k is None:
            continue
        ys, xs = np.where(k > 127)
        if len(ys) and good(
            x[0],
            (xs.min() / k.shape[1], ys.min() / k.shape[0], (xs.max() + 1) / k.shape[1], (ys.max() + 1) / k.shape[0]),
            0.45,
            0.25,
        ):
            M2.append(x)
    print("living birds only: pictures", len(L), "->", len(L2), " cut-outs", len(M), "->", len(M2), flush=True)
    return L2, M2


def coco(js, root, cap=None, bad=None):
    d = json.load(open(js))
    cat = {
        c["id"]
        for c in d["categories"]
        if re.search("chicken|hen|broiler|ayam|layer|bird|rooster|cock", c["name"], re.I)
    } or {c["id"] for c in d["categories"]}
    A = {}
    for a in d["annotations"]:
        if a["category_id"] in cat:
            A.setdefault(a["image_id"], []).append(a)
    f = {
        os.path.basename(p): p
        for p in glob.glob(root + "/**/*", recursive=True)
        if p.lower().endswith((".jpg", ".jpeg", ".png"))
    }
    L = []
    for i in d["images"]:
        p = f.get(os.path.basename(i["file_name"].replace("\\", "/")))
        if p and A.get(i["id"]):
            L.append(
                (
                    p,
                    "abs",
                    [
                        (a["bbox"][0], a["bbox"][1], a["bbox"][0] + a["bbox"][2], a["bbox"][1] + a["bbox"][3])
                        for a in A[i["id"]]
                    ],
                    [a.get("segmentation") for a in A[i["id"]]],
                    (i.get("width"), i.get("height")),
                )
            )
    random.shuffle(L)
    return L[:cap] if cap else L


def cut(a):  # one hen on transparent ground
    try:
        p, m, _, _ = a
        im = cv2.imread(p)
        if im is None:
            return None
        if isinstance(m, str):
            k = cv2.imread(m, 0)
            if k is None:
                return None
            k = cv2.resize(k, (im.shape[1], im.shape[0]))
        else:
            k = np.zeros(im.shape[:2], np.uint8)
            for q in m:
                cv2.fillPoly(k, [np.array(q, float).reshape(-1, 2).round().astype(int)], 255)
        ys, xs = np.where(k > 127)
        if len(ys) < 3500:
            return None
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        if isinstance(m, str) and ((y0 < 4) + (x0 < 4) + (y1 > im.shape[0] - 4) + (x1 > im.shape[1] - 4)) > 0:
            return None  # cut off by the picture edge: often only a head
        if min(y1 - y0, x1 - x0) < 60 or max(y1 - y0, x1 - x0) / min(y1 - y0, x1 - x0) > 4:
            return None
        n, lab, st, _ = cv2.connectedComponentsWithStats((k > 127).astype(np.uint8))
        if n > 1 and st[1:, 4].max() < 0.85 * (k > 127).sum():
            return None
        c = np.dstack([im[y0:y1, x0:x1], cv2.GaussianBlur(cv2.erode(k[y0:y1, x0:x1], np.ones((3, 3))), (3, 3), 0)])
        s = min(1, 420 / max(c.shape[:2]))
        return cv2.resize(c, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    except Exception:
        return None


def tint(c, dark=False):  # change feather colour: black, brown, red-brown, buff, grey, white
    b = c[..., :3].astype(np.float32)
    h = cv2.cvtColor(c[..., :3], cv2.COLOR_BGR2HSV)
    red = ((h[..., 0] < 8) | (h[..., 0] > 170)) & (h[..., 1] > 120) & (h[..., 2] > 70)
    g = b.mean(2, keepdims=True)
    w = c[..., 3] > 128
    if not w.any():
        return c
    m = max(g[w].mean(), 20)
    t = random.choice(
        [
            (22, 22, 26),
            (16, 16, 18),
            (30, 28, 30),
            (45, 40, 42),
            (28, 45, 85),
            (24, 34, 60),
            (35, 60, 120),
            (40, 50, 60),
        ]
        if dark
        else [
            (22, 22, 26),
            (30, 28, 30),
            (28, 45, 85),
            (35, 60, 120),
            (45, 95, 165),
            (130, 175, 205),
            (110, 110, 115),
            (215, 225, 230),
            (40, 50, 60),
        ]
    )
    n = g / m * np.array(t, np.float32)
    n = np.clip(n + (g - m) * 0.22, 0, 255)
    b = np.where(red[..., None], b, n)
    r = c.copy()
    r[..., :3] = b.astype(np.uint8)
    return r


def phone(im):  # dim light, moving phone, small and squeezed video
    if random.random() < 0.35:
        return im
    if random.random() < 0.5:
        g = random.uniform(0.4, 1.1)
        t = np.array([random.uniform(0.8, 1.1), 1, random.uniform(0.92, 1.14)])
        c = random.uniform(0.6, 1.1)
        im = np.clip(((im.astype(np.float32) - 128) * c + 128) * g * t + random.uniform(0, 18), 0, 255).astype(np.uint8)
    if random.random() < 0.4:
        k = random.choice([5, 7, 9, 13])
        K = np.zeros((k, k), np.float32)
        K[k // 2] = 1
        K = cv2.warpAffine(K, cv2.getRotationMatrix2D((k / 2 - 0.5, k / 2 - 0.5), random.uniform(-40, 40), 1), (k, k))
        im = cv2.filter2D(im, -1, K / max(K.sum(), 1e-3))
    if random.random() < 0.5:
        f = random.uniform(0.45, 0.85)
        H, W = im.shape[:2]
        q = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        q = cv2.imdecode(cv2.imencode(".jpg", q, [1, random.randint(18, 60)])[1], 1)
        im = cv2.resize(q, (W, H))
    return im


def thing():  # drinkers, buckets, crates: things in a shed that are not hens
    w, h = 160, 200
    a = np.zeros((h, w, 4), np.uint8)
    col = random.choice(
        [(226, 230, 233), (205, 212, 216), (235, 236, 230), (60, 50, 200), (190, 110, 40), (45, 45, 48), (60, 150, 200)]
    )
    b = random.choice([(35, 35, 38), (40, 40, 190), (170, 170, 175), (60, 90, 60)])
    k = random.random()
    if k < 0.6:  # white drinker with a tray
        cv2.ellipse(a, (80, 72), (60, 58), 0, 0, 360, (*col, 255), -1)
        cv2.rectangle(a, (20, 72), (140, 158), (*col, 255), -1)
        for y in range(80, 156, random.choice([14, 19, 26])):
            cv2.line(a, (20, y), (140, y), (*[int(v * 0.88) for v in col], 255), 2)
        cv2.ellipse(a, (80, 166), (random.randint(60, 78), random.randint(16, 28)), 0, 0, 360, (*b, 255), -1)
    elif k < 0.8:
        cv2.fillPoly(a, [np.array([[24, 20], [136, 20], [122, 190], [38, 190]])], (*col, 255))
        cv2.ellipse(a, (80, 20), (56, 13), 0, 0, 360, (*b, 255), -1)
    else:  # crate
        cv2.rectangle(a, (4, 40), (156, 170), (*col, 255), -1)
        for y in range(56, 160, 18):
            for x in range(14, 146, 22):
                cv2.rectangle(a, (x, y), (x + 14, y + 7), (*[int(v * 0.35) for v in col], 255), -1)
    s = np.clip(1.05 - 0.35 * np.abs(np.linspace(-1, 1, w) - random.uniform(-0.5, 0.5)), 0.5, 1.1)[None, :, None]
    a[..., :3] = np.clip(a[..., :3] * s + np.random.normal(0, 3, (h, w, 1)), 0, 255).astype(np.uint8)
    a[..., 3] = cv2.GaussianBlur(a[..., 3], (3, 3), 0)
    return a


C = []


def norm(it):  # -> picture, boxes in pixels
    a, k = rd(it[0])
    if a is None:
        return None, []
    H, W = a.shape[:2]
    if it[1] == "rel":
        B = [(x0 * W, y0 * H, x1 * W, y1 * H) for x0, y0, x1, y1 in it[2]]
    else:
        q0 = cv2.imread(it[0], cv2.IMREAD_REDUCED_GRAYSCALE_8) if 0 else None
        s = k * 1.0
        if len(it) > 4 and it[4] and it[4][0]:
            s = W / it[4][0]
        B = [tuple(v * s for v in b) for b in it[2]]
    return a, B


def crowd(a):  # a labelled picture with many more hens added, overlapping; the visible part of each is its box
    i, it, seed = a
    random.seed(seed)
    np.random.seed(seed % 2**31)
    im, B = norm(it)
    if im is None:
        return 0
    S = 960
    k = S / min(im.shape[:2]) * random.uniform(1, 1.35)
    im = cv2.resize(im, None, fx=k, fy=k)
    H, W = im.shape[:2]
    x, y = random.randint(0, W - S), random.randint(0, H - S)
    im = im[y : y + S, x : x + S].copy()
    B = [(max(b[0] * k - x, 0), max(b[1] * k - y, 0), min(b[2] * k - x, S), min(b[3] * k - y, S)) for b in B]
    B = [b for b in B if b[2] - b[0] > 8 and b[3] - b[1] > 8]
    dark = random.random() < 0.5
    N = int(
        random.uniform(20, 95)
        if dark
        else random.choice([random.uniform(6, 20), random.uniform(20, 45), random.uniform(45, 85)])
    )
    s0 = random.uniform(90, 280) * (1 if N < 20 else 0.8 if N < 45 else 0.6)
    top = random.uniform(0, 0.45) * S
    per = random.uniform(0.5, 1)
    ids = np.zeros((S, S), np.int32)
    P = []
    cx, cy = random.uniform(0.2, 0.8) * S, random.uniform(0.3, 0.8) * S
    sp = min(0.4 * S, s0 * (per + 1) / 2 * N**0.5 * (random.uniform(0.13, 0.3) if dark else random.uniform(0.17, 0.42)))
    TH = set(random.sample(range(N), min(N, random.randint(1, 3)))) if random.random() < 0.5 else set()
    for _ in range(N):
        if random.random() < 0.85:
            P.append((np.random.normal(cy, sp * 0.7), np.random.normal(cx, sp)))
        else:
            P.append((random.uniform(top, S), random.uniform(0, S)))
    P = sorted((min(max(p[0], top), S + 30), min(max(p[1], -20), S + 20)) for p in P)
    area = []
    for n, (py, px) in enumerate(P):
        nh = n in TH
        c = thing() if nh else random.choice(C)
        if not nh and random.random() < (0.92 if dark else 0.45):
            c = tint(c, dark and random.random() < 0.85)
        if random.random() < 0.5:
            c = c[:, ::-1]
        z = s0 * (per + (1 - per) * max(0, py - top) / (S - top + 1)) * random.uniform(0.8, 1.2) / max(c.shape[:2])
        w, h = max(12, int(c.shape[1] * z)), max(12, int(c.shape[0] * z))
        c = cv2.resize(c, (w, h), interpolation=cv2.INTER_AREA)
        if not nh and random.random() < 0.35:
            M = cv2.getRotationMatrix2D((w / 2, h / 2), random.uniform(-35, 35), 1)
            c = cv2.warpAffine(c, M, (w, h))
        X, Y = int(px - w / 2), int(py - h)
        x0, y0, x1, y1 = max(0, X), max(0, Y), min(S, X + w), min(S, Y + h)
        m = c[max(0, y0 - Y) : max(0, y1 - Y), max(0, x0 - X) : max(0, x1 - X)]
        if x1 - x0 < 6 or y1 - y0 < 6:
            area.append(0)
            continue
        al = m[..., 3:].astype(np.float32) / 255
        r = im[y0:y1, x0:x1].astype(np.float32)
        sh_ = cv2.GaussianBlur(al[..., 0], (0, 0), max(1, h * 0.05))[..., None]
        r = r * (1 - 0.35 * sh_)
        f = m[..., :3].astype(np.float32) * random.uniform(0.6, 1.15)
        im[y0:y1, x0:x1] = np.clip(f * al + r * (1 - al), 0, 255)
        q = ids[y0:y1, x0:x1]
        q[al[..., 0] > 0.5] = n + 1
        area.append(0 if nh else int((c[..., 3] > 128).sum()))
    R = []
    for b in B:
        x0, y0, x1, y1 = map(int, b)
        q = ids[y0:y1, x0:x1] == 0
        if q.size and q.mean() > 0.3:
            ys, xs = np.where(q)
            cols = np.where(q.mean(0) > 0.15)[0]
            rows = np.where(q.mean(1) > 0.15)[0]
            R.append((x0 + cols[0], y0 + rows[0], x0 + cols[-1] + 1, y0 + rows[-1] + 1)) if len(cols) and len(
                rows
            ) else 0
    fl = ids.ravel()
    cnt = np.bincount(fl, minlength=len(P) + 1)
    vis = [n for n in range(len(P)) if area[n] and cnt[n + 1] >= max(0.16 * area[n], 90)]
    for n in vis:
        ys, xs = np.where(ids == n + 1)
        xa, xb = np.percentile(xs, [0.5, 99.5])
        ya, yb = np.percentile(ys, [0.5, 99.5])
        R.append((xa, ya, xb + 1, yb + 1))
    if dark and random.random() < 0.6:
        g = random.uniform(0.35, 0.85)
        im = np.clip(im.astype(np.float32) * g + random.uniform(0, 10), 0, 255).astype(np.uint8)
    return save(phone(im), R, "train", f"c{i:05d}")


def save(im, R, sp, name, cls=14):
    H, W = im.shape[:2]
    L = []
    for b in R:
        x0, y0, x1, y1 = max(0, b[0]), max(0, b[1]), min(W, b[2]), min(H, b[3])
        if x1 - x0 >= 6 and y1 - y0 >= 6:
            L.append(f"{cls} {(x0 + x1) / 2 / W:.5f} {(y0 + y1) / 2 / H:.5f} {(x1 - x0) / W:.5f} {(y1 - y0) / H:.5f}")
    if not L:
        return 0
    cv2.imwrite(f"{OUT}/images/{sp}/{name}.jpg", im, [1, 90])
    open(f"{OUT}/labels/{sp}/{name}.txt", "w").write("\n".join(L))
    return len(L)


def plain(a):
    i, it, sp, deg = a
    random.seed(i)
    np.random.seed(i)
    im, B = norm(it)
    if im is None:
        return 0
    return save(phone(im) if deg else im, B, sp, f"{sp[0]}{i:05d}")


def init(c):
    global C
    C = c


def main():
    for d in ("images", "labels"):
        for s in ("train", "val", "test"):
            os.makedirs(f"{OUT}/{d}/{s}", exist_ok=True)
    G, M = alive(*oi())
    cv = T + "/cv"
    J0 = glob.glob(IN + "/**/instances_Train.json", recursive=True)
    if J0:
        cv = os.path.dirname(os.path.dirname(J0[0]))
    elif not SMALL:
        sh(
            f"curl -s --retry 5 -L -o {T}/cd.zip https://zenodo.org/api/records/20672799/files/ChickenDet.zip/content; mkdir -p {cv}; unzip -q {T}/cd.zip -d {cv}; rm {T}/cd.zip"
        )
    j = {os.path.basename(p): p for p in glob.glob(cv + "/**/instances_*.json", recursive=True)}
    V = {
        k: coco(p, cv + f"/images/{k}" if os.path.isdir(cv + f"/images/{k}") else cv)
        for k in ("Train", "Validation", "Test")
        for n, p in j.items()
        if k in n
    }
    print({k: len(v) for k, v in V.items()}, flush=True)
    O = []
    for p in glob.glob(IN + "/**/*.json", recursive=True):
        if "instances_" in p:
            continue
        try:
            q = coco(p, os.path.dirname(p), 400)
            print(p[-60:], len(q), flush=True)
            O += q
        except Exception as e:
            print("skip", p[-60:], repr(e)[:80], flush=True)
    H = [g for g in G if g[3] == "test"]
    Gt = [g for g in G if g[3] != "test"] or G[:20]
    random.shuffle(H)
    n = 0
    J = []
    for g in Gt:
        J.append((len(J), g, "train", True))
    for g in V.get("Train", [])[:3000]:
        J.append((len(J), g, "train", True))
    for g in O:
        J += [(len(J) + t, g, "train", t > 0) for t in range(2)]
    for g in H[:60]:
        J.append((len(J), g, "val", False))
    for g in V.get("Validation", [])[:60]:
        J.append((len(J), g, "val", False))
    for g in H[60:]:
        J.append((len(J), g, "test", False))
    for g in V.get("Test", [])[:120]:
        J.append((len(J), g, "test", False))
    with Pool(os.cpu_count()) as p:
        print("hens in plain pictures", sum(p.imap_unordered(plain, J, 16)), flush=True)
        c = [x for x in p.imap_unordered(cut, [m for m in M if m[2] != "test" or SMALL], 8) if x is not None]
        w = []
        for g in random.sample(V.get("Train", []), min(700, len(V.get("Train", [])))):
            z = [s for s in g[3] if isinstance(s, list) and s]
            w += [(g[0], s, 0, 0) for s in random.sample(z, min(2, len(z)))]
        c2 = [x for x in p.imap_unordered(cut, w, 8) if x is not None]
        print("cut-outs", len(c), "coloured +", len(c2), "white", flush=True)
    if len(c2) > 0.5 * len(c):
        c2 = c2[: len(c) // 2 + 1]
    base = Gt + V.get("Train", [])[:800] + O
    K = [(i, random.choice(base), 1000 + i) for i in range(60 if SMALL else 7000)]
    with Pool(os.cpu_count(), init, (c + c2,)) as p:
        print("hens in crowd pictures", sum(p.imap_unordered(crowd, K, 8)), flush=True)
    E = 0
    for r in glob.glob(IN + "/**/labels", recursive=True):  # egg pictures (all classes are eggs)
        fs = glob.glob(r + "/**/*.txt", recursive=True)
        random.shuffle(fs)
        for f in fs[:250]:
            b = f.replace("/labels", "/images")[:-4]
            p = next((b + e for e in (".jpg", ".png", ".jpeg", ".JPG") if os.path.exists(b + e)), None)
            if not p:
                continue
            im, _ = rd(p, 1280)
            if im is None:
                continue
            Hh, Ww = im.shape[:2]
            R = []
            for l in open(f):
                q = [float(v) for v in l.split()[1:]]
                if len(q) == 4:
                    R.append(
                        ((q[0] - q[2] / 2) * Ww, (q[1] - q[3] / 2) * Hh, (q[0] + q[2] / 2) * Ww, (q[1] + q[3] / 2) * Hh)
                    )
                elif len(q) > 5:
                    xs, ys = q[::2], q[1::2]
                    R.append((min(xs) * Ww, min(ys) * Hh, max(xs) * Ww, max(ys) * Hh))
            E += save(phone(im), R, "train", f"e{E:05d}", 32) > 0
    print("egg pictures", E, flush=True)
    print({s: len(os.listdir(f"{OUT}/images/{s}")) for s in ("train", "val", "test")}, flush=True)


if __name__ == "__main__":
    main()
