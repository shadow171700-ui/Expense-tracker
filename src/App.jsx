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

function getInitialMonthBalance(expenses) {
  const currentMonth = getCurrentMonth();
  const previousMonth = getPreviousMonth(currentMonth);
  const hasPreviousMonthTransactions = expenses.some(
    (item) =>
      !isNestedExpense(item) &&
      String(item.date || "").slice(0, 7) === previousMonth,
  );

  return {
    month: hasPreviousMonthTransactions ? previousMonth : currentMonth,
    cash: 0,
    bank: 0,
  };
}

function closeMonth(expenses, month, balances) {
  const closingEntries = expenses.filter(
    (item) =>
      !isNestedExpense(item) && String(item.date || "").slice(0, 7) === month,
  );
  const closingIds = new Set(
    closingEntries.map((item) => item.id).filter((id) => id != null),
  );
  const nextBalances = { ...balances };

  closingEntries.forEach((item) => {
    const paymentMethod = item.paymentMethod || "Cash";
    const balanceKey = paymentMethod === "Bank" ? "bank" : "cash";
    const direction = item.type === "income" ? 1 : -1;
    nextBalances[balanceKey] += direction * Number(item.amount || 0);
  });

  return {
    expenses: expenses.filter(
      (item) =>
        String(item.date || "").slice(0, 7) !== month &&
        !closingIds.has(item.parentEntryId) &&
        !closingIds.has(item.parentTripId),
    ),
    balances: nextBalances,
  };
}

function App() {
  const [expense, setExpense] = useLocalStorage("expense", []);
  const [monthBalance, setMonthBalance] = useLocalStorage(
    "monthBalance",
    getInitialMonthBalance(expense),
  );
  const [editing, setEditing] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);

  useEffect(() => {
    function syncCurrentMonth() {
      const currentMonth = getCurrentMonth();
      if (monthBalance.month >= currentMonth) return;

      let closingMonth = monthBalance.month;
      let remainingExpenses = expense;
      let balances = { cash: monthBalance.cash, bank: monthBalance.bank };

      while (closingMonth < currentMonth) {
        const closedMonth = closeMonth(remainingExpenses, closingMonth, balances);
        remainingExpenses = closedMonth.expenses;
        balances = closedMonth.balances;
        closingMonth = getNextMonth(closingMonth);
      }

      setExpense(remainingExpenses);
      setMonthBalance({ month: currentMonth, ...balances });
      setSelectedMonth(currentMonth);
    }

    syncCurrentMonth();
    const intervalId = window.setInterval(syncCurrentMonth, 60_000);
    window.addEventListener("focus", syncCurrentMonth);
    document.addEventListener("visibilitychange", syncCurrentMonth);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", syncCurrentMonth);
      document.removeEventListener("visibilitychange", syncCurrentMonth);
    };
  }, [expense, monthBalance, setExpense, setMonthBalance]);

  function onAdd(newExpense) {
    setExpense([
      ...expense,
      { ...newExpense, id: crypto.randomUUID(), type: newExpense.type || "expense" },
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
          ? { ...updatedExpense, id, type: updatedExpense.type || e.type || "expense" }
          : e,
      ),
    );
    setEditing(null);
  }
  function startEdit(expense) {
    console.log(expense);
    setEditing(expense);
  }

  return (
    <div className="app-shell">
      <div className="dashboard">
        <Dashboard
          expense={expense}
          selectedMonth={selectedMonth}
          onMonthChange={setSelectedMonth}
          openingBalances={
            monthBalance.month === selectedMonth ? monthBalance : null
          }
        />
      </div>
      <div className="expense-form">
        <ExpenseForm isEditing={editing} onAdd={editing ? onUpdate : onAdd} />
      </div>
      <div className="expense-list">
        <ExpenseList
          expenses={expense}
          selectedMonth={selectedMonth}
          onDelete={onDelete}
          edit={startEdit}
          onAddExpense={onAdd}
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
