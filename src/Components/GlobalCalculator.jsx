import { useEffect, useState } from "react";

function evaluateExpression(expression) {
  const compact = expression.replace(/\s+/g, "");
  const tokens = compact.match(/(?:\d+\.?\d*|\.\d+|[()+\-*/])/g) || [];
  if (!compact || tokens.join("") !== compact) {
    throw new Error("Enter a valid calculation.");
  }

  let position = 0;

  function parseFactor() {
    const token = tokens[position];
    if (token === "+" || token === "-") {
      position += 1;
      const value = parseFactor();
      return token === "-" ? -value : value;
    }
    if (token === "(") {
      position += 1;
      const value = parseExpression();
      if (tokens[position] !== ")") throw new Error("Check the brackets.");
      position += 1;
      return value;
    }
    if (token == null || token === ")") {
      throw new Error("Enter a valid calculation.");
    }
    position += 1;
    return Number(token);
  }

  function parseTerm() {
    let value = parseFactor();
    while (tokens[position] === "*" || tokens[position] === "/") {
      const operator = tokens[position++];
      const nextValue = parseFactor();
      if (operator === "/" && nextValue === 0) {
        throw new Error("Cannot divide by zero.");
      }
      value = operator === "*" ? value * nextValue : value / nextValue;
    }
    return value;
  }

  function parseExpression() {
    let value = parseTerm();
    while (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position++];
      const nextValue = parseTerm();
      value = operator === "+" ? value + nextValue : value - nextValue;
    }
    return value;
  }

  const result = parseExpression();
  if (position !== tokens.length || !Number.isFinite(result)) {
    throw new Error("Enter a valid calculation.");
  }
  return result;
}

function formatAmount(amount) {
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function GlobalCalculator() {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState("basic");
  const [expression, setExpression] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [billTotal, setBillTotal] = useState("");
  const [people, setPeople] = useState("2");
  const [baseAmount, setBaseAmount] = useState("");
  const [percentage, setPercentage] = useState("");

  useEffect(() => {
    if (!isOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setIsOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);

  function calculate() {
    try {
      setResult(evaluateExpression(expression));
      setError("");
    } catch (calculationError) {
      setResult(null);
      setError(calculationError.message);
    }
  }

  function appendToExpression(value) {
    setExpression((current) => `${current}${value}`);
    setResult(null);
    setError("");
  }

  function setCalculatedAmount(amount) {
    if (!Number.isFinite(amount)) {
      setError("Enter valid numbers to calculate.");
      setResult(null);
      return;
    }
    setResult(amount);
    setError("");
  }

  function calculateSplit() {
    const total = Number(billTotal);
    const count = Number(people);
    if (
      !billTotal.trim() ||
      !people.trim() ||
      !Number.isFinite(total) ||
      total < 0 ||
      !Number.isInteger(count) ||
      count < 1
    ) {
      setResult(null);
      setError("Enter a valid bill total and number of people.");
      return;
    }
    setCalculatedAmount(total / count);
  }

  function calculatePercentage(operation) {
    const amount = Number(baseAmount);
    const rate = Number(percentage);
    if (
      !baseAmount.trim() ||
      !percentage.trim() ||
      !Number.isFinite(amount) ||
      !Number.isFinite(rate) ||
      amount < 0 ||
      rate < 0
    ) {
      setResult(null);
      setError("Enter a valid amount and percentage.");
      return;
    }
    const multiplier = operation === "discount" ? 1 - rate / 100 : 1 + rate / 100;
    setCalculatedAmount(amount * multiplier);
  }

  return (
    <>
      <button
        type="button"
        className="global-calculator-launcher"
        aria-label="Open calculator"
        onClick={() => setIsOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
          <path d="M8 6.5h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 4h2m4 0h2" />
        </svg>
        Calculator
      </button>

      {isOpen && (
        <div
          className="global-calculator-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false);
          }}
        >
          <section
            className="global-calculator"
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-calculator-title"
          >
            <header className="global-calculator-header">
              <div>
                <span>QUICK TOOLS</span>
                <h2 id="global-calculator-title">Calculator</h2>
              </div>
              <button
                type="button"
                aria-label="Close calculator"
                onClick={() => setIsOpen(false)}
              >
                ×
              </button>
            </header>

            <div className="global-calculator-tabs" role="tablist" aria-label="Calculator type">
              {[
                ["basic", "Basic"],
                ["split", "Split bill"],
                ["percent", "Percent"],
              ].map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab}
                  className={mode === tab ? "active" : ""}
                  onClick={() => {
                    setMode(tab);
                    setResult(null);
                    setError("");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === "basic" && (
              <div className="global-calculator-body">
                <label htmlFor="global-calculator-expression">Calculation</label>
                <input
                  id="global-calculator-expression"
                  className="global-calculator-expression"
                  inputMode="decimal"
                  placeholder="e.g. 120 × 3 + 50"
                  value={expression}
                  onChange={(event) => {
                    setExpression(event.target.value.replace(/[×÷]/g, (operator) =>
                      operator === "×" ? "*" : "/",
                    ));
                    setResult(null);
                    setError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") calculate();
                  }}
                />
                <div className="global-calculator-keypad">
                  {["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "C", "0", ".", "+", "(", ")", "⌫", "="].map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={["÷", "×", "−", "+", "=", "C", "⌫"].includes(key) ? "operator" : ""}
                      onClick={() => {
                        if (key === "C") {
                          setExpression("");
                          setResult(null);
                          setError("");
                        } else if (key === "⌫") {
                          setExpression((current) => current.slice(0, -1));
                          setResult(null);
                          setError("");
                        } else if (key === "=") {
                          calculate();
                        } else {
                          appendToExpression(
                            key === "×" ? "*" : key === "÷" ? "/" : key === "−" ? "-" : key,
                          );
                        }
                      }}
                    >
                      {key}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === "split" && (
              <div className="global-calculator-body">
                <label htmlFor="global-calculator-total">Total bill</label>
                <input
                  id="global-calculator-total"
                  className="global-calculator-field"
                  type="number"
                  min="0"
                  step="any"
                  value={billTotal}
                  onChange={(event) => setBillTotal(event.target.value)}
                  placeholder="Enter total"
                />
                <label htmlFor="global-calculator-people">Number of people</label>
                <input
                  id="global-calculator-people"
                  className="global-calculator-field"
                  type="number"
                  min="1"
                  step="1"
                  value={people}
                  onChange={(event) => setPeople(event.target.value)}
                />
                <button type="button" className="global-calculator-action" onClick={calculateSplit}>
                  Calculate each share
                </button>
              </div>
            )}

            {mode === "percent" && (
              <div className="global-calculator-body">
                <label htmlFor="global-calculator-base">Amount</label>
                <input
                  id="global-calculator-base"
                  className="global-calculator-field"
                  type="number"
                  min="0"
                  step="any"
                  value={baseAmount}
                  onChange={(event) => setBaseAmount(event.target.value)}
                  placeholder="Enter amount"
                />
                <label htmlFor="global-calculator-percentage">Percentage (%)</label>
                <input
                  id="global-calculator-percentage"
                  className="global-calculator-field"
                  type="number"
                  min="0"
                  step="any"
                  value={percentage}
                  onChange={(event) => setPercentage(event.target.value)}
                  placeholder="e.g. 10"
                />
                <div className="global-calculator-actions">
                  <button type="button" onClick={() => calculatePercentage("discount")}>
                    Discount
                  </button>
                  <button type="button" onClick={() => calculatePercentage("increase")}>
                    Add tax / tip
                  </button>
                </div>
              </div>
            )}

            <div className="global-calculator-result" aria-live="polite">
              {error ? (
                <p role="alert">{error}</p>
              ) : result == null ? (
                <span>Result appears here</span>
              ) : (
                <>
                  <span>Result</span>
                  <strong>{formatAmount(result)}</strong>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
