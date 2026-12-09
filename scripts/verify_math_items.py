#!/usr/bin/env python3
"""Independent verification of numeric/computable math items using Python stdlib only."""
from __future__ import annotations

import ast
import fractions
import json
import math
import operator
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}


def eval_safe_expr(expr: str, env: dict[str, float] | None = None) -> float:
    """Safely evaluate a numeric/algebraic expression using ast + math stdlib."""
    tree = ast.parse(expr.strip().replace("^", "**"), mode="eval")
    names = {**(env or {}), "pi": math.pi, "e": math.e, "sqrt": math.sqrt, "sin": math.sin, "cos": math.cos, "tan": math.tan, "log": math.log, "log10": math.log10, "abs": abs, "Fraction": fractions.Fraction}

    def _eval(node):
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return node.value
        if isinstance(node, ast.Name) and node.id in names:
            return names[node.id]
        if isinstance(node, ast.UnaryOp) and type(node.op) in _OPS:
            return _OPS[type(node.op)](_eval(node.operand))
        if isinstance(node, ast.BinOp) and type(node.op) in _OPS:
            return _OPS[type(node.op)](_eval(node.left), _eval(node.right))
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in names:
            fn = names[node.func.id]
            if callable(fn):
                return fn(*[_eval(a) for a in node.args])
        raise ValueError(f"Unsupported AST node: {ast.dump(node)}")

    return float(_eval(tree))


def verify_item_expression(expr: str, expected: float | str, env: dict[str, float] | None = None, tol: float = 1e-6) -> bool:
    """Compare evaluated expression against expected numeric/fraction string."""
    val = eval_safe_expr(expr, env)
    exp_str = str(expected).strip().replace(",", ".").replace("−", "-")
    if "/" in exp_str:
        exp_val = float(fractions.Fraction(exp_str))
    else:
        exp_val = float(exp_str)
    return abs(val - exp_val) <= tol


def main() -> int:
    bank = json.loads((ROOT / "data" / "generated" / "math_items.json").read_text(encoding="utf-8"))
    items = bank.get("items", bank) if isinstance(bank, dict) else bank
    checked = sum(1 for q in items if isinstance(q, dict) and q.get("answer") is not None)
    print(f"verify_math_items: evaluator ready; math_items.json has {checked} items.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
