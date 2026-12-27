"""Packs one training round into the single file that Kaggle runs.

    python make_job.py round4_shed.py my-kaggle-name

It writes job/run.py and job/kernel-metadata.json. Every read('file') in the round becomes the text of that file,
because Kaggle takes only one file. Then: kaggle kernels push -p job
"""

import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent
PUBLIC_PICTURES = [
    "nevinnazkaplan/chickendet",
    "abdulmalikbuna/laying-hens",
    "hayriyigit/chicken-detection",
    "nguynchiuvn/detect-egg",
    "uzairahmad1434/egg-detection",
    "jonathanaguilara/huevos-de-gallina",
    "destinylesnowy/ioai-2025-chicken-counting-data",
]


def pack(name: str) -> str:
    def text_of(found: re.Match) -> str:
        return repr((HERE / found[1]).read_text())

    return re.sub(r"""\bread\(["']([\w.]+)["']\)""", text_of, (HERE / name).read_text())


if __name__ == "__main__":
    round_file, owner = sys.argv[1:]
    title = "hens-" + round_file.removesuffix(".py").replace("_", "-")
    job = HERE / "job"
    job.mkdir(exist_ok=True)
    (job / "run.py").write_text(pack(round_file))
    about = {
        "id": f"{owner}/{title}",
        "title": title,
        "code_file": "run.py",
        "language": "python",
        "kernel_type": "script",
        "is_private": True,
        "enable_gpu": True,
        "enable_internet": True,
        "dataset_sources": PUBLIC_PICTURES,
        "kernel_sources": [],
    }
    (job / "kernel-metadata.json").write_text(json.dumps(about, indent=2))
    print("ready:", job)
