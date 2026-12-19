// Exact, JSON-safe rational arithmetic.
const gcd = (a, b) => {
  a = a < 0n ? -a : a;
  while (b) {
    [a, b] = [b, a % b];
  }
  return a || 1n;
};
export function rat(n, d = 1) {
  if (n && typeof n === "object") return rat(n.n, n.d);
  if (typeof n === "string" && n.includes("/")) {
    const [a, b] = n.split("/");
    return rat(a, b);
  }
  if (typeof n === "string" && n.includes(".")) {
    if (!/^-?\d+\.\d+$/.test(n)) throw Error("Invalid number");
    const places = n.split(".")[1].length;
    return rat(BigInt(n.replace(".", "")), 10n ** BigInt(places));
  }
  n = BigInt(n);
  d = BigInt(d);
  if (!d) throw Error("Division by zero");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: String(n / g), d: String(d / g) };
}
export const add = (a, b) => {
  a = rat(a);
  b = rat(b);
  return rat(
    BigInt(a.n) * BigInt(b.d) + BigInt(b.n) * BigInt(a.d),
    BigInt(a.d) * BigInt(b.d),
  );
};
export const neg = (a) => rat(-BigInt(rat(a).n), rat(a).d),
  sub = (a, b) => add(a, neg(b)),
  mul = (a, b) => {
    a = rat(a);
    b = rat(b);
    return rat(BigInt(a.n) * BigInt(b.n), BigInt(a.d) * BigInt(b.d));
  },
  div = (a, b) => {
    b = rat(b);
    return mul(a, rat(b.d, b.n));
  },
  eq = (a, b) => {
    a = rat(a);
    b = rat(b);
    return a.n === b.n && a.d === b.d;
  },
  num = (a) => {
    a = rat(a);
    return Number(a.n) / Number(a.d);
  },
  fmt = (a) => {
    a = rat(a);
    return a.d === "1" ? a.n : `${a.n}/${a.d}`;
  };
