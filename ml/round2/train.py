# Teaches the public model the real shed. train.py threads name start.pt rounds learning-rate
import sys, torch, shutil, os

th, name, base, ep, lr = int(sys.argv[1]), sys.argv[2], sys.argv[3], int(sys.argv[4]), float(sys.argv[5])
torch.set_num_threads(th)
from ultralytics import YOLO

A = os.environ["SHED"] + "/"
YOLO(base).train(
    data=f"{A}{name}/data.yaml",
    imgsz=960,
    epochs=ep,
    batch=4,
    freeze=10,
    optimizer="AdamW",
    lr0=lr,
    lrf=0.1,
    warmup_epochs=0.3,
    mosaic=0.15,
    close_mosaic=1,
    scale=0.3,
    degrees=8,
    perspective=0.0003,
    shear=3,
    fliplr=0.5,
    hsv_v=0.4,
    hsv_s=0.4,
    workers=1,
    device="cpu",
    project=A + "runs",
    name=name,
    exist_ok=True,
    plots=False,
    val=False,
    amp=False,
    seed=1,
)
shutil.copy(f"{A}runs/{name}/weights/last.pt", f"{A}{name}.pt")
print("DONE", name)
