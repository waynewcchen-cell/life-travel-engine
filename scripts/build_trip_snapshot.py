#!/usr/bin/env python3
"""Generate a lightweight trip-snapshot.json from a trip's 02-docs-web folder."""

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def build_snapshot(trip_dir: Path, pack_id: str, url_prefix: str = "docs/") -> dict:
    docs_dir = trip_dir / "02-docs-web"
    docs = []
    if docs_dir.is_dir():
        for file_path in sorted(docs_dir.iterdir()):
            if not file_path.is_file():
                continue
            docs.append({
                "docId": file_path.stem,
                "filename": file_path.name,
                "url": f"{url_prefix}{file_path.name}",
                "ext": file_path.suffix.lstrip(".").lower(),
                "sizeBytes": file_path.stat().st_size,
                "sha256": sha256_file(file_path),
            })

    return {
        "schemaVersion": 1,
        "packId": pack_id,
        "generatedAt": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "docCount": len(docs),
        "totalBytes": sum(d["sizeBytes"] for d in docs),
        "docs": docs,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build lightweight trip-snapshot.json")
    parser.add_argument("trip_dir", type=Path, help="Path to YYYYMM-<slug> trip directory")
    parser.add_argument("--pack-id", required=True, help="Pack ID (e.g. L3-202701-madarao-ski)")
    parser.add_argument("--url-prefix", default="docs/", help="Relative URL prefix for web docs")
    parser.add_argument("--out", type=Path, nargs="*", help="Output JSON path(s)")
    args = parser.parse_args()

    snapshot = build_snapshot(args.trip_dir, args.pack_id, args.url_prefix)
    payload = json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n"

    targets = args.out or [args.trip_dir / "04-notes" / "trip-snapshot.json"]
    for out_path in targets:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(payload, encoding="utf-8")
        print(f"Wrote {out_path} ({len(payload)} bytes, {snapshot['docCount']} docs)")


if __name__ == "__main__":
    main()
