import { useEffect, useState } from "react";
import "./App.css";
import Dashboard from "./Components/Dashboard";
import ExpenseForm from "./Components/ExpenseForm";
import ExpenseList from "./Components/ExpenseList";
import useLocalStorage from "./Hooks/useLocalStorage";

function getCurrentMonth() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

function App() {
  const [expense, setExpense] = useLocalStorage("expense", []);
  const [editing, setEditing] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);

  useEffect(() => {
    let observedCurrentMonth = getCurrentMonth();

    function syncCurrentMonth() {
      const currentMonth = getCurrentMonth();
      if (currentMonth !== observedCurrentMonth) {
        setSelectedMonth((month) =>
          month === observedCurrentMonth ? currentMonth : month,
        );
        observedCurrentMonth = currentMonth;
      }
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
