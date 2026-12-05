#!/usr/bin/env python3
"""
Automated pre-PR guardrail checker for GDGDevFest2026_HCMUT_Canderes.
Verifies:
  1. Module Exclusive Write Scope (git diff against base branch)
  2. 100% Google AI Models only (no forbidden SDK imports)
  3. No direct genai.Client() instantiation outside backend/core/vertex_gateway.py
  4. No hardcoded API keys or private keys in changed files
  5. HANDOFF.md & CHECKPOINTS.md updated when source code changes
"""

import argparse
import re
import subprocess
import sys
from pathlib import Path

MODULE_SCOPES = {
    "m0": (
        "AGENTS.md",
        "GEMINI.md",
        "README.md",
        "SPECS.md",
        "CHECKPOINTS.md",
        ".agents/",
        ".github/",
        "docker-compose.yml",
        "docker/",
        "deploy/",
        ".env.example",
        "specs/00-shared-contracts.md",
        "specs/01-execution-plan-and-extensibility.md",
        "specs/m0-core-infra/",
        "backend/__init__.py",
        "backend/Dockerfile",
        "backend/.dockerignore",
        "backend/core/",
        "backend/db/",
        "backend/main.py",
        "backend/pyproject.toml",
        "backend/requirements.txt",
        "backend/alembic",
        "backend/tests/core/",
        "docs/",
    ),
    "m1": (
        "backend/modules/knowledge/",
        "backend/tests/knowledge/",
        "specs/m1-knowledge-rag/",
    ),
    "m2": (
        "backend/modules/agents/",
        "backend/modules/learning/",
        "backend/tests/agents/",
        "backend/tests/learning/",
        "specs/m2-agents-learning/",
    ),
    "m3": (
        "frontend/",
        "specs/m3-frontend-canvas/",
    ),
}

MODULE_SPEC_DIR = {
    "m0": "specs/m0-core-infra",
    "m1": "specs/m1-knowledge-rag",
    "m2": "specs/m2-agents-learning",
    "m3": "specs/m3-frontend-canvas",
}

FORBIDDEN_IMPORT_PATTERNS = [
    (re.compile(r"(?m)^\s*(?:import|from)\s+(openai|anthropic|groq|cohere|mistralai)\b"), "Forbidden non-Google AI Python SDK"),
    (re.compile(r"""from\s+['"](openai|@anthropic-ai/sdk|groq-sdk|cohere-ai)['"]"""), "Forbidden non-Google AI JS/TS SDK"),
    (re.compile(r"(?m)^\s*(?:import|from)\s+google\.generativeai\b"), "Deprecated google.generativeai SDK (use google-genai via VertexGateway)"),
    (re.compile(r"(?m)^\s*(?:import|from)\s+vertexai\.generative_models\b"), "Deprecated vertexai.generative_models (use google-genai via VertexGateway)"),
]

SECRET_PATTERNS = [
    (re.compile(r"AIza[0-9A-Za-z\-_]{35}"), "Hardcoded Google API Key detected"),
    (re.compile(r"-----BEGIN (?:RSA )?PRIVATE KEY-----"), "Hardcoded private key detected"),
    (re.compile(r"ghp_[0-9A-Za-z]{36}"), "Hardcoded GitHub PAT detected"),
]

DIRECT_CLIENT_PATTERN = re.compile(r"\bgenai\.Client\s*\(|\bnew\s+GoogleGenAI\s*\(")


def get_changed_files(base: str) -> list[str]:
    try:
        out = subprocess.check_output(
            ["git", "diff", "--name-only", f"{base}...HEAD"],
            stderr=subprocess.DEVNULL,
            text=True,
        )
        committed = [line.strip() for line in out.splitlines() if line.strip()]
    except subprocess.CalledProcessError:
        committed = []

    try:
        unstaged = subprocess.check_output(
            ["git", "status", "--porcelain", "-uall"],
            stderr=subprocess.DEVNULL,
            text=True,
        )
        working = [line[3:].strip() for line in unstaged.splitlines() if len(line) > 3]
    except subprocess.CalledProcessError:
        working = []

    return sorted(set(committed + working))


def is_allowed(path: str, allowed_prefixes: tuple[str, ...]) -> bool:
    return any(path == p or path.startswith(p) for p in allowed_prefixes)


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify module guardrails before PR.")
    parser.add_argument("--module", required=True, choices=["m0", "m1", "m2", "m3"])
    parser.add_argument("--base", default="main", help="Base git branch (default: main)")
    args = parser.parse_args()

    changed = get_changed_files(args.base)
    if not changed:
        print("OK: No changed files detected.")
        return 0

    errors: list[str] = []
    warnings: list[str] = []
    allowed = MODULE_SCOPES[args.module]

    code_changed = False
    for rel_path in changed:
        # 1. Scope check
        if not is_allowed(rel_path, allowed):
            errors.append(f"[SCOPE VIOLATION] '{rel_path}' is outside exclusive scope of {args.module.upper()}.")

        p = Path(rel_path)
        if not p.exists() or p.is_dir():
            continue

        if p.suffix in {".py", ".ts", ".tsx", ".js", ".jsx"}:
            code_changed = True
            content = p.read_text(encoding="utf-8", errors="ignore")

            # 2. Forbidden AI SDK check
            for regex, msg in FORBIDDEN_IMPORT_PATTERNS:
                if regex.search(content):
                    errors.append(f"[AI POLICY] {msg} in '{rel_path}'.")

            # 3. Direct genai.Client check outside vertex_gateway.py
            if rel_path != "backend/core/vertex_gateway.py" and not rel_path.startswith(".agents/"):
                if DIRECT_CLIENT_PATTERN.search(content):
                    errors.append(
                        f"[GATEWAY BYPASS] Direct genai.Client/GoogleGenAI instantiation in '{rel_path}'. "
                        "Use backend/core/vertex_gateway.py instead."
                    )

            # 4. Hardcoded secrets check
            for regex, msg in SECRET_PATTERNS:
                if regex.search(content):
                    errors.append(f"[SECURITY] {msg} in '{rel_path}'.")

    # 5. Handoff & Checkpoints reminder
    if code_changed:
        spec_dir = MODULE_SPEC_DIR[args.module]
        if f"{spec_dir}/HANDOFF.md" not in changed:
            warnings.append(f"[HANDOFF MISSING] Source code changed, please update '{spec_dir}/HANDOFF.md'.")
        if f"{spec_dir}/CHECKPOINTS.md" not in changed:
            warnings.append(f"[CHECKPOINTS MISSING] Source code changed, please update '{spec_dir}/CHECKPOINTS.md'.")

    print(f"Checked {len(changed)} changed file(s) for module {args.module.upper()}.")
    for w in warnings:
        print("WARN:", w)
    for e in errors:
        print("FAIL:", e)

    if errors:
        print(f"\nFAILED with {len(errors)} violation(s). Fix before opening PR.")
        return 1

    print("\nPASSED all automated guardrails.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
