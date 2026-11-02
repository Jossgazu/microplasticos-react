from pathlib import Path
from zipfile import ZipFile

output = Path(__file__).resolve().parents[1] / "artifacts" / "dataset-e2e.zip"
output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(output, "w") as archive:
    archive.writestr("data.yaml", "path: .\ntrain: images/train\nval: images/val\nnames: [fibra, fragmento]\n")
    archive.writestr("images/train/ejemplo.jpg", b"imagen-de-prueba")
    archive.writestr("labels/train/ejemplo.txt", "0 0.5 0.5 0.2 0.2\n")
print(output)
