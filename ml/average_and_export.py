"""Averages trained models of the same kind and writes the counting file of the app. No pictures, no training.

    python average_and_export.py hens round2.pt round4.pt

It writes hens.pt, which can be trained further, and hens.onnx, which the app uses.
"""

import sys

import numpy as np
import onnxruntime
import torch
from ultralytics import YOLO


def average(paths: list[str]) -> dict:
    """The first file, with the mean of all weights in it."""
    files = [torch.load(path, map_location="cpu", weights_only=False) for path in paths]
    models = [(file.get("ema") or file["model"]).float() for file in files]
    weights = [model.state_dict() for model in models]
    first = weights[0]
    for other in weights:
        assert other.keys() == first.keys() and all(other[k].shape == first[k].shape for k in first), (
            "not the same kind"
        )
    mean = {k: sum(w[k] / len(weights) for w in weights) if first[k].is_floating_point() else first[k] for k in first}
    models[0].load_state_dict(mean)
    # Only the model itself goes out: no folders, dates or settings of the computer it was trained on.
    models[0].args = {k: v for k, v in dict(models[0].args).items() if k in ("task", "imgsz")}
    return {"model": models[0].half(), "ema": None, "train_args": {"task": "detect", "imgsz": 960}}


def export(name: str) -> None:
    options = dict(format="onnx", dynamic=True, opset=17, imgsz=960, simplify=False, nms=False, end2end=False)
    YOLO(f"{name}.pt").export(**options)


def difference(name: str) -> float:
    """The largest difference between the answers of both files for the same random picture."""
    picture = np.random.default_rng(1).random((1, 3, 736, 1280), dtype="float32")
    session = onnxruntime.InferenceSession(f"{name}.onnx", providers=["CPUExecutionProvider"])
    exported = session.run(None, {session.get_inputs()[0].name: picture})[0]
    model = YOLO(f"{name}.pt").model.float().eval()
    model.model[-1].end2end = False
    with torch.no_grad():
        answer = model(torch.from_numpy(picture))
    original = (answer[0] if isinstance(answer, (tuple, list)) else answer).numpy()
    return float(np.abs(exported - original).max())


if __name__ == "__main__":
    name, *paths = sys.argv[1:]
    torch.save(average(paths), f"{name}.pt")
    export(name)
    print("largest difference between .pt and .onnx:", difference(name))
