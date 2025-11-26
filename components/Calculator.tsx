"use client";

import { useEffect, useMemo, useState } from "react";
import { evaluateExpression, AngleMode } from "../lib/evaluate";

type HistoryItem = { expression: string; result: string };

const BUTTONS = [
  ["AC", "C", "(", ")", "%", "/"],
  ["sin", "cos", "tan", "^", "?", "*"],
  ["asin", "acos", "atan", "abs", "!", "-"],
  ["ln", "log", "?", "e", ",", "+"],
  ["7", "8", "9", "M+", "M-", "MC"],
  ["4", "5", "6", "MR", "ANS", "^2"],
  ["1", "2", "3", "x^y", "1/x", "="] ,
  ["0", ".", "00", "?", "CLR", "ENTER"]
];

export default function Calculator() {
  const [expression, setExpression] = useState<string>("");
  const [result, setResult] = useState<string>("0");
  const [angleMode, setAngleMode] = useState<AngleMode>("DEG");
  const [memory, setMemory] = useState<number>(0);
  const [ans, setAns] = useState<number>(0);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const displayExpr = expression || "0";

  const append = (t: string) => setExpression((prev) => prev + t);
  const backspace = () => setExpression((prev) => prev.slice(0, -1));
  const clearEntry = () => setExpression("");
  const allClear = () => { setExpression(""); setResult("0"); };

  const tryEval = () => {
    try {
      const value = evaluateExpression(expression, { angleMode, ans, memory });
      const valueStr = formatNumber(value);
      setResult(valueStr);
      setAns(value);
      if (expression.trim()) {
        setHistory((h) => [{ expression, result: valueStr }, ...h].slice(0, 50));
      }
      setExpression(valueStr);
    } catch (e: any) {
      setResult("Error");
    }
  };

  const onButton = (label: string) => {
    switch (label) {
      case "AC": return allClear();
      case "C": return backspace();
      case "CLR": return clearEntry();
      case "?": return backspace();
      case "ENTER":
      case "=": return tryEval();
      case "?": return append("sqrt(");
      case "^2": return append("^2");
      case "x^y": return append("^");
      case "1/x": return append("1/(");
      case "?": return append("pi");
      case "ANS": return append("ans");
      case "M+": return memoryPlus();
      case "M-": return memoryMinus();
      case "MC": return () => setMemory(0);
      case "MR": return appendMemory();
      default: return append(label);
    }
  };

  const memoryPlus = () => {
    try {
      const value = evaluateExpression(expression || result, { angleMode, ans, memory });
      setMemory((m) => m + value);
    } catch {}
  };
  const memoryMinus = () => {
    try {
      const value = evaluateExpression(expression || result, { angleMode, ans, memory });
      setMemory((m) => m - value);
    } catch {}
  };
  const appendMemory = () => append("M");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === "Enter" || k === "=") { e.preventDefault(); tryEval(); return; }
      if (k === "Backspace") { e.preventDefault(); backspace(); return; }
      if (k === "Escape") { e.preventDefault(); allClear(); return; }
      const map: Record<string, string> = {
        "*": "*", "/": "/", "+": "+", "-": "-", "^": "^",
        "(": "(", ")": ")", ".": ".", ",": ",",
      };
      if ((k >= '0' && k <= '9') || map[k]) {
        append(map[k] ?? k);
        return;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [expression, angleMode, ans, memory]);

  const onHistoryClick = (h: HistoryItem) => {
    setExpression(h.result);
    setResult(h.result);
  };

  return (
    <section className="calculator">
      <div className="display" aria-live="polite">
        <div className="expr">{displayExpr}</div>
        <div className="result">{result}</div>
      </div>

      <div className="controls">
        <div className="mode-toggle" role="tablist" aria-label="Angle mode">
          <button
            onClick={() => setAngleMode("DEG")}
            className={angleMode === 'DEG' ? 'active' : ''}
            aria-selected={angleMode === 'DEG'}
          >DEG</button>
          <button
            onClick={() => setAngleMode("RAD")}
            className={angleMode === 'RAD' ? 'active' : ''}
            aria-selected={angleMode === 'RAD'}
          >RAD</button>
        </div>
        <div className="mem">
          <span>MEM: {formatNumber(memory)}</span>
        </div>
      </div>

      <div className="grid" role="group" aria-label="Calculator keys">
        {BUTTONS.flat().map((label) => (
          <button
            key={label}
            className={
              "btn " +
              (label === "=" || label === "ENTER" ? "equals " : "") +
              (label === "AC" || label === "CLR" ? "danger " : "")
            }
            onClick={() => onButton(label)}
            aria-label={label}
          >{label}</button>
        ))}
      </div>

      <div className="history" aria-label="History">
        {history.map((h, idx) => (
          <div key={idx} className="history-item" onClick={() => onHistoryClick(h)}>
            <span className="lhs">{h.expression}</span>
            <span className="rhs">{h.result}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "?";
  const abs = Math.abs(n);
  if (abs !== 0 && (abs < 1e-6 || abs >= 1e9)) return n.toExponential(8).replace(/\.0+e/, 'e');
  return Number(n.toPrecision(12)).toString();
}
