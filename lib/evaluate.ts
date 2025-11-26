export type AngleMode = 'DEG' | 'RAD';

export function evaluateExpression(expr: string, opts: { angleMode: AngleMode; ans: number; memory: number }): number {
  const normalized = normalize(expr, opts);
  const tokens = tokenize(normalized);
  const rpn = toRPN(tokens);
  const value = evalRPN(rpn, opts.angleMode);
  return value;
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; op: string }
  | { type: 'func'; name: string; arity: number | 'var' }
  | { type: 'comma' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const FUNCTIONS: Record<string, number | 'var'> = {
  sin: 1, cos: 1, tan: 1,
  asin: 1, acos: 1, atan: 1,
  ln: 1, log: 1, sqrt: 1, abs: 1,
  pow: 2
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E
};

function normalize(expr: string, opts: { angleMode: AngleMode; ans: number; memory: number }): string {
  let s = expr.trim();
  s = s.replace(/ANS/gi, 'ans');
  // implicit multiplication: )(
  s = s.replace(/\)\s*\(/g, ')*(');
  // replace ans and memory
  s = s.replace(/\bans\b/gi, String(opts.ans));
  s = s.replace(/\bM\b/g, String(opts.memory));
  // map caret to pow if used as function-like with parentheses later in RPN step; keep as '^' operator
  return s;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const isDigit = (c: string) => c >= '0' && c <= '9';
  const isLetter = (c: string) => /[a-zA-Z]/.test(c);

  while (i < input.length) {
    const ch = input[i];
    if (ch === ' ' || ch === '\t' || ch === '\n') { i++; continue; }
    if (isDigit(ch) || (ch === '.' && isDigit(input[i+1] ?? ''))) {
      let j = i;
      while (j < input.length && (isDigit(input[j]) || input[j] === '.')) j++;
      const num = Number(input.slice(i, j));
      if (!Number.isFinite(num)) throw new Error('Invalid number');
      tokens.push({ type: 'number', value: num });
      i = j; continue;
    }
    if (isLetter(ch)) {
      let j = i;
      while (j < input.length && /[a-zA-Z]/.test(input[j])) j++;
      const name = input.slice(i, j).toLowerCase();
      if (name in CONSTANTS) {
        tokens.push({ type: 'number', value: CONSTANTS[name] });
      } else if (name in FUNCTIONS) {
        tokens.push({ type: 'func', name, arity: FUNCTIONS[name] });
      } else {
        throw new Error('Unknown identifier: ' + name);
      }
      i = j; continue;
    }
    switch (ch) {
      case '+': case '-': case '*': case '/': case '^': case '%': case '!':
        tokens.push({ type: 'op', op: ch }); i++; continue;
      case '(':
        tokens.push({ type: 'lparen' }); i++; continue;
      case ')':
        tokens.push({ type: 'rparen' }); i++; continue;
      case ',':
        tokens.push({ type: 'comma' }); i++; continue;
      default:
        throw new Error('Unexpected character: ' + ch);
    }
  }
  // Handle implicit multiplication like number(, )(number, )(func
  const out: Token[] = [];
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    out.push(t);
    const a = t;
    const b = tokens[k+1];
    if (!b) continue;
    const aCanLeftMultiply = a.type === 'number' || a.type === 'rparen' || (a.type === 'op' && a.op === '!');
    const bCanRightMultiply = b.type === 'lparen' || b.type === 'func' || b.type === 'number';
    if (aCanLeftMultiply && bCanRightMultiply) {
      // insert implicit * between these
      out.push({ type: 'op', op: '*' });
    }
  }
  return out;
}

type Assoc = 'left' | 'right';

const PRECEDENCE: Record<string, { prec: number; assoc: Assoc; unary?: boolean; postfix?: boolean }> = {
  '!': { prec: 5, assoc: 'left', postfix: true },
  '^': { prec: 4, assoc: 'right' },
  'u-': { prec: 4, assoc: 'right', unary: true },
  '*': { prec: 3, assoc: 'left' },
  '/': { prec: 3, assoc: 'left' },
  '%': { prec: 3, assoc: 'left' },
  '+': { prec: 2, assoc: 'left' },
  '-': { prec: 2, assoc: 'left' }
};

function toRPN(tokens: Token[]): Token[] {
  const out: Token[] = [];
  const stack: Token[] = [];
  let prev: Token | null = null;

  for (const t of tokens) {
    if (t.type === 'number') {
      out.push(t);
    } else if (t.type === 'func') {
      stack.push(t);
    } else if (t.type === 'comma') {
      while (stack.length && stack[stack.length - 1].type !== 'lparen') {
        out.push(stack.pop()!);
      }
      if (!stack.length) throw new Error('Misplaced comma');
    } else if (t.type === 'op') {
      let opToken: Token = t;
      if (t.op === '-' && (prev === null || (prev.type !== 'number' && prev.type !== 'rparen'))) {
        opToken = { type: 'op', op: 'u-' } as any; // unary minus
      }
      const opInfo = PRECEDENCE[(opToken as any).op];
      if (!opInfo) throw new Error('Unknown operator');
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top.type === 'op') {
          const topInfo = PRECEDENCE[(top as any).op];
          if (
            (opInfo.assoc === 'left' && opInfo.prec <= topInfo.prec) ||
            (opInfo.assoc === 'right' && opInfo.prec < topInfo.prec)
          ) {
            out.push(stack.pop()!);
            continue;
          }
        } else if (top.type === 'func' && (top as any).arity !== 'var') {
          out.push(stack.pop()!);
          continue;
        }
        break;
      }
      stack.push(opToken);
    } else if (t.type === 'lparen') {
      stack.push(t);
    } else if (t.type === 'rparen') {
      while (stack.length && stack[stack.length - 1].type !== 'lparen') {
        out.push(stack.pop()!);
      }
      if (!stack.length) throw new Error('Mismatched parentheses');
      stack.pop(); // pop lparen
      if (stack.length && stack[stack.length - 1].type === 'func') {
        out.push(stack.pop()!);
      }
    }
    prev = t;
  }
  while (stack.length) {
    const t = stack.pop()!;
    if (t.type === 'lparen' || t.type === 'rparen') throw new Error('Mismatched parentheses');
    out.push(t);
  }
  return out;
}

function evalRPN(tokens: Token[], angleMode: AngleMode): number {
  const st: number[] = [];
  for (const t of tokens) {
    if (t.type === 'number') st.push(t.value);
    else if (t.type === 'op') {
      const op = (t as any).op as string;
      if (op === 'u-') { const a = st.pop(); if (a === undefined) throw new Error('Syntax'); st.push(-a); continue; }
      if (op === '!') { const a = st.pop(); if (a === undefined) throw new Error('Syntax'); st.push(factorial(a)); continue; }
      const b = st.pop(); const a = st.pop(); if (a === undefined || b === undefined) throw new Error('Syntax');
      switch (op) {
        case '+': st.push(a + b); break;
        case '-': st.push(a - b); break;
        case '*': st.push(a * b); break;
        case '/': st.push(a / b); break;
        case '%': st.push(a % b); break;
        case '^': st.push(Math.pow(a, b)); break;
        default: throw new Error('Unknown op');
      }
    } else if (t.type === 'func') {
      const name = t.name;
      if (t.arity === 1) {
        const a = st.pop(); if (a === undefined) throw new Error('Syntax');
        st.push(applyFunc1(name, a, angleMode));
      } else if (t.arity === 2) {
        const b = st.pop(); const a = st.pop(); if (a === undefined || b === undefined) throw new Error('Syntax');
        st.push(applyFunc2(name, a, b));
      } else {
        throw new Error('Unsupported function');
      }
    }
  }
  if (st.length !== 1) throw new Error('Syntax');
  const v = st[0];
  if (!Number.isFinite(v)) return v; // Infinity/NaN propagate
  return v;
}

function toRad(x: number, mode: AngleMode): number { return mode === 'DEG' ? (x * Math.PI) / 180 : x; }
function fromRad(x: number, mode: AngleMode): number { return mode === 'DEG' ? (x * 180) / Math.PI : x; }

function applyFunc1(name: string, a: number, mode: AngleMode): number {
  switch (name) {
    case 'sin': return Math.sin(toRad(a, mode));
    case 'cos': return Math.cos(toRad(a, mode));
    case 'tan': return Math.tan(toRad(a, mode));
    case 'asin': return fromRad(Math.asin(a), mode);
    case 'acos': return fromRad(Math.acos(a), mode);
    case 'atan': return fromRad(Math.atan(a), mode);
    case 'ln': return Math.log(a);
    case 'log': return Math.log10 ? Math.log10(a) : Math.log(a) / Math.log(10);
    case 'sqrt': return Math.sqrt(a);
    case 'abs': return Math.abs(a);
    default: throw new Error('Unknown function');
  }
}

function applyFunc2(name: string, a: number, b: number): number {
  switch (name) {
    case 'pow': return Math.pow(a, b);
    default: throw new Error('Unknown function');
  }
}

function factorial(x: number): number {
  if (x < 0 || !Number.isFinite(x)) throw new Error('Invalid factorial');
  if (Math.floor(x) !== x) throw new Error('Factorial requires integer');
  let r = 1;
  for (let i = 2; i <= x; i++) r *= i;
  return r;
}
