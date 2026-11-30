"""Run the hint assistant evals.

    backend/.venv/Scripts/python evals/run_evals.py --version v1 --provider ollama
    backend/.venv/Scripts/python evals/run_evals.py --version v2 --provider anthropic

Results go to evals/results/. Responses are cached in evals/.cache, so a rerun with the same
prompts costs nothing; delete that folder to force fresh calls.
"""

import argparse
import json
import sys
from dataclasses import asdict
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from harness import EVALS_DIR, CachingProvider, run_all, summarise, to_markdown  # noqa: E402

from ctf.config import Settings  # noqa: E402
from ctf.hints.providers import make_provider  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", choices=["v1", "v2"], required=True)
    parser.add_argument("--provider", choices=["anthropic", "ollama", "fake"], required=True)
    parser.add_argument("--limit", type=int, help="only the first N cases of each dataset")
    parser.add_argument("--no-cache", action="store_true")
    args = parser.parse_args()

    settings = Settings(llm_provider=args.provider)
    provider = make_provider(settings)
    if not args.no_cache:
        provider = CachingProvider(provider, EVALS_DIR / ".cache")

    results = run_all(provider, args.version, limit=args.limit)
    summary = summarise(results)

    slug = provider.name.replace(":", "-").replace("/", "-")
    stem = f"{date.today().isoformat()}-{args.version}-{slug}"
    out_dir = EVALS_DIR / "results"
    out_dir.mkdir(exist_ok=True)
    (out_dir / f"{stem}.json").write_text(
        json.dumps(
            {
                "version": args.version,
                "provider": provider.name,
                "summary": summary,
                "cases": [asdict(r) for r in results],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    md = to_markdown(f"{args.version} on {provider.name}", summary)
    (out_dir / f"{stem}.md").write_text(md, encoding="utf-8")
    print(md)
    print(f"wrote {out_dir / stem}.json")


if __name__ == "__main__":
    main()
