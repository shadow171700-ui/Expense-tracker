import { useRef, useState } from "react";
import { isNestedExpense } from "../utils/expenseHelpers";
import SavingsVault from "./SavingsVault";

function hasAmount(value) {
  return Number.isFinite(value) && value !== 0;
}

export default function Dashboard({
  expense = [],
  selectedMonth,
  onMonthChange,
  theme,
  onThemeChange,
  onClearMonth,
  onClearAll,
  onDownloadBackup,
  onRestoreBackup,
  openingBalances,
  savingsVault,
  setSavingsVault,
  legacySavingsGoals = [],
  legacyGoalMovements = [],
  onLegacyGoalsMigrated,
  goalBalanceIndex,
  onAddGoalMovement,
  vaultResetVersion,
}) {
  const [clearChallenge, setClearChallenge] = useState(null);
  const [challengeInput, setChallengeInput] = useState("");
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearAllInput, setClearAllInput] = useState("");
  const [backupStatus, setBackupStatus] = useState("");
  const backupFileInput = useRef(null);

  const monthlyExpenses = expense.filter(
    (item) =>
      !isNestedExpense(item) &&
      String(item.date || "").slice(0, 7) === selectedMonth,
  );

  const transactionIncome = monthlyExpenses.reduce(
    (sum, item) =>
      item.type === "income"
        ? sum + Number(item.amount || 0)
        : sum,
    0,
  );

  const openingCash = Number(openingBalances?.cash || 0);
  const openingBank = Number(openingBalances?.bank || 0);
  const totalIncome = transactionIncome + openingCash + openingBank;

  const totalExpense = monthlyExpenses.reduce(
    (sum, item) =>
      item.type !== "income"
        ? sum + Number(item.amount || 0)
        : sum,
    0,
  );

  const monthlyGoalBalance = goalBalanceIndex.monthlyDeltas[selectedMonth] || {
    cash: 0,
    bank: 0,
  };
  const goalBalanceChanges = {
    total: Number(monthlyGoalBalance.cash || 0) + Number(monthlyGoalBalance.bank || 0),
    cash: Number(monthlyGoalBalance.cash || 0),
    bank: Number(monthlyGoalBalance.bank || 0),
  };

  const balance = totalIncome - totalExpense + goalBalanceChanges.total;

  const totalSaving = monthlyExpenses.reduce((sum, item) => {
    const isSaving =
      item.type !== "income" &&
      (item.category === "Saving" ||
        String(item.description || "")
          .trim()
          .toLowerCase() === "saving");

    return isSaving ? sum + Number(item.amount || 0) : sum;
  }, 0);

  const latestExpense =
    [...expense]
      .reverse()
      .filter(
        (item) =>
          !isNestedExpense(item) &&
          String(item.date || "").slice(0, 7) === selectedMonth,
      )
      .find((item) => item.type !== "income") || null;
  const latestIncome =
    [...expense]
      .reverse()
      .filter(
        (item) =>
          !isNestedExpense(item) &&
          String(item.date || "").slice(0, 7) === selectedMonth,
      )
      .find((item) => item.type === "income") || null;

  const bankBalance = monthlyExpenses.reduce((balance, item) => {
    if ((item.paymentMethod || "Cash") !== "Bank") return balance;
    return balance + (item.type === "income" ? 1 : -1) * Number(item.amount || 0);
  }, openingBank) + goalBalanceChanges.bank;

  const cashBalance = monthlyExpenses.reduce((balance, item) => {
    if ((item.paymentMethod || "Cash") !== "Cash") return balance;
    return balance + (item.type === "income" ? 1 : -1) * Number(item.amount || 0);
  }, openingCash) + goalBalanceChanges.cash;

  function getAvailableBalancesForDate(date) {
    const expensesUntilDate = monthlyExpenses.filter(
      (item) => String(item.date || "") <= date,
    );
    const goalMovementsUntilDate = Object.entries(
      goalBalanceIndex.dailyDeltas,
    ).reduce(
      (balances, [movementDate, changes]) => {
        if (
          movementDate.slice(0, 7) === selectedMonth &&
          movementDate <= date
        ) {
          balances.cash += Number(changes.cash || 0);
          balances.bank += Number(changes.bank || 0);
        }
        return balances;
      },
      { cash: 0, bank: 0 },
    );

    return expensesUntilDate.reduce(
      (balances, item) => {
        const key = (item.paymentMethod || "Cash") === "Bank" ? "bank" : "cash";
        const direction = item.type === "income" ? 1 : -1;
        balances[key] += direction * Number(item.amount || 0);
        return balances;
      },
      {
        cash: openingCash + goalMovementsUntilDate.cash,
        bank: openingBank + goalMovementsUntilDate.bank,
      },
    );
  }

  const categoryColors = {
    Food: "#4f46e5",
    Bills: "#22c55e",
    Travel: "#f59e0b",
    Shopping: "#ec4899",
    Other: "#06b6d4",
  };

  const categoryTotals = monthlyExpenses.reduce((acc, item) => {
    if (item.type === "income") return acc;

    const category = item.category || "Other";
    acc[category] = (acc[category] || 0) + Number(item.amount || 0);
    return acc;
  }, {});

  const chartData = Object.entries(categoryTotals);
  const chartTotal = chartData.reduce((sum, [, value]) => sum + value, 0) || 1;

  let currentPosition = 0;
  const pieChartGradient = chartData
    .map(([category, value]) => {
      const start = currentPosition;
      const end = currentPosition + (value / chartTotal) * 100;
      currentPosition = end;
      const color = categoryColors[category] || "#94a3b8";
      return `${color} ${start}% ${end}%`;
    })
    .join(", ");

  function openClearChallenge() {
    const firstNumber = Math.floor(Math.random() * 8) + 2;
    const secondNumber = Math.floor(Math.random() * 8) + 2;
    setClearChallenge({
      month: selectedMonth,
      firstNumber,
      secondNumber,
      answer: firstNumber + secondNumber,
    });
    setChallengeInput("");
  }

  function clearSelectedMonth(event) {
    event.preventDefault();
    if (!clearChallenge || Number(challengeInput) !== clearChallenge.answer) return;

    onClearMonth(clearChallenge.month);
    setClearChallenge(null);
    setChallengeInput("");
  }

  function openClearAllConfirmation() {
    setClearAllInput("");
    setClearAllOpen(true);
  }

  function clearAllTransactions(event) {
    event.preventDefault();
    if (clearAllInput !== "00700") return;

    onClearAll();
    setClearAllOpen(false);
    setClearAllInput("");
  }

  async function restoreBackupFile(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      const restored = await onRestoreBackup(file);
      setBackupStatus(
        restored
          ? "Backup restored."
          : "Backup restore cancelled.",
      );
    } catch (error) {
      setBackupStatus(
        error instanceof Error ? error.message : "The backup could not be restored.",
      );
    } finally {
      input.value = "";
    }
  }

  const challengeSolved =
    clearChallenge && Number(challengeInput) === clearChallenge.answer;

  return (
    <div className="dashboard">
      <div className="dashboard-topbar">
        <div className="dashboard-intro">
          <span>FINANCE OVERVIEW</span>
          <h1>Monthly overview</h1>
          <p>A clear snapshot of your cash flow.</p>
        </div>
        <div className="month-picker">
          <label htmlFor="dashboard-month">Month</label>
          <input
            id="dashboard-month"
            type="month"
            value={selectedMonth}
            onChange={(event) => onMonthChange(event.target.value)}
          />
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onThemeChange}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
          </button>
          <button
            type="button"
            className="dashboard-clear-btn"
            onClick={openClearChallenge}
          >
            Clear
          </button>
        </div>
      </div>

      <div className="backup-tools">
        <button
          type="button"
          className="backup-tool-btn"
          onClick={onDownloadBackup}
        >
          Download backup
        </button>
        <button
          type="button"
          className="backup-tool-btn"
          onClick={() => backupFileInput.current?.click()}
        >
          Restore backup
        </button>
        <input
          ref={backupFileInput}
          className="backup-file-input"
          type="file"
          accept="application/json,.json"
          onChange={restoreBackupFile}
          aria-label="Choose an expense tracker backup file"
        />
        <p className="backup-tools-note">
          Backup contains your private financial data. Keep the file safe.
        </p>
        {backupStatus && (
          <p className="backup-tools-status" role="status" aria-live="polite">
            {backupStatus}
          </p>
        )}
      </div>

      <div className="dashboard-cards">
        {hasAmount(totalIncome) && (
          <div className="dashboard-card">
            <p>Total Income</p>
            <h3>₹{totalIncome.toFixed(2)}</h3>
          </div>
        )}

        {hasAmount(totalExpense) && (
          <div className="dashboard-card">
            <p>Total Expense</p>
            <h3>₹{totalExpense.toFixed(2)}</h3>
          </div>
        )}

        {hasAmount(balance) && (
          <div className="dashboard-card">
            <p>Balance</p>
            <h3>₹{balance.toFixed(2)}</h3>
          </div>
        )}

        {hasAmount(totalSaving) && (
          <div className="dashboard-card">
            <p>Savings</p>
            <h3>₹{totalSaving.toFixed(2)}</h3>
          </div>
        )}

        {hasAmount(bankBalance) && (
          <div className="dashboard-card">
            <p>Bank Balance</p>
            <h3>₹{bankBalance.toFixed(2)}</h3>
          </div>
        )}

        {hasAmount(cashBalance) && (
          <div className="dashboard-card">
            <p>Cash Balance</p>
            <h3>₹{cashBalance.toFixed(2)}</h3>
          </div>
        )}

        {(latestExpense || latestIncome) && (
          <div className="dashboard-card dashboard-card-latest">
            <p>Latest Transaction</p>
            <h3>
              {latestExpense
                ? `${latestExpense.description} - ₹${Number(latestExpense.amount || 0).toFixed(2)} (${latestExpense.date || "No date"})`
                : `${latestIncome.description} - ₹${Number(latestIncome.amount || 0).toFixed(2)} (${latestIncome.date || "No date"})`}
            </h3>
          </div>
        )}
      </div>

      <SavingsVault
        key={vaultResetVersion}
        vaultRecord={savingsVault}
        onVaultRecordChange={setSavingsVault}
        legacyGoals={legacySavingsGoals}
        legacyMovements={legacyGoalMovements}
        onLegacyMigrated={onLegacyGoalsMigrated}
        selectedMonth={selectedMonth}
        getAvailableBalancesForDate={getAvailableBalancesForDate}
        onAddMovement={onAddGoalMovement}
      />

      {chartData.length > 0 && (
        <div className="dashboard-chart">
          <div
            className="chart-circle"
            style={{
              background: `conic-gradient(${pieChartGradient || "#e2e8f0 0 100%"})`,
            }}
          />

          <div>
            {chartData.map(([category, value]) => (
              <div key={category} className="chart-legend-item">
                <span
                  className="chart-legend-dot"
                  style={{ background: categoryColors[category] || "#94a3b8" }}
                />
                <span>{category}</span>
                <strong style={{ marginLeft: "auto" }}>
                  ₹{value.toFixed(2)}
                </strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {clearChallenge && (
        <div
          className="travel-modal-backdrop"
          onClick={() => setClearChallenge(null)}
        >
          <section
            className="travel-modal clear-month-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-month-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") setClearChallenge(null);
            }}
          >
            <div className="travel-modal-header">
              <div>
                <h2 id="clear-month-title">Clear {clearChallenge.month}?</h2>
                <p>Only transactions in this month will be removed.</p>
              </div>
              <button
                type="button"
                className="travel-modal-close"
                aria-label="Cancel clearing month"
                onClick={() => setClearChallenge(null)}
              >
                ×
              </button>
            </div>

            <form className="clear-month-form" onSubmit={clearSelectedMonth}>
              <label htmlFor="clear-month-answer">
                Solve this to continue: {clearChallenge.firstNumber} + {clearChallenge.secondNumber} = ?
              </label>
              <input
                id="clear-month-answer"
                type="number"
                inputMode="numeric"
                value={challengeInput}
                onChange={(event) => setChallengeInput(event.target.value)}
                required
              />
              <button
                type="submit"
                className="clear-month-confirm-btn"
                disabled={!challengeSolved}
              >
                Clear {clearChallenge.month}
              </button>
            </form>
            <button
              type="button"
              className="clear-all-link"
              onClick={() => {
                setClearChallenge(null);
                openClearAllConfirmation();
              }}
            >
              Clear All
            </button>
          </section>
        </div>
      )}

      {clearAllOpen && (
        <div
          className="travel-modal-backdrop"
          onClick={() => setClearAllOpen(false)}
        >
          <section
            className="travel-modal clear-month-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-all-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") setClearAllOpen(false);
            }}
          >
            <div className="travel-modal-header">
              <div>
                <h2 id="clear-all-title">Clear all transactions?</h2>
                <p>This permanently removes all transactions and savings goals.</p>
              </div>
              <button
                type="button"
                className="travel-modal-close"
                aria-label="Cancel clearing all transactions"
                onClick={() => setClearAllOpen(false)}
              >
                ×
              </button>
            </div>

            <form className="clear-month-form" onSubmit={clearAllTransactions}>
              <label htmlFor="clear-all-code">
                Enter 00700 to confirm clearing all transactions.
              </label>
              <input
                id="clear-all-code"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={clearAllInput}
                onChange={(event) => setClearAllInput(event.target.value)}
                required
              />
              <button
                type="submit"
                className="clear-month-confirm-btn"
                disabled={clearAllInput !== "00700"}
              >
                Clear all transactions
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
