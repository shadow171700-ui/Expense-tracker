import { useEffect, useState } from "react";
import "./App.css";
import Dashboard from "./Components/Dashboard";
import ExpenseForm from "./Components/ExpenseForm";
import ExpenseList from "./Components/ExpenseList";
import useLocalStorage from "./Hooks/useLocalStorage";
import { isNestedExpense } from "./utils/expenseHelpers";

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

    const account =
      (movement.paymentMethod || "Cash") === "Bank" ? "bank" : "cash";
    const direction = movement.type === "deposit" ? -1 : 1;
    const delta = direction * Number(movement.amount || 0);
    setGoalBalanceIndex((currentIndex) => {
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

  function onClearMonth(month) {
    setExpense((currentExpenses) => {
      const monthEntryIds = new Set(
        currentExpenses
          .filter((item) => String(item.date || "").slice(0, 7) === month)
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
          href="https://shadow171700-ui.github.io/Portfolio/?utm_source=chatgpt.com"
          target="_blank"
          rel="noreferrer"
        >
          Portfolio
        </a>
      </footer>
    </div>
  );
}

export default App;
