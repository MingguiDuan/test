"""Compile separated, editable lesson tables to JSON for GitHub Pages."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def parse(name, fields):
    source = ROOT / "data" / f"{name}.txt"
    result = []
    for block in source.read_text().strip().split("\n\n"):
        head, *rows = block.splitlines()
        values = head.split("|")
        if len(values) != len(fields):
            raise ValueError(f"Invalid heading in {source}: {head}")
        item = dict(zip(fields, values))
        item["rows"] = []
        for row in rows:
            if row.startswith("?"):
                prompt, answer, distractor1, distractor2, explanation = row[1:].split("|")
                item.setdefault("quiz", []).append([prompt, [answer, distractor1, distractor2], 0, explanation])
            else:
                parts = row.split("|")
                if len(parts) != 2:
                    raise ValueError(f"Invalid lesson row in {source}: {row}")
                item["rows"].append(parts)
        result.append(item)
    (ROOT / "data" / f"{name}.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")

parse("dialogues", ["id", "level", "title", "tip"])
parse("words", ["id", "level", "title"])
parse("reading", ["id", "level", "title", "tip"])
