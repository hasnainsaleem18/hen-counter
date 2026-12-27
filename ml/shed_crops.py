# practice crops from the owner's marked pictures; in some of them many more of the owner's own hens are added, standing in front of each other
import cv2, json, sys, os, random, glob, numpy as np
from multiprocessing import Pool

P, CUT, OUT, N, SZ, MIX, SEED = (
    sys.argv[1],
    sys.argv[2],
    sys.argv[3],
    int(sys.argv[4]),
    int(sys.argv[5]),
    float(sys.argv[6]),
    int(sys.argv[7]),
)
cv2.setNumThreads(1)
J = json.load(open(P + "/new.json"))
K = sorted(J)
WT = [J[k].get("w", 1) * (6 + min(40, len(J[k]["b"]))) for k in K]
FEW = [k for k in K if len(J[k]["b"]) <= 7] or K
for d in ("images", "labels"):
    os.makedirs(f"{OUT}/{d}", exist_ok=True)
C = sorted(glob.glob(CUT + "/*.png"))


def phone(im):
    if random.random() < 0.35:
        return im
    H, W = im.shape[:2]
    if random.random() < 0.5:
        g = random.uniform(0.4, 1.05)
        t = np.array([random.uniform(0.85, 1.05), 1, random.uniform(0.95, 1.14)])
        c = random.uniform(0.65, 1)
        f = im.astype(np.float32)
        im = np.clip(((f - 128) * c + 128) * g * t + random.uniform(0, 18), 0, 255).astype(np.uint8)
    if random.random() < 0.5:
        k = random.choice([5, 7, 9, 13, 17])
        q = np.zeros((k, k), np.float32)
        q[k // 2] = 1 / k
        q = cv2.warpAffine(q, cv2.getRotationMatrix2D((k / 2 - 0.5, k / 2 - 0.5), random.uniform(-35, 35), 1), (k, k))
        im = cv2.filter2D(im, -1, q / max(q.sum(), 1e-6))
    if random.random() < 0.65:
        f = random.uniform(0.4, 0.8)
        q = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        if random.random() < 0.4:
            q = cv2.bilateralFilter(q, 5, random.uniform(15, 45), 3)
        q = cv2.imdecode(cv2.imencode(".jpg", q, [1, random.randint(16, 60)])[1], 1)
        im = cv2.resize(q, (W, H), interpolation=cv2.INTER_LINEAR)
    return im


def paste(im, B):
    H, W = im.shape[:2]
    B = [list(map(float, b[:4])) for b in B]
    q = np.array(B).reshape(-1, 4)
    if len(q) >= 5:  # size of a hen at each height, read from the hens already marked
        s = np.sqrt((q[:, 2] - q[:, 0]) * (q[:, 3] - q[:, 1]))
        y = q[:, 3]
        A = np.vstack([y, np.ones(len(y))]).T
        k, c0 = np.linalg.lstsq(A, s, rcond=None)[0]
        med = np.median(s)
        if k < 0:
            k, c0 = 0, med
        size = lambda yy: float(np.clip(k * yy + c0, 0.55 * med, 2 * med))
        top = float(np.percentile(y, 8))
        cx, cy = random.choice(B)[::2], 0
        cx = (cx[0] + cx[1]) / 2
        cy = float(np.median(y))
    else:
        s0 = random.uniform(0.09, 0.2) * max(H, W)
        top = random.uniform(0.38, 0.55) * H
        size = lambda yy: s0 * (0.55 + 0.45 * (yy - top) / (H - top + 1))
        cx, cy = random.uniform(0.15, 0.85) * W, random.uniform(top, 0.9 * H)
    n = int(random.choice([random.uniform(2, 8), random.uniform(8, 22), random.uniform(20, 45)]))
    sp = size(cy) * max(1, n) ** 0.5 * random.uniform(0.28, 0.6)
    ids = np.zeros((H, W), np.int32)
    area = []
    g0 = random.uniform(0.8, 1.1)
    Q = []
    for _ in range(n):
        x, y = (
            (np.random.normal(cx, sp), np.random.normal(cy, sp * 0.6))
            if random.random() < 0.85
            else (random.uniform(0, W), random.uniform(top, H))
        )
        Q.append((min(max(y, top), H + 0.25 * size(H)), min(max(x, -10), W + 10)))
    for i, (y, x) in enumerate(sorted(Q)):
        c = cv2.imread(random.choice(C), cv2.IMREAD_UNCHANGED)
        z = size(y) * random.uniform(0.85, 1.15) / (c.shape[0] * c.shape[1]) ** 0.5
        if z > 1.6:
            z = 1.6
        w, h = max(8, int(c.shape[1] * z)), max(8, int(c.shape[0] * z))
        c = cv2.resize(c, (w, h), interpolation=cv2.INTER_AREA if z < 1 else cv2.INTER_LINEAR)
        if random.random() < 0.5:
            c = c[:, ::-1]
        if random.random() < 0.3:
            c = cv2.warpAffine(c, cv2.getRotationMatrix2D((w / 2, h / 2), random.uniform(-14, 14), 1), (w, h))
        X, Y = int(x - w / 2), int(y - h)
        x0, y0, x1, y1 = max(0, X), max(0, Y), min(W, X + w), min(H, Y + h)
        if x1 - x0 < 8 or y1 - y0 < 8:
            area.append(0)
            continue
        m = c[y0 - Y : y1 - Y, x0 - X : x1 - X]
        al = m[..., 3:].astype(np.float32) / 255
        r = im[y0:y1, x0:x1].astype(np.float32)
        d = cv2.GaussianBlur(al[..., 0], (0, 0), max(1, h * 0.05))[..., None]
        r = r * (1 - 0.3 * d)
        f = np.clip(m[..., :3].astype(np.float32) * g0 * random.uniform(0.85, 1.12), 0, 255)
        im[y0:y1, x0:x1] = (f * al + r * (1 - al)).astype(np.uint8)
        v = ids[y0:y1, x0:x1]
        v[al[..., 0] > 0.5] = i + 1
        area.append(int((c[..., 3] > 128).sum()))
    R = []
    for b in B:
        x0, y0, x1, y1 = [int(v) for v in b]
        v = ids[max(0, y0) : y1, max(0, x0) : x1] == 0
        if v.size and v.mean() > 0.35:
            co = np.where(v.mean(0) > 0.15)[0]
            ro = np.where(v.mean(1) > 0.15)[0]
            if len(co) and len(ro):
                R.append([max(0, x0) + co[0], max(0, y0) + ro[0], max(0, x0) + co[-1] + 1, max(0, y0) + ro[-1] + 1])
    cnt = np.bincount(ids.ravel(), minlength=len(Q) + 1)
    for i, a in enumerate(area):
        if a and cnt[i + 1] >= max(0.17 * a, 120):
            ys, xs = np.where(ids == i + 1)
            xa, xb = np.percentile(xs, [0.5, 99.5])
            ya, yb = np.percentile(ys, [0.5, 99.5])
            R.append([xa, ya, xb + 1, yb + 1])
    return im, R


def one(i):
    random.seed(SEED * 100003 + i * 7 + 1)
    np.random.seed((SEED * 7919 + i) % 2**31)
    while 1:
        mix = bool(C) and random.random() < MIX
        n = random.choice(FEW) if mix and random.random() < 0.5 else random.choices(K, WT)[0]
        im = cv2.imread(f"{P}/new/{n}")
        h, w = im.shape[:2]
        for q in J[n]["h"]:  # parts nobody can judge are wiped out
            a, b, c, d = [int(v) for v in q]
            p = im[b:d, a:c]
            if p.size:
                m = np.zeros((h, w), np.uint8)
                m[b:d, a:c] = 255
                y0, y1, x0, x1 = max(0, b - 30), min(h, d + 30), max(0, a - 30), min(w, c + 30)
                im[y0:y1, x0:x1] = cv2.inpaint(im[y0:y1, x0:x1], m[y0:y1, x0:x1], 5, cv2.INPAINT_TELEA)
        B = J[n]["b"]
        if mix:
            im, B = paste(im, B)
        lo = SZ / max(h, w)
        k = lo if random.random() < 0.3 else float(np.exp(random.uniform(np.log(lo), np.log(1.35))))
        im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
        H, W = im.shape[:2]
        x, y = random.randint(0, max(0, W - SZ)), random.randint(0, max(0, H - SZ))
        p = im[y : y + SZ, x : x + SZ]
        z = np.full((SZ, SZ, 3), 114, np.uint8)
        ph, pw = p.shape[:2]
        z[:ph, :pw] = phone(p)
        R = []
        for b in B:
            b = [t * k for t in b[:4]]
            a = [max(b[0] - x, 0), max(b[1] - y, 0), min(b[2] - x, pw), min(b[3] - y, ph)]
            if (
                a[2] - a[0] < 8
                or a[3] - a[1] < 8
                or (a[2] - a[0]) * (a[3] - a[1]) < 0.22 * (b[2] - b[0]) * (b[3] - b[1])
            ):
                continue
            R.append(((a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a[2] - a[0], a[3] - a[1]))
        if not R and len(B) and random.random() < 0.8:
            continue
        break
    f = f"x{SEED}_{i:05d}"
    cv2.imwrite(f"{OUT}/images/{f}.jpg", z, [1, 92])
    open(f"{OUT}/labels/{f}.txt", "w").write("\n".join("14 " + " ".join(f"{t / SZ:.5f}" for t in r) for r in R))
    return len(R)


if __name__ == "__main__":
    with Pool(min(4, os.cpu_count())) as p:
        print("shed crops", N, "hens", sum(p.imap_unordered(one, range(N), 8)), "own hens to add", len(C), flush=True)
