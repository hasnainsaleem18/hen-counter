# Credits and licence

This project is free software under the GNU Affero General Public License v3.0 (see LICENSE).

- Hen detection: Ultralytics YOLO26s, trained by Ultralytics on the COCO dataset, AGPL-3.0. https://github.com/ultralytics/ultralytics
- The counting model, `hens.onnx`, is that model trained further by this project: first on the public pictures listed below, then on pictures of a real hen shed. The shed pictures are private and are not in this repository. The model files are attached to a release: see [`ml`](ml/README.md), which also has the scripts that made them.
- Because ChickenDet is shared for non-commercial use only, please do not use `hens.onnx` commercially.

Public pictures used to train `hens.onnx` (resized, recoloured, darkened, blurred, and cut out to build crowded scenes):

- ChickenDet, https://zenodo.org/records/20672799, CC BY-NC-SA 4.0 (copy used: https://www.kaggle.com/datasets/nevinnazkaplan/chickendet)
- Open Images V7, class "Chicken", https://storage.googleapis.com/openimages/web/index.html. Boxes and outlines by Google LLC, CC BY 4.0. Photos by their authors, CC BY 2.0
- "Laying hens" by abdulmalikbuna, https://www.kaggle.com/datasets/abdulmalikbuna/laying-hens, CC BY 4.0
- "Chicken detection" by hayriyigit, https://www.kaggle.com/datasets/hayriyigit/chicken-detection, CC BY 4.0
- "IOAI 2025 chicken counting data" by destinylesnowy, https://www.kaggle.com/datasets/destinylesnowy/ioai-2025-chicken-counting-data, CC BY 4.0
- Eggs: "Detect egg" by nguynchiuvn, https://www.kaggle.com/datasets/nguynchiuvn/detect-egg, CC BY 4.0
- Eggs: "Egg Detection" by uzairahmad1434, https://www.kaggle.com/datasets/uzairahmad1434/egg-detection
- Eggs: "Huevos de gallina" by jonathanaguilara, https://www.kaggle.com/datasets/jonathanaguilara/huevos-de-gallina, MIT

Other parts:

- Egg pictures used in training: "egg-segmentation-in-poultry-industry-based-on-color" by data-science-k44kr (Roboflow), CC BY 4.0, cut out and recoloured; and "Egg Detection" by uzairahmad1434 (Kaggle), Apache 2.0, cut out and recoloured
- Running the model in the browser: ONNX Runtime Web 1.20.1 by Microsoft. MIT licence. https://github.com/microsoft/onnxruntime
