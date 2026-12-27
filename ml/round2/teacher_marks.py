import glob, os, cv2, numpy as np


def nms(b, p, t):
    k = []
    i = np.argsort(-p)
    A = lambda x: (x[..., 2] - x[..., 0]) * (x[..., 3] - x[..., 1])
    while len(i):
        a = i[0]
        k.append(a)
        r = i[1:]
        w = np.clip(np.minimum(b[a, 2], b[r, 2]) - np.maximum(b[a, 0], b[r, 0]), 0, None)
        h = np.clip(np.minimum(b[a, 3], b[r, 3]) - np.maximum(b[a, 1], b[r, 1]), 0, None)
        n = w * h
        i = r[n / (A(b[a]) + A(b[r]) - n) <= t]
    return k


B = os.environ["SHED"] + "/"  # the private folder with the shed pictures


def labels(n, hi=0.3):
    a = [np.load(f) for f in sorted(glob.glob(B + f"lab/{n}_*.npy"))]
    z = np.concatenate(a)
    z = z[z[:, 4] > 0.12]
    if not len(z):
        return np.zeros((0, 5))
    k = z[nms(z[:, :4], z[:, 4], 0.55)]
    out = []
    for b in k:  # keep: one teacher is fairly sure, or both agree
        ag = 0
        for t in a:
            w = np.clip(np.minimum(b[2], t[:, 2]) - np.maximum(b[0], t[:, 0]), 0, None)
            h = np.clip(np.minimum(b[3], t[:, 3]) - np.maximum(b[1], t[:, 1]), 0, None)
            i = w * h
            u = (b[2] - b[0]) * (b[3] - b[1]) + (t[:, 2] - t[:, 0]) * (t[:, 3] - t[:, 1]) - i
            ag += bool(((i / u > 0.5) & (t[:, 4] > 0.12)).any())
        if b[4] >= hi + 0.1 or (ag > 1 and b[4] >= 0.2):
            out.append(b)
    out = np.array(out).reshape(-1, 5)
    keep = []
    for i, b in enumerate(out):  # drop a box that swallows two or more others
        A = (out[:, 2] - out[:, 0]) * (out[:, 3] - out[:, 1])
        w = np.clip(np.minimum(b[2], out[:, 2]) - np.maximum(b[0], out[:, 0]), 0, None)
        h = np.clip(np.minimum(b[3], out[:, 3]) - np.maximum(b[1], out[:, 1]), 0, None)
        if (((w * h / A) > 0.85) & (A < A[i] * 0.6)).sum() < 2:
            keep.append(i)
    return out[keep]


if __name__ == "__main__":
    N = sorted(
        {os.path.basename(f).rsplit("_", 1)[0] for f in glob.glob(B + "lab/*yolo11x.npy")}
        & {os.path.basename(f).rsplit("_", 1)[0] for f in glob.glob(B + "lab/*yolo26x.npy")}
    )
    T = []
    for n in N:
        im = cv2.imread(B + f"raw/{n}.jpg")
        l = labels(n)
        for b in l:
            cv2.rectangle(
                im, (int(b[0]), int(b[1])), (int(b[2]), int(b[3])), (0, 0, 255) if b[4] > 0.4 else (0, 220, 255), 3
            )
        k = 640 / im.shape[0]
        im = cv2.resize(im, None, fx=k, fy=k)
        cv2.putText(im, f"{n}: {len(l)}", (6, 30), 0, 0.9, (0, 0, 0), 5)
        cv2.putText(im, f"{n}: {len(l)}", (6, 30), 0, 0.9, (0, 255, 0), 2)
        T.append(im)
    P = [t for t in T if t.shape[1] < 500]
    Q = [t for t in T if t.shape[1] >= 500]
    for i in range(0, len(P), 12):
        g = P[i : i + 12]
        g = [cv2.resize(x, (360, 640)) for x in g] + [np.zeros((640, 360, 3), np.uint8)] * (12 - len(g))
        cv2.imwrite(B + f"check{i // 12}.jpg", np.vstack([np.hstack(g[:6]), np.hstack(g[6:])]))
    print(len(N), "done", len(P), "tall", len(Q), "wide")
