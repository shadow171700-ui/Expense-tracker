import { useState } from "react";
import { getSavingsBalances } from "../utils/expenseHelpers";

function getLocalDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getInitialDate(selectedMonth) {
  const today = getLocalDate();
  return selectedMonth === today.slice(0, 7) ? today : `${selectedMonth}-01`;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export default function SavingsWithdrawal({
  expenses,
  selectedMonth,
  availableSavings,
  onWithdraw,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => getInitialDate(selectedMonth));
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [error, setError] = useState("");

  if (availableSavings <= 0) return null;

  const balances = getSavingsBalances(expenses, date);
  const availableForAccount = Math.max(
    0,
    balances[paymentMethod === "Bank" ? "bank" : "cash"],
  );

  function openForm() {
    const defaultDate = getInitialDate(selectedMonth);
    const currentBalances = getSavingsBalances(expenses, defaultDate);
    setDate(defaultDate);
    setPaymentMethod(currentBalances.cash > 0 ? "Cash" : "Bank");
    setAmount("");
    setError("");
    setIsOpen(true);
  }

  function submitWithdrawal(event) {
    event.preventDefault();
    setError("");

    const withdrawalAmount = Number(amount);
    if (!Number.isFinite(withdrawalAmount) || withdrawalAmount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!isValidDate(date)) {
      setError("Enter a valid withdrawal date.");
      return;
    }
    if (withdrawalAmount > availableForAccount) {
      setError(
        `Only ₹${availableForAccount.toFixed(2)} is available in ${paymentMethod} savings.`,
      );
      return;
    }

    try {
      onWithdraw({
        amount: withdrawalAmount,
        date,
        paymentMethod,
      });
      setIsOpen(false);
      setAmount("");
    } catch (withdrawError) {
      setError(
        withdrawError instanceof Error
          ? withdrawError.message
          : "The savings withdrawal could not be saved.",
      );
    }
  }

  return (
    <section
      className={isOpen ? "savings-withdrawal is-open" : "savings-withdrawal"}
      aria-label="Withdraw from savings"
    >
      {!isOpen ? (
        <button
          type="button"
          className="savings-withdrawal-trigger"
          onClick={openForm}
        >
          <span className="savings-withdrawal-trigger-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M12 4v11m0 0 4-4m-4 4-4-4" />
              <path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
            </svg>
          </span>
          Withdraw
          <span className="savings-withdrawal-trigger-arrow" aria-hidden="true">
            &rarr;
          </span>
        </button>
      ) : (
        <form className="savings-withdrawal-form" onSubmit={submitWithdrawal}>
          <div className="savings-withdrawal-heading">
            <div>
              <h2>Withdraw from savings</h2>
              <p>
                Available in {paymentMethod}: ₹
                {availableForAccount.toFixed(2)}
              </p>
            </div>
            <button
              type="button"
              className="savings-withdrawal-cancel"
              onClick={() => {
                setIsOpen(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>

          <div className="savings-withdrawal-fields">
            <label>
              Amount
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="Enter amount"
                required
              />
            </label>
            <label>
              Return to
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </label>
            <button type="submit" className="savings-withdrawal-submit">
              Confirm withdrawal
            </button>
          </div>

          {error && (
            <p className="savings-withdrawal-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
