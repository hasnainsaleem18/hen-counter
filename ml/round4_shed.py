CFG = {
    "eggs": 2200,
    "test": ["R3N960", "yolov9s_shed"],
    "crops": [["N960", 960, 0, 21, 6500, 900]],
    "jobs": {
        "0": [["R4S", "s960_last.pt", "N960", 16, 960, 8, 0.00025]],
        "1": [["R4V9", "yolov9s_public.pt", "N960", 12, 960, 8, 0.00025]],
    },
}
# Round 3: many more marked frames of the owner's shed + the owner's own hens added in crowds. Private pictures, private job.
import pathlib


def read(name):
    return (pathlib.Path(__file__).parent / name).read_text()  # make_job.py puts the file itself here


import os, subprocess, sys, time, shutil, glob, json, random, zipfile


def sh(c):
    print("$", c[:160], flush=True)
    return subprocess.run(c, shell=True)


sh('nvidia-smi -L; nproc; pip install -q "ultralytics>=8.4.0" 2>&1 | tail -2')
open("/tmp/data.py", "w").write(read("public_pictures.py"))
open("/tmp/shed2.py", "w").write(read("shed_crops.py"))
t0 = time.time()
mins = lambda: round((time.time() - t0) / 60, 1)


def unz(n, d):
    os.makedirs(d, exist_ok=True)
    q = glob.glob(f"/kaggle/input/**/{n}*", recursive=True)
    print(n, q[:2], flush=True)
    assert q, n
    if os.path.isfile(q[0]):
        zipfile.ZipFile(q[0]).extractall(d)
    else:
        sh(f'cp -r "{q[0]}"/* {d}/')


unz("shedpack", "/tmp/p")
unz("morepack", "/tmp/q")
unz("testpack", "/tmp/t")
unz("evalpack", "/tmp/e")
unz("sweep2", "/tmp/s2")
assert len(glob.glob("/tmp/s2/s2_*.jpg")) == 29
for d in (
    "/tmp/old/images",
    "/tmp/old/labels",
    "/tmp/w",
    "/kaggle/working/out",
    "/kaggle/working/eggs",
    "/tmp/both/new",
):
    os.makedirs(d, exist_ok=True)
for f in glob.glob("/tmp/p/old/*"):
    shutil.copy(f, "/tmp/old/" + ("images/" if f.endswith(".jpg") else "labels/"))
J = {k: dict(v, w=1.5) for k, v in json.load(open("/tmp/p/new.json")).items()}
Q = json.load(open("/tmp/q/new.json"))
assert not set(J) & set(Q)
J.update(Q)
json.dump(J, open("/tmp/both/new.json", "w"))
for f in glob.glob("/tmp/p/new/*.jpg") + glob.glob("/tmp/q/new/*.jpg"):
    os.symlink(f, "/tmp/both/new/" + os.path.basename(f))
miss = [k for k in J if not os.path.exists("/tmp/both/new/" + k)]
print("pictures", len(J), "hens", sum(len(v["b"]) for v in J.values()), "missing", miss[:3])
assert not miss
C = CFG
os.makedirs("/tmp/io/new", exist_ok=True)
json.dump(json.loads(read("extra_boxes.json")), open("/tmp/io/new.json", "w"))
for k in json.loads(read("extra_boxes.json")):
    os.symlink(glob.glob(f"/kaggle/input/**/train/images/{k}", recursive=True)[0], f"/tmp/io/new/{k}")
for n, z, mix, sd, N, NO in C["crops"]:
    sh(f"python /tmp/shed2.py /tmp/both /tmp/q/cuts /tmp/{n} {N} {z} {mix} {sd}")
    assert len(glob.glob(f"/tmp/{n}/images/*.jpg")) == N
    if NO:
        sh(f"python /tmp/shed2.py /tmp/io /tmp/q/cuts /tmp/{n} {NO} {z} 0 {sd + 50}")
        assert len(glob.glob(f"/tmp/{n}/images/*.jpg")) == N + NO
PT = {os.path.basename(p): p for p in glob.glob("/kaggle/input/**/*.pt", recursive=True) + glob.glob("/tmp/e/*.pt")}
print(sorted(PT))
JOBS = {int(g): v for g, v in C["jobs"].items()}
for g in JOBS:
    for q in JOBS[g]:
        assert q[1] in PT, q[1]
os.chdir("/tmp/w")
print("crops", mins(), "min", flush=True)
open("t.py", "w").write(read("round4_train.py"))
random.seed(5)
O = sorted(glob.glob("/tmp/old/images/[oh]*.jpg"))
assert len(O) > 300
W = {n: sorted(glob.glob(f"/tmp/{n}/images/*.jpg")) for n in [c[0] for c in C["crops"]]}
F = C["crops"][0][0]
open("smoke.txt", "w").write("\n".join(W[F][:24] + O[:8]))
for g in JOBS:
    for q in JOBS[g]:
        sh(
            f"python t.py smoke {PT[q[1]]} /tmp/w/smoke.txt {g} {q[3]} {q[4]} 1 1e-5 > smoke.log 2>&1; tail -c 600 smoke.log"
        )
        assert os.path.exists("/tmp/r/smoke/weights/last.pt"), "smoke test failed " + q[0]
        assert (
            sh(
                "python -c \"from ultralytics import YOLO;m=YOLO(chr(47)+'tmp/r/smoke/weights/last.pt');print(len(m.names))\""
            ).returncode
            == 0
        )
        shutil.rmtree("/tmp/r/smoke")
print("smoke ok", mins(), flush=True)
T = glob.glob("/kaggle/input/**/public.tar", recursive=True)
sh(f"mkdir -p /tmp/hen && tar xf {T[0]} -C /tmp/hen") if T else sh("python /tmp/data.py 2>&1 | grep -v WARN")
A = sorted(glob.glob("/tmp/hen/ds/images/train/*.jpg"))
print("public", len(A), mins(), "min", flush=True)
assert len(A) > 9000
egg = [p for p in A if any(l.startswith("32 ") for l in open(p.replace("/images/", "/labels/")[:-3] + "txt"))]
hen = [p for p in A if p not in set(egg)]
print("with eggs", len(egg))
pub = random.sample(egg, min(C.get("eggs", 2200), len(egg))) + random.sample(hen, 500)


def lst(n, x):
    random.shuffle(x)
    open(n, "w").write("\n".join(x))
    print(n, len(x), flush=True)


for n in W:
    lst(n + ".txt", W[n] + O * 3 + pub)
from threading import Thread


def both(f):
    T = [Thread(target=f, args=(g,)) for g in (0, 1)]
    [t.start() for t in T]
    [t.join() for t in T]


def run(g):
    for n, src, ds, b, z, e, lr in JOBS[g]:
        subprocess.run(
            f"python t.py {n} {PT[src]} /tmp/w/{ds}.txt {g} {b} {z} {e} {lr} > /kaggle/working/{n}.log 2>&1; cp /tmp/r/{n}/weights/last.pt /kaggle/working/out/{n}.pt",
            shell=True,
        )
        print("trained", n, mins(), "min", flush=True)


both(run)
open("ev.py", "w").write(read("round4_test.py"))
both(
    lambda g: subprocess.run(
        f"CUDA_VISIBLE_DEVICES={g} python ev.py {g} {' '.join(C['test'])} 2>&1 | grep -E 'PUBLIC|done|Error|error|Trace'",
        shell=True,
    )
)
print("total", mins(), "min")
