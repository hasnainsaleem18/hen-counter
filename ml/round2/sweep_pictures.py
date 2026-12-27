# Practice pictures from the hand-marked video + those of shed_pictures.py. sweep_pictures.py name frames(comma) new_crops old_crops
import cv2, sys, os, glob, random, shutil, json, numpy as np

SHED = os.environ["SHED"]  # the private folder with the shed pictures
sys.path.insert(0, SHED)
# Private: L = hens marked by hand {video picture: [(x0, y0, x1, y1)]}. HIDE = places too unclear to say.
from sweep_marks import HIDE, L

name, fr, nn, no = sys.argv[1], [int(x) for x in sys.argv[2].split(",")], int(sys.argv[3]), int(sys.argv[4])
random.seed(3)
np.random.seed(3)
S = 960
O = f"{SHED}/{name}"
shutil.rmtree(O, ignore_errors=True)
[os.makedirs(f"{O}/{d}/train") for d in ("images", "labels")]
src = open(os.path.dirname(os.path.abspath(__file__)) + "/shed_pictures.py").read()
ns = {}
exec(src[src.index("def phone") : src.index("def clean")], dict(random=random, np=np, cv2=cv2, S=S), ns)
phone = ns["phone"]
v = cv2.VideoCapture(f"{SHED}/sweep.mp4")
F = []
while 1:
    ok, f = v.read()
    if not ok:
        break
    F.append(f)
g = lambda f: cv2.cvtColor(f, 6).astype(np.float32)
W = cv2.createHanningWindow((576, 1024), cv2.CV_32F)
V = []
for i in fr:  # the marked frame and close neighbours, boxes moved with the camera
    for d in (-2, -1, 0, 0, 1, 2):
        j = i + d
        if not 0 <= j < len(F):
            continue
        (dx, dy), r = cv2.phaseCorrelate(g(F[i]), g(F[j]), W) if d else ((0, 0), 1)
        if d and (r < 0.12 or abs(dx) > 60 or abs(dy) > 60):
            continue
        im = F[j].copy()
        for q in HIDE.get(i, []):
            a, b, c, e = [int(t) for t in (max(0, q[0] + dx), max(0, q[1] + dy), q[2] + dx, q[3] + dy)]
            p = im[b:e, a:c]
            if p.size:
                m = np.zeros(im.shape[:2], np.uint8)
                m[b:e, a:c] = 255
                im = cv2.inpaint(im, m, 5, cv2.INPAINT_TELEA)
        V.append((im, [(q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy) for q in L[i]], len(L[i])))
n = 0


def save(im, R):
    global n
    cv2.imwrite(f"{O}/images/train/n{n:04d}.jpg", im, [1, 92])
    open(f"{O}/labels/train/n{n:04d}.txt", "w").write(
        "\n".join(f"14 " + " ".join(f"{t / S:.5f}" for t in r) for r in R)
    )
    n += 1


while n < nn:
    im, B, c = random.choices(V, [8 + x[2] for x in V])[0]
    k = random.uniform(0.95, 1.9)
    im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_LINEAR)
    H, w = im.shape[:2]
    x, y = random.randint(0, max(0, w - S)), random.randint(0, max(0, H - S))
    z = np.full((S, S, 3), 114, np.uint8)
    p = im[y : y + S, x : x + S]
    z[: p.shape[0], : p.shape[1]] = p
    R = []
    for b in B:
        b = [max(0, t) for t in (b[0] * k, b[1] * k, min(w, b[2] * k), min(H, b[3] * k))]
        a = [max(b[0] - x, 0), max(b[1] - y, 0), min(b[2] - x, S), min(b[3] - y, S)]
        if a[2] - a[0] < 9 or a[3] - a[1] < 9 or (a[2] - a[0]) * (a[3] - a[1]) < 0.25 * (b[2] - b[0]) * (b[3] - b[1]):
            continue
        R.append(((a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a[2] - a[0], a[3] - a[1]))
    if len(R) < 2:
        continue
    if random.random() < 0.35:
        z = phone(z)
    save(z, R)
old = sorted(glob.glob(f"{SHED}/ds2/images/train/*.jpg"))
random.shuffle(old)
for p in old[:no]:
    b = os.path.basename(p)[:-4]
    shutil.copy(p, f"{O}/images/train/o{b}.jpg")
    shutil.copy(f"{SHED}/ds2/labels/train/{b}.txt", f"{O}/labels/train/o{b}.txt")
d = open(f"{SHED}/ds2/data.yaml").read().split("\n")
A = os.path.abspath(O)
open(f"{O}/data.yaml", "w").write(
    "\n".join([f"path: {A}", "train: images/train", "val: images/train"] + [x for x in d if x.startswith("names")])
)
print(name, len(V), "views", n, "new", min(no, len(old)), "old")
