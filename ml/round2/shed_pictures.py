# Training pictures: pieces of the shed photos with teacher labels, plus real egg cut-outs blended onto the floor.
import cv2, glob, os, random, shutil, sys, numpy as np
from teacher_marks import labels

B = os.environ["SHED"] + "/"  # the private folder with the shed pictures
HOLD = {"4409", "4410", "4411", "4403", "4393", "4392"}
sys.path.insert(0, os.environ["SHED"])
# Private: EGGS = real eggs, marked by eye {picture: [(x, y, w, h)]}. BAD = marks that are a drinker, a feeder or a wall.
from marks import BAD, EGGS

random.seed(11)
np.random.seed(11)
shutil.rmtree(B + "ds2", ignore_errors=True)
for s in ("train", "val"):
    for d in ("images", "labels"):
        os.makedirs(B + f"ds2/{d}/{s}")
cuts = [cv2.imread(p, -1) for p in sorted(glob.glob(B + "egg/*.png"))]
S = 960


def floor(im):  # wood shavings: tan, mid bright, busy texture
    h = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
    m = cv2.blur(g, (31, 31))
    sd = np.sqrt(np.maximum(cv2.blur(g * g, (31, 31)) - m * m, 0))
    tan = cv2.blur(
        ((h[..., 0] < 26) & (h[..., 1] > 25) & (h[..., 1] < 190) & (h[..., 2] > 45)).astype(np.float32), (41, 41)
    )
    return (tan > 0.8) & (sd > 11)


def paste(im, ok, boxes, n):
    ys, xs = np.where(ok)
    out = []
    if len(ys) < 3000:
        return out
    for _ in range(n):
        for _ in range(20):
            i = random.randrange(len(ys))
            y, x = int(ys[i]), int(xs[i])
            s = random.uniform(20, 34) * (0.7 + 0.8 * y / S)
            if (
                s / 2 + 3 < x < S - s / 2 - 3
                and s / 2 + 3 < y < S - s / 2 - 3
                and not any(a - 4 < x < c + 4 and b - 4 < y < d + 4 for a, b, c, d in boxes)
                and not any(abs(x - o[0]) < s and abs(y - o[1]) < s for o in out)
            ):
                break
        else:
            continue
        e = random.choice(cuts).astype(np.float32)
        k = s / max(e.shape[:2])
        p = int(max(e.shape[:2]) * 0.45)
        e = cv2.copyMakeBorder(e, p, p, p, p, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
        H, W = e.shape[:2]
        M = cv2.getRotationMatrix2D((W / 2, H / 2), random.uniform(0, 360), k)
        c = int(s * 1.7) | 1
        M[:, 2] += [c / 2 - W / 2, c / 2 - H / 2]
        a = cv2.warpAffine(e[..., 3] / 255, M, (c, c), flags=cv2.INTER_AREA)
        rgb = (
            cv2.warpAffine(e[..., :3] * (e[..., 3:] / 255), M, (c, c), flags=cv2.INTER_AREA)
            / np.maximum(a, 1e-3)[..., None]
        )
        x0, y0 = x - c // 2, y - c // 2
        if x0 < 0 or y0 < 0 or x0 + c > S or y0 + c > S:
            continue
        r = im[y0 : y0 + c, x0 : x0 + c].astype(np.float32)
        t = r.reshape(-1, 3).mean(0)
        tint = t / t.mean()
        L = random.uniform(1.15, 1.75) * t.mean()
        egg = np.clip(rgb / max(rgb[a > 0.5].mean(), 1) * L * (0.35 + 0.65 * tint), 0, 250) if (a > 0.5).any() else rgb
        gy = egg.mean(2, keepdims=True)
        egg = gy + (egg - gy) * random.uniform(0.25, 0.65)  # farm eggs are paler than studio photos
        egg *= np.linspace(1.08, 0.72, c)[:, None, None]  # light from above
        sh = cv2.GaussianBlur(np.roll(a, max(1, int(s * 0.1)), 0), (0, 0), s * 0.1)[..., None]
        r = r * (1 - 0.5 * sh)
        if random.random() < 0.55:  # partly sunk in the shavings
            cut = np.arange(c)[:, None] > c / 2 + s * random.uniform(0.12, 0.38) + np.random.normal(0, 1.5, (1, c))
            a = a * ~cut
        a = cv2.GaussianBlur(a, (0, 0), random.uniform(0.5, 1))
        im[y0 : y0 + c, x0 : x0 + c] = np.clip(
            egg * a[..., None] + r * (1 - a[..., None]) + np.random.normal(0, 2, r.shape), 0, 255
        )
        q = np.where(a > 0.4)
        if len(q[0]) < 60:
            im[y0 : y0 + c, x0 : x0 + c] = r
            continue
        out.append(
            (
                (q[1].min() + q[1].max()) / 2 + x0,
                (q[0].min() + q[0].max()) / 2 + y0,
                q[1].max() - q[1].min() + 1,
                q[0].max() - q[0].min() + 1,
            )
        )
    return out


def phone(im):  # like a video sent by WhatsApp: evening light, moving phone, small, squeezed hard
    if random.random() < 0.25:
        return im
    if random.random() < 0.5:
        g = random.uniform(0.45, 0.95)
        t = np.array([random.uniform(0.85, 1.05), 1, random.uniform(0.95, 1.12)])
        c = random.uniform(0.65, 1)
        f = im.astype(np.float32)
        im = np.clip(((f - 128) * c + 128) * g * t + random.uniform(0, 18), 0, 255).astype(np.uint8)
    if random.random() < 0.55:
        k = random.choice([5, 7, 9, 13, 17])
        K = np.zeros((k, k), np.float32)
        K[k // 2] = 1 / k
        K = cv2.warpAffine(K, cv2.getRotationMatrix2D((k / 2 - 0.5, k / 2 - 0.5), random.uniform(-30, 30), 1), (k, k))
        im = cv2.filter2D(im, -1, K / K.sum())
    if random.random() < 0.75:
        f = random.uniform(0.4, 0.75)
        q = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        if random.random() < 0.4:
            q = cv2.bilateralFilter(q, 5, random.uniform(15, 45), 3)  # video squeezing wipes out feather detail
        q = cv2.imdecode(cv2.imencode(".jpg", q, [1, random.randint(14, 55)])[1], 1)
        im = cv2.resize(q, (S, S), interpolation=cv2.INTER_LINEAR)
    return im


def clean(name):
    l = labels(name)
    return l[[i for i in range(len(l)) if (name, i) not in BAD]] if len(l) else l


def big(ok, share):  # only the largest stretch of floor
    k, lab, st, _ = cv2.connectedComponentsWithStats(cv2.erode(ok.astype(np.uint8), np.ones((15, 15))))
    z = np.zeros_like(ok)
    if k > 1:
        i = 1 + int(st[1:, 4].argmax())
        if st[i, 4] > share * S * S:
            z = lab == i
    return z


n = 0


def crop(src, l, eg, split, neggs):
    global n
    H, W = src.shape[:2]
    x, y = random.randint(0, max(0, W - S)), random.randint(0, max(0, H - S))
    im = np.full((S, S, 3), 114, np.uint8)
    c = src[y : y + S, x : x + S]
    im[: c.shape[0], : c.shape[1]] = c
    R = []
    bx = []
    for b in l:
        a = [max(b[0] - x, 0), max(b[1] - y, 0), min(b[2] - x, S), min(b[3] - y, S)]
        if a[2] - a[0] < 8 or a[3] - a[1] < 8 or (a[2] - a[0]) * (a[3] - a[1]) < 0.3 * (b[2] - b[0]) * (b[3] - b[1]):
            continue
        bx.append(a)
        R.append((14, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a[2] - a[0], a[3] - a[1]))
    for e in eg:
        if x < e[0] < x + S and y < e[1] < y + S:
            R.append((32, e[0] - x, e[1] - y, e[2], e[3]))
    ok = floor(im)
    top = int(np.percentile([b[3] for b in bx], 25)) if bx else S // 2
    ok[: min(top, S - 50)] = False
    ok = big(ok, 0.10 if bx else 0.25)
    R += [(32, *e) for e in paste(im, ok, bx, neggs)]
    if not R and random.random() < 0.6:
        return False
    if split == "train":
        im = phone(im)
    cv2.imwrite(B + f"ds2/images/{split}/{n:04d}.jpg", im, [1, 92])
    open(B + f"ds2/labels/{split}/{n:04d}.txt", "w").write(
        "\n".join(f"{r[0]} " + " ".join(f"{v / S:.5f}" for v in r[1:]) for r in R)
    )
    n += 1
    return True


N = [os.path.basename(p)[:-4] for p in sorted(glob.glob(B + "raw/*.jpg"))]
for name in N:
    if name in HOLD or (name[0] == "v" and (float(name[1:]) < 21 or float(name[1:]) > 48 or name == "v039.8")):
        continue
    src = cv2.imread(B + f"raw/{name}.jpg")
    l = clean(name)
    m = 11 if len(l) > 14 else 6 if len(l) > 4 else 5
    for _ in range(m):
        k = random.uniform(0.55, 1.05)
        crop(
            cv2.resize(src, None, fx=k, fy=k, interpolation=cv2.INTER_AREA),
            l * [k, k, k, k, 1] if len(l) else l,
            [tuple(v * k for v in e) for e in EGGS.get(name, [])],
            "train",
            random.choice([0, 0, 1, 2, 3, 5]),
        )
tr = n
for name in ("4403", "4393"):
    l = labels(name)
    [crop(cv2.imread(B + f"raw/{name}.jpg"), l, [], "val", 0) for _ in range(3)]
import json
from ultralytics import YOLO

names = YOLO("yolo26s.pt").names
open(B + "ds2/data.yaml", "w").write(
    f"path: {B}ds2\ntrain: images/train\nval: images/val\nnames: {json.dumps({int(k): v for k, v in names.items()})}\n".replace(
        '"0"', "0"
    )
)
print(
    tr,
    "train pictures",
    sum(
        open(f).read().count("\n32 ") + open(f).read().startswith("32 ")
        for f in glob.glob(B + "ds2/labels/train/*.txt")
    ),
    "eggs",
)
