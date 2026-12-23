# Credits and licence

This project is free software under the GNU Affero General Public License v3.0 (see LICENSE).

- Hen detection: Ultralytics YOLO26s, trained by Ultralytics on the COCO dataset, AGPL-3.0. https://github.com/ultralytics/ultralytics
- `model/shed2.onnx` (and the older `model/shed.onnx`) is that model trained further by this project on pictures of a real hen shed, with egg pictures added. The shed pictures are private and are not in this repository.
- Egg pictures used in training: "egg-segmentation-in-poultry-industry-based-on-color" by data-science-k44kr (Roboflow), CC BY 4.0, cut out and recoloured; and "Egg Detection" by uzairahmad1434 (Kaggle), Apache 2.0, cut out and recoloured
- Running the model in the browser: ONNX Runtime Web 1.20.1 by Microsoft. MIT licence. https://github.com/microsoft/onnxruntime
