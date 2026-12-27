import sys, json
from ultralytics import YOLO

n, src, l, g, b, z, e, lr = (
    sys.argv[1],
    sys.argv[2],
    sys.argv[3],
    int(sys.argv[4]),
    int(sys.argv[5]),
    int(sys.argv[6]),
    int(sys.argv[7]),
    float(sys.argv[8]),
)
N = YOLO(src).names
y = f"/tmp/w/{n}.yaml"
open(y, "w").write(
    f"path: /tmp\ntrain: {l}\nval: {l}\nnames: "
    + json.dumps({str(k): v for k, v in N.items()}).replace('"0"', "0")
    + "\n"
)
FULL = int(sys.argv[9]) if len(sys.argv) > 9 else 1

import ultralytics.utils.loss as UL, torch

A = UL.v8DetectionLoss.get_assigned_targets_and_loss
SHED = [0, 0]


class B(torch.nn.Module):  # eggs were never marked in the shed crops, so there "no egg" must not be taught
    w = None

    def forward(s, p, t):
        l = torch.nn.functional.binary_cross_entropy_with_logits(p, t, reduction="none")
        return l if s.w is None else l * s.w.to(l)


def G(self, preds, batch, **k):
    old = self.bce
    self.bce = B()
    f = batch.get("im_file")
    n = preds["scores"].shape[0]
    w = torch.ones(n, 1, preds["scores"].shape[1])
    if f is not None and len(f) == n:
        for i, p in enumerate(f):
            if "/images/x" in p:
                w[i, 0, 32] = 0
                SHED[0] += 1
            else:
                SHED[1] += 1
    self.bce.w = w
    try:
        return A(self, preds, batch, **k)
    finally:
        self.bce = old  # nothing of this stays inside the saved model


UL.v8DetectionLoss.get_assigned_targets_and_loss = G
if FULL:
    UL.E2ELoss.decay = lambda self, x: 0.8  # keep training the head the website uses, instead of fading it to a tenth
YOLO(src).train(
    data=y,
    imgsz=z,
    epochs=e,
    batch=b,
    device=g,
    optimizer="AdamW",
    lr0=lr,
    lrf=0.05,
    cos_lr=True,
    warmup_epochs=0.5,
    mosaic=0.5,
    close_mosaic=2,
    scale=0.35,
    degrees=8,
    shear=3,
    perspective=0.0003,
    fliplr=0.5,
    hsv_h=0.015,
    hsv_s=0.5,
    hsv_v=0.45,
    workers=2,
    max_det=600,
    plots=False,
    val=False,
    project="/tmp/r",
    name=n,
    exist_ok=True,
    seed=1,
)
print("shed and other pictures seen by the egg rule", SHED, flush=True)
