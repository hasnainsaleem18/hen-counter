# Teaching the counting model

These Python scripts taught the model that finds hens and eggs. The app does not need them: it downloads the finished file.

## The model files

They are too large for git, so they are attached to a release: [counting file 2](https://github.com/hasnainsaleem18/hen-counter/releases/tag/counting-file-2).

| File | Size | What it is for |
|---|---|---|
| `hens-2.onnx` | 38 MB | The app uses this one. [`web/model.json`](../web/model.json) points to it |
| `hens-2.pt` | 20 MB | The same model for Python. Use it to teach the model more |

sha256 of `hens-2.pt`: `f6e4f42df8d5a1cb0119a93b2fd8dfe1ccb1ae91411bdc1133d57ff4f50894cb`

## How the model was made

It starts as YOLO26s, a free model that already knows a bird from a chair.

| Step | Script | Pictures | Starts from |
|---|---|---|---|
| 1 | [`round1_public.py`](round1_public.py) | Public | YOLO26s |
| 2 | [`round2`](round2) | A real shed (private) | Step 1 |
| 3 | [`round3_dark_crowds.py`](round3_dark_crowds.py) | Public, with crowds of dark hens | Step 1 |
| 4 | [`round4_shed.py`](round4_shed.py) | The shed (private) and public | Step 3 |
| 5 | [`average_and_export.py`](average_and_export.py) | None | The average of steps 2 and 4 |

The other files are parts of these steps:

- [`public_pictures.py`](public_pictures.py) downloads the public pictures and builds crowds out of them. Step 1 used an older version of it, with fewer dark hens.
- [`shed_crops.py`](shed_crops.py) cuts practice pictures out of the shed pictures and adds more hens to some.
- [`round4_train.py`](round4_train.py) and [`round4_test.py`](round4_test.py) are the training and the test of step 4.
- [`extra_boxes.json`](extra_boxes.json) says where the hens are in 75 pictures of the public "IOAI 2025" set. We marked them ourselves.
- [`make_job.py`](make_job.py) packs a step into the one file that Kaggle takes.

## What you can run yourself

**Step 5** runs on any computer in under a minute, with `pip install -r requirements.txt`:

    python average_and_export.py hens first.pt second.pt

**Steps 1 and 3** need only public pictures and a free Kaggle account with a GPU. Step 1 takes about 3 hours, step 3 about 5:

    python make_job.py round1_public.py your-kaggle-name
    kaggle kernels push -p job

Step 3 also needs the result of step 1: add its Kaggle name to `kernel_sources` in `job/kernel-metadata.json` first.

**Steps 2 and 4** need the pictures of the real shed. Those stay private, so nobody else can repeat these steps exactly. The scripts are here to show how it was done. With your own pictures they need changes.

## Rules

- Never put pictures of a real shed, or marks made on them, in this repository.
- Train on Kaggle or Colab, not on a laptop.
- The public pictures and their licences are named in [CREDITS.md](../CREDITS.md). One set is for non-commercial use only, so the model is too.
