"""Run in a clean Argus checkout with ARGUS_TEST_CODEX pointing to a trusted CLI.
All probes live in a temporary Go overlay. No checkout files are replaced.
"""
import json
import subprocess
import tempfile
from pathlib import Path

src = Path.cwd() / "internal/live"
fixture = Path(__file__).resolve().with_name("latency_test.go.in")
with tempfile.TemporaryDirectory() as folder:
    tmp = Path(folder)
    overlay = {str(src / "latency_test.go"): str(fixture)}
    for unit, probes in {
        "models.go": [
            ("cmd := codexServer(ctx, path, dir)", 'lat("H.spawn")'),
            ('if write.Encode(object{"id": id', 'lat("H."+method)'),
        ],
        "transport.go": [
            ("cmd := codexServer(ctx, program, dir)", 'lat("S.spawn")'),
            ("msg := object{", 'lat("S."+c.method)'),
            ("before := a.Installation.Features", 'if f.Method=="item/agentMessage/delta" {lat("S.delta")}'),
        ],
    }.items():
        source = (src / unit).read_text(encoding="utf-8")
        for anchor, code in probes:
            if source.count(anchor) != 1:
                raise ValueError(f"Check probe location in {unit} for {anchor}")
            source = source.replace(anchor, code + "; " + anchor)
        (tmp / unit).write_text(source, encoding="utf-8")
        overlay[str(src / unit)] = str(tmp / unit)
    config = tmp / "overlay.json"
    config.write_text(json.dumps({"Replace": overlay}), encoding="utf-8")
    subprocess.run(["go", "test", "-mod=readonly", "-count=1", "-v", "-timeout=180s",
                    "-run=^TestLatency$", f"-overlay={config}", "./internal/live"], check=True)
