import { useEffect, useState } from "react";
import "./App.css";
import Dashboard from "./Components/Dashboard";
import ExpenseForm from "./Components/ExpenseForm";
import ExpenseList from "./Components/ExpenseList";
import GlobalCalculator from "./Components/GlobalCalculator";
import useLocalStorage from "./Hooks/useLocalStorage";
import {
  APP_STORAGE_KEYS,
  createAppBackup,
  parseAppBackup,
} from "./utils/appBackup";
import {
  getSavingsBalances,
  isGoalTransfer,
  isNestedExpense,
} from "./utils/expenseHelpers";
import portfolioAccessCode from "./portfolioAccessCode";

const PORTFOLIO_URL =
  "https://shadow171700-ui.github.io/Portfolio/?utm_source=chatgpt.com";
const PORTFOLIO_ACCESS_CODE_PLACEHOLDER = "CHANGE_ME";

function getCurrentMonth() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

function getPreviousMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const previousDate = new Date(year, monthNumber - 2, 1);
  return `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, "0")}`;
}

function getNextMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const nextDate = new Date(year, monthNumber, 1);
  return `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;
}

function readLegacyArray(key) {
  const saved = localStorage.getItem(key);
  if (!saved) return [];

  const value = JSON.parse(saved);
  if (!Array.isArray(value)) {
    throw new Error(`Stored ${key} data must be an array.`);
  }
  return value;
}

function createGoalBalanceIndex(movements) {
  return movements.reduce(
    (index, movement) => {
      const month = String(movement.date || "").slice(0, 7);
      const date = String(movement.date || "");
      if (!/^\d{4}-\d{2}$/.test(month) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return index;
      }

      const account =
        (movement.paymentMethod || "Cash") === "Bank" ? "bank" : "cash";
      const direction = movement.type === "deposit" ? -1 : 1;
      const delta = direction * Number(movement.amount || 0);
      const monthly = index.monthlyDeltas[month] || { cash: 0, bank: 0 };
      const daily = index.dailyDeltas[date] || { cash: 0, bank: 0 };
      monthly[account] += delta;
      daily[account] += delta;
      index.monthlyDeltas[month] = monthly;
      index.dailyDeltas[date] = daily;
      index.movementIds.push({ id: movement.id, date });
      return index;
    },
    { movementIds: [], monthlyDeltas: {}, dailyDeltas: {} },
  );
}

function getMonthDelta(expenses, goalBalanceIndex, month) {
  const transactionDelta = expenses.reduce(
    (delta, item) => {
      if (
        isNestedExpense(item) ||
        isGoalTransfer(item) ||
        String(item.date || "").slice(0, 7) !== month
      ) {
        return delta;
      }

      const balanceKey =
        (item.paymentMethod || "Cash") === "Bank" ? "bank" : "cash";
      const direction = item.type === "income" ? 1 : -1;
      delta[balanceKey] += direction * Number(item.amount || 0);
      return delta;
    },
    { cash: 0, bank: 0 },
  );

  const goalDelta = goalBalanceIndex.monthlyDeltas[month] || {};
  transactionDelta.cash += Number(goalDelta.cash || 0);
  transactionDelta.bank += Number(goalDelta.bank || 0);
  return transactionDelta;
}

function getInitialMonthBalance(expenses, goalBalanceIndex) {
  const currentMonth = getCurrentMonth();
  const firstTransactionMonth = [
    ...expenses.filter((item) => !isNestedExpense(item)),
    ...goalBalanceIndex.movementIds.map((movement) => ({
      date: movement.date,
    })),
  ]
    .map((item) => String(item.date || "").slice(0, 7))
    .filter((month) => /^\d{4}-\d{2}$/.test(month) && month <= currentMonth)
    .sort()[0];

  return {
    month: firstTransactionMonth || currentMonth,
    cash: 0,
    bank: 0,
  };
}

function getOpeningBalances(
  expenses,
  goalBalanceIndex,
  balanceAnchor,
  targetMonth,
) {
  let month = balanceAnchor.month;
  let balances = { cash: balanceAnchor.cash, bank: balanceAnchor.bank };

  while (month < targetMonth) {
    const delta = getMonthDelta(expenses, goalBalanceIndex, month);
    balances.cash += delta.cash;
    balances.bank += delta.bank;
    month = getNextMonth(month);
  }

  while (month > targetMonth) {
    month = getPreviousMonth(month);
    const delta = getMonthDelta(expenses, goalBalanceIndex, month);
    balances.cash -= delta.cash;
    balances.bank -= delta.bank;
  }

  return balances;
}

function App() {
  const [expense, setExpense] = useLocalStorage("expense", []);
  const [legacySavingsGoals, setLegacySavingsGoals] = useState(() =>
    readLegacyArray("savingsGoals").map((goal) => ({
      ...goal,
      id: goal.id || crypto.randomUUID(),
    })),
  );
  const [legacyGoalMovements, setLegacyGoalMovements] = useState(() =>
    readLegacyArray("goalMovements").map((movement) => ({
      ...movement,
      id: movement.id || crypto.randomUUID(),
    })),
  );
  const [goalBalanceIndex, setGoalBalanceIndex] = useLocalStorage(
    "goalBalanceIndex",
    createGoalBalanceIndex(legacyGoalMovements),
  );
  const [savingsVault, setSavingsVault] = useLocalStorage(
    "savingsGoalsVault",
    null,
  );
  const [balanceAnchor, setBalanceAnchor] = useLocalStorage(
    "monthBalance",
    getInitialMonthBalance(expense, goalBalanceIndex),
  );
  const [theme, setTheme] = useLocalStorage("theme", "light");
  const [editing, setEditing] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
  const [vaultResetVersion, setVaultResetVersion] = useState(0);
  const [isPortfolioAccessOpen, setIsPortfolioAccessOpen] = useState(false);
  const [portfolioCodeInput, setPortfolioCodeInput] = useState("");
  const [portfolioAccessError, setPortfolioAccessError] = useState("");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    let observedCurrentMonth = getCurrentMonth();

    function syncCurrentMonth() {
      const currentMonth = getCurrentMonth();
      if (currentMonth === observedCurrentMonth) return;
      setSelectedMonth((month) =>
        month === observedCurrentMonth ? currentMonth : month,
      );
      observedCurrentMonth = currentMonth;
    }

    const intervalId = window.setInterval(syncCurrentMonth, 60_000);
    window.addEventListener("focus", syncCurrentMonth);
    document.addEventListener("visibilitychange", syncCurrentMonth);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", syncCurrentMonth);
      document.removeEventListener("visibilitychange", syncCurrentMonth);
    };
  }, []);

  function onAdd(newExpense) {
    setExpense([
      ...expense,
      {
        ...newExpense,
        id: crypto.randomUUID(),
        type: newExpense.type || "expense",
      },
    ]);
  }

  function onWithdrawSavings(withdrawal) {
    const date = String(withdrawal.date || "");
    const [year, month, day] = date.split("-").map(Number);
    const parsedDate = new Date(year, month - 1, day);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day
    ) {
      throw new Error("A valid savings withdrawal date is required.");
    }

    const amount = Number(withdrawal.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Enter a withdrawal amount greater than zero.");
    }
    if (withdrawal.paymentMethod !== "Cash" && withdrawal.paymentMethod !== "Bank") {
      throw new Error("Choose Cash or Bank for the withdrawal.");
    }

    const account = withdrawal.paymentMethod === "Bank" ? "bank" : "cash";
    const available = getSavingsBalances(expense, date)[account];
    if (amount > available) {
      throw new Error(
        `Only ₹${Math.max(0, available).toFixed(2)} is available in ${withdrawal.paymentMethod} savings.`,
      );
    }

    setExpense((currentExpenses) => [
      ...currentExpenses,
      {
        id: crypto.randomUUID(),
        description: "Savings withdrawal",
        category: "Saving",
        amount,
        date,
        type: "income",
        paymentMethod: withdrawal.paymentMethod,
        isSavingWithdrawal: true,
      },
    ]);
  }
  function onDelete(id) {
    setExpense(
      expense.filter(
        (e) => e.id !== id && e.parentEntryId !== id && e.parentTripId !== id,
      ),
    );
  }
  function onUpdate(id, updatedExpense) {
    setExpense(
      expense.map((e) =>
        e.id === id
          ? {
              ...updatedExpense,
              id,
              type: updatedExpense.type || e.type || "expense",
            }
          : e,
      ),
    );
    setEditing(null);
  }
  function onUpdateExpense(id, updatedExpense) {
    setExpense((currentExpenses) =>
      currentExpenses.map((item) =>
        item.id === id
          ? {
              ...updatedExpense,
              id,
              type: updatedExpense.type || item.type || "expense",
            }
          : item,
      ),
    );
  }
  function onAddGoalMovement(movement) {
    const month = String(movement.date || "").slice(0, 7);
    const date = String(movement.date || "");
    if (!/^\d{4}-\d{2}$/.test(month) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error("A valid goal movement date is required.");
    }
    if (movement.type !== "deposit" && movement.type !== "withdraw") {
      throw new Error("A valid goal movement type is required.");
    }
    if (
      typeof movement.id !== "string" ||
      !movement.id ||
      typeof movement.goalId !== "string" ||
      !movement.goalId
    ) {
      throw new Error("Goal movement identifiers are missing.");
    }

    const amount = Number(movement.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("A valid goal movement amount is required.");
    }

    const account =
      (movement.paymentMethod || "Cash") === "Bank" ? "bank" : "cash";
    const isDeposit = movement.type === "deposit";
    const direction = isDeposit ? -1 : 1;
    const delta = direction * amount;
    const goalLedgerEntry = {
      id: `goal-${movement.id}`,
      goalMovementId: movement.id,
      goalId: movement.goalId,
      description: isDeposit
        ? "Savings moved to goal"
        : "Savings returned from goal",
      category: "Goal",
      amount,
      date,
      type: isDeposit ? "expense" : "income",
      paymentMethod: movement.paymentMethod || "Cash",
    };

    setExpense((currentExpenses) => {
      if (
        currentExpenses.some(
          (item) => item.goalMovementId === movement.id,
        )
      ) {
        return currentExpenses.map((item) =>
          item.goalMovementId === movement.id
            ? goalLedgerEntry
            : item,
        );
      }

      return [...currentExpenses, goalLedgerEntry];
    });

    setGoalBalanceIndex((currentIndex) => {
      if (
        currentIndex.movementIds.some(
          (existingMovement) => existingMovement.id === movement.id,
        )
      ) {
        return currentIndex;
      }

      const previousMonthly = currentIndex.monthlyDeltas[month] || {
        cash: 0,
        bank: 0,
      };
      const previousDaily = currentIndex.dailyDeltas[date] || {
        cash: 0,
        bank: 0,
      };

      return {
        movementIds: [...currentIndex.movementIds, { id: movement.id, date }],
        monthlyDeltas: {
          ...currentIndex.monthlyDeltas,
          [month]: {
            ...previousMonthly,
            [account]: previousMonthly[account] + delta,
          },
        },
        dailyDeltas: {
          ...currentIndex.dailyDeltas,
          [date]: {
            ...previousDaily,
            [account]: previousDaily[account] + delta,
          },
        },
      };
    });
  }

  function onRemoveGoalMovements(goalId) {
    setExpense((currentExpenses) =>
      currentExpenses.filter(
        (item) => !isGoalTransfer(item) || item.goalId !== goalId,
      ),
    );
  }

  function onLegacyGoalsMigrated() {
    localStorage.removeItem("savingsGoals");
    localStorage.removeItem("goalMovements");
    setLegacySavingsGoals([]);
    setLegacyGoalMovements([]);
  }
  function startEdit(expense) {
    console.log(expense);
    setEditing(expense);
  }

  function onMonthChange(month) {
    setSelectedMonth(month);
  }

  function openPortfolioAccess(event) {
    event.preventDefault();
    setPortfolioCodeInput("");
    setPortfolioAccessError("");
    setIsPortfolioAccessOpen(true);
  }

  function closePortfolioAccess() {
    setIsPortfolioAccessOpen(false);
    setPortfolioCodeInput("");
    setPortfolioAccessError("");
  }

  function submitPortfolioAccess(event) {
    event.preventDefault();
    if (portfolioAccessCode === PORTFOLIO_ACCESS_CODE_PLACEHOLDER) {
      setPortfolioAccessError(
        "Set your access code in src/portfolioAccessCode.js first.",
      );
      return;
    }
    if (portfolioCodeInput !== portfolioAccessCode) {
      setPortfolioCodeInput("");
      setPortfolioAccessError("Code is wrong");
      return;
    }

    window.open(PORTFOLIO_URL, "_blank", "noopener,noreferrer");
    closePortfolioAccess();
  }

  function onClearMonth(month) {
    setExpense((currentExpenses) => {
      const monthEntryIds = new Set(
        currentExpenses
          .filter(
            (item) =>
              !isGoalTransfer(item) &&
              String(item.date || "").slice(0, 7) === month,
          )
          .map((item) => item.id),
      );

      return currentExpenses
        .filter((item) => !monthEntryIds.has(item.id))
        .map((item) => {
          if (
            monthEntryIds.has(item.parentEntryId) ||
            monthEntryIds.has(item.parentTripId)
          ) {
            const detachedItem = { ...item };
            delete detachedItem.parentEntryId;
            delete detachedItem.parentTripId;
            return detachedItem;
          }

          return item;
        });
    });
  }

  function onClearAll() {
    setExpense([]);
    setSavingsVault(null);
    setVaultResetVersion((version) => version + 1);
    setGoalBalanceIndex({
      movementIds: [],
      monthlyDeltas: {},
      dailyDeltas: {},
    });
    localStorage.removeItem("savingsGoals");
    localStorage.removeItem("goalMovements");
    setLegacySavingsGoals([]);
    setLegacyGoalMovements([]);
    setBalanceAnchor({
      month: getCurrentMonth(),
      cash: 0,
      bank: 0,
    });
    setSelectedMonth(getCurrentMonth());
  }

  function downloadBackup() {
    const backup = createAppBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    link.href = url;
    link.download = `expense-tracker-backup-${timestamp}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function restoreBackup(file) {
    const restoredStorage = parseAppBackup(await file.text());
    if (
      !window.confirm(
        "Restoring this backup replaces all expense tracker data in this browser. Continue?",
      )
    ) {
      return false;
    }

    const currentStorage = Object.fromEntries(
      APP_STORAGE_KEYS.map((key) => [key, localStorage.getItem(key)]),
    );
    try {
      for (const key of APP_STORAGE_KEYS) {
        const value = restoredStorage[key];
        if (value === null) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, value);
        }
      }
    } catch (error) {
      try {
        for (const key of APP_STORAGE_KEYS) {
          const value = currentStorage[key];
          if (value === null) {
            localStorage.removeItem(key);
          } else {
            localStorage.setItem(key, value);
          }
        }
      } catch (rollbackError) {
        throw new Error(
          `Backup restore failed and the previous data could not be fully restored: ${rollbackError.message}`,
          { cause: rollbackError },
        );
      }
      throw new Error(
        `Backup restore failed; previous data was restored: ${error.message}`,
        { cause: error },
      );
    }

    window.location.reload();
    return true;
  }

  return (
    <div className="app-shell">
      <div className="dashboard">
        <Dashboard
          expense={expense}
          selectedMonth={selectedMonth}
          onMonthChange={onMonthChange}
          theme={theme}
          onThemeChange={() =>
            setTheme((currentTheme) =>
              currentTheme === "dark" ? "light" : "dark",
            )
          }
          onClearMonth={onClearMonth}
          onClearAll={onClearAll}
          onDownloadBackup={downloadBackup}
          onRestoreBackup={restoreBackup}
          openingBalances={getOpeningBalances(
            expense,
            goalBalanceIndex,
            balanceAnchor,
            selectedMonth,
          )}
          goalBalanceIndex={goalBalanceIndex}
          savingsVault={savingsVault}
          setSavingsVault={setSavingsVault}
          legacySavingsGoals={legacySavingsGoals}
          legacyGoalMovements={legacyGoalMovements}
          onLegacyGoalsMigrated={onLegacyGoalsMigrated}
          onAddGoalMovement={onAddGoalMovement}
          onRemoveGoalMovements={onRemoveGoalMovements}
          onWithdrawSavings={onWithdrawSavings}
          vaultResetVersion={vaultResetVersion}
        />
      </div>
      <div className="expense-form">
        <ExpenseForm
          isEditing={editing}
          onAdd={editing ? onUpdate : onAdd}
          selectedMonth={selectedMonth}
        />
      </div>
      <div className="expense-list">
        <ExpenseList
          expenses={expense}
          selectedMonth={selectedMonth}
          onDelete={onDelete}
          edit={startEdit}
          onAddExpense={onAdd}
          onUpdateExpense={onUpdateExpense}
        />
      </div>

      <footer className="portfolio-footer">
        <div className="portfolio-footer-brand">
          <span className="portfolio-footer-label">Created by Shadow</span>
          <span className="footer-divider">|</span>
          <span className="footer-copyright">© 2026 All rights reserved</span>
        </div>

        <a
          className="portfolio-footer-link"
          href={PORTFOLIO_URL}
          target="_blank"
          rel="noreferrer"
          onClick={openPortfolioAccess}
        >
          Portfolio
        </a>
      </footer>

      <GlobalCalculator />

      {isPortfolioAccessOpen && (
        <div className="travel-modal-backdrop" onClick={closePortfolioAccess}>
          <section
            className="travel-modal portfolio-access-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-access-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") closePortfolioAccess();
            }}
            tabIndex="-1"
          >
            <div className="travel-modal-header">
              <div>
                <h2 id="portfolio-access-title">Portfolio access</h2>
                <p>Enter the access code to continue.</p>
              </div>
              <button
                type="button"
                className="travel-modal-close"
                aria-label="Close portfolio access"
                onClick={closePortfolioAccess}
              >
                ×
              </button>
            </div>
            <form
              className="portfolio-access-form"
              onSubmit={submitPortfolioAccess}
            >
              <label htmlFor="portfolio-access-code">Security code</label>
              <input
                id="portfolio-access-code"
                type="password"
                value={portfolioCodeInput}
                onChange={(event) => setPortfolioCodeInput(event.target.value)}
                autoComplete="off"
                autoFocus
                required
              />
              {portfolioAccessError && (
                <p className="savings-vault-error" role="alert">
                  {portfolioAccessError}
                </p>
              )}
              <div className="portfolio-access-actions">
                <button type="submit" className="savings-goal-create-btn">
                  Continue
                </button>
                <button
                  type="button"
                  className="savings-goal-cancel-btn"
                  onClick={closePortfolioAccess}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
