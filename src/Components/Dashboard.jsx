import { useRef, useState } from "react";
import {
  getSavingsBalances,
  isGoalTransfer,
  isNestedExpense,
  isSavingWithdrawal,
} from "../utils/expenseHelpers";
import SavingsVault from "./SavingsVault";
import SavingsWithdrawal from "./SavingsWithdrawal";

function hasAmount(value) {
  return Number.isFinite(value) && value !== 0;
}

function normalizeCategoryName(value) {
  return String(value || "").trim() || "Other";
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
  onRemoveGoalMovements,
  onWithdrawSavings,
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
      item.type === "income" &&
      !isGoalTransfer(item) &&
      !isSavingWithdrawal(item)
        ? sum + Number(item.amount || 0)
        : sum,
    0,
  );

  const openingCash = Number(openingBalances?.cash || 0);
  const openingBank = Number(openingBalances?.bank || 0);
  const totalIncome = transactionIncome + openingCash + openingBank;

  const totalExpense = monthlyExpenses.reduce(
    (sum, item) =>
      item.type !== "income" && !isGoalTransfer(item)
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

  const savingWithdrawals = monthlyExpenses.reduce(
    (sum, item) =>
      isSavingWithdrawal(item) ? sum + Number(item.amount || 0) : sum,
    0,
  );
  const balance =
    totalIncome - totalExpense + goalBalanceChanges.total + savingWithdrawals;
  const savingsBalances = getSavingsBalances(
    expense,
    `${selectedMonth}-${String(
      new Date(
        Number(selectedMonth.slice(0, 4)),
        Number(selectedMonth.slice(5, 7)),
        0,
      ).getDate(),
    ).padStart(2, "0")}`,
  );
  const totalSaving = savingsBalances.cash + savingsBalances.bank;

  const transactionOrder = new Map(
    expense.map((item, index) => [item.id, index]),
  );
  const latestTransaction =
    [...expense]
      .filter(
        (item) =>
          !isNestedExpense(item) &&
          String(item.date || "").slice(0, 7) === selectedMonth,
      )
      .sort((a, b) => {
        const dateDifference =
          new Date(b.date || "").getTime() -
          new Date(a.date || "").getTime();
        return dateDifference || transactionOrder.get(b.id) - transactionOrder.get(a.id);
      })[0] || null;

  const bankBalance = monthlyExpenses.reduce((balance, item) => {
    if (
      isGoalTransfer(item) ||
      (item.paymentMethod || "Cash") !== "Bank"
    ) {
      return balance;
    }
    return balance + (item.type === "income" ? 1 : -1) * Number(item.amount || 0);
  }, openingBank) + goalBalanceChanges.bank;

  const cashBalance = monthlyExpenses.reduce((balance, item) => {
    if (
      isGoalTransfer(item) ||
      (item.paymentMethod || "Cash") !== "Cash"
    ) {
      return balance;
    }
    return balance + (item.type === "income" ? 1 : -1) * Number(item.amount || 0);
  }, openingCash) + goalBalanceChanges.cash;

  function getAvailableBalancesForDate(date) {
    const expensesUntilDate = monthlyExpenses.filter(
      (item) =>
        !isGoalTransfer(item) && String(item.date || "") <= date,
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

  const allExpenseCategories = [
    ...new Map(
      expense
        .filter(
          (item) =>
            item.type !== "income" &&
            !isGoalTransfer(item) &&
            !isNestedExpense(item),
        )
        .map((item) => {
          const category = normalizeCategoryName(item.category);
          return [category.toLowerCase(), category];
        }),
    ).values(),
  ].sort((a, b) => a.localeCompare(b));
  const categoryColors = Object.fromEntries(
    allExpenseCategories.map((category, index) => {
      const hue = Math.round((260 + index * 137.508) % 360);
      return [
        category.toLowerCase(),
        {
          chart: `hsl(${hue} 68% 58%)`,
        },
      ];
    }),
  );

  const categoryTotals = monthlyExpenses.reduce((acc, item) => {
    if (item.type === "income" || isGoalTransfer(item)) return acc;

    const category = normalizeCategoryName(item.category);
    const categoryKey = category.toLowerCase();
    const existing = acc.get(categoryKey);
    if (existing) {
      existing.value += Number(item.amount || 0);
    } else {
      acc.set(categoryKey, { category, value: Number(item.amount || 0) });
    }
    return acc;
  }, new Map());

  const chartData = [...categoryTotals.values()].map(({ category, value }) => [
    category,
    value,
  ]).sort(([, firstValue], [, secondValue]) => secondValue - firstValue);
  const chartTotal = chartData.reduce((sum, [, value]) => sum + value, 0);
  const chartScale = chartTotal || 1;

  let currentPosition = 0;
  const pieChartGradient =
    chartTotal > 0
      ? chartData
          .map(([category, value]) => {
            const start = currentPosition;
            const end = currentPosition + (value / chartScale) * 100;
            currentPosition = end;
            return `${categoryColors[category.toLowerCase()].chart} ${start}% ${end}%`;
          })
          .join(", ")
      : "#e2e8f0 0 100%";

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

      <section className="backup-tools" aria-label="Data backup">
        <div className="backup-tools-heading">
          <span className="backup-tools-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M12 3v11m0 0 4-4m-4 4-4-4" />
              <path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
            </svg>
          </span>
          <div>
            <h2>Back up your data</h2>
            <p>Keep a copy or restore a saved backup.</p>
          </div>
        </div>
        <div className="backup-tools-actions">
          <button
            type="button"
            className="backup-tool-btn"
            onClick={onDownloadBackup}
          >
            <span aria-hidden="true">↓</span>
            Download backup
          </button>
          <button
            type="button"
            className="backup-tool-btn backup-tool-btn-secondary"
            onClick={() => backupFileInput.current?.click()}
          >
            <span aria-hidden="true">↻</span>
            Restore backup
          </button>
        </div>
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
      </section>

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

        {totalSaving > 0 && (
          <div className="dashboard-card">
            <p>Savings available</p>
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

        {latestTransaction && (
          <div className="dashboard-card dashboard-card-latest">
            <p>Latest Transaction</p>
            <h3>
              {latestTransaction.description}{" "}
              {latestTransaction.type === "income" ? "+" : "-"} ₹
              {Number(latestTransaction.amount || 0).toFixed(2)} (
              {latestTransaction.date || "No date"})
            </h3>
          </div>
        )}
      </div>

      <div className="dashboard-quick-actions">
        <SavingsWithdrawal
          expenses={expense}
          selectedMonth={selectedMonth}
          availableSavings={totalSaving}
          onWithdraw={onWithdrawSavings}
        />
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
          onRemoveGoalMovements={onRemoveGoalMovements}
        />
      </div>

      {chartData.length > 0 && (
        <section
          className="dashboard-chart"
          aria-label="Spending breakdown by category"
        >
          <div className="chart-heading">
            <div>
              <span className="chart-eyebrow">MONTHLY ANALYTICS</span>
              <h2>Spending by category</h2>
            </div>
            <span className="chart-category-count">
              {chartData.length} {chartData.length === 1 ? "category" : "categories"}
            </span>
          </div>

          <div className="chart-content">
            <div className="chart-donut">
              <div
                className="chart-circle"
                style={{
                  background: `conic-gradient(${pieChartGradient})`,
                }}
              />
              <div className="chart-circle-center">
                <span>Total spent</span>
                <strong>₹{chartTotal.toFixed(2)}</strong>
                <small>This month</small>
              </div>
            </div>

            <div className="chart-category-list">
              {chartData.map(([category, value], index) => {
                const share = chartTotal > 0 ? (value / chartTotal) * 100 : 0;
                const color = categoryColors[category.toLowerCase()];
                return (
                  <article key={category} className="chart-category-card">
                    <div className="chart-category-heading">
                      <span
                        className="chart-category-marker"
                        style={{ background: color.chart }}
                        aria-hidden="true"
                      />
                      <span className="chart-category-name">{category}</span>
                      <span className="chart-category-rank">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <div className="chart-category-values">
                      <strong>₹{value.toFixed(2)}</strong>
                      <span>{share.toFixed(1)}%</span>
                    </div>
                    <div
                      className="chart-category-track"
                      role="progressbar"
                      aria-label={`${category} share of spending`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Number(share.toFixed(1))}
                    >
                      <span
                        className="chart-category-fill"
                        style={{
                          width: `${share}%`,
                          background: color.chart,
                        }}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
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
