import React, { useEffect, useState } from "react";
import { expenseCategories, incomeCategories } from "../constants/expenseCategories";

function getLocalDate() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function createInitialExpense(selectedMonth) {
  const today = getLocalDate();
  return {
    description: "",
    subcategory: "",
    amount: "",
    category: "",
    date: selectedMonth === today.slice(0, 7) ? today : `${selectedMonth}-01`,
    type: "expense",
    paymentMethod: "Cash",
    parentEntryId: "",
    parentTripId: "",
  };
}

function ExpenseForm({ isEditing, onAdd, selectedMonth }) {
  const [expense, setExpense] = useState(() => {
    return createInitialExpense(selectedMonth);
  });

  useEffect(() => {
    if (isEditing) {
      setExpense({
        description: isEditing.description || "",
        subcategory: isEditing.subcategory || "",
        amount: isEditing.amount || "",
        category: isEditing.category || "",
        date: isEditing.date || "",
        type: isEditing.type || "expense",
        paymentMethod: isEditing.paymentMethod || "Cash",
        parentEntryId: isEditing.parentEntryId || "",
        parentTripId: isEditing.parentTripId || "",
      });
    } else {
      setExpense(createInitialExpense(selectedMonth));
    }
  }, [isEditing, selectedMonth]);

  function handleExpense(e) {
    e.preventDefault();
    const normalizedType =
      expense.type === "income" || incomeCategories.includes(expense.category)
        ? "income"
        : "expense";

    const entry = { ...expense, type: normalizedType };

    if(isEditing){
      onAdd(isEditing.id, entry);
    }else{
      onAdd(entry)
    }
    setExpense(createInitialExpense(selectedMonth))
  }

  return (
    <form onSubmit={handleExpense} className="expense-form-box">
      <div className="type-toggle">
        <button
          type="button"
          className={expense.type === "expense" ? "type-btn active" : "type-btn"}
          onClick={() =>
            setExpense({
              ...expense,
              type: "expense",
              paymentMethod: expense.paymentMethod || "Cash",
              category: incomeCategories.includes(expense.category) ? "" : expense.category,
            })
          }
        >
          Expense
        </button>
        <button
          type="button"
          className={expense.type === "income" ? "type-btn active" : "type-btn"}
          onClick={() =>
            setExpense({
              ...expense,
              type: "income",
              paymentMethod: expense.paymentMethod || "Cash",
              category: expenseCategories.includes(expense.category) ? "" : expense.category,
            })
          }
        >
          Income
        </button>
      </div>

      <div className="field-row">
        <div className="field-box">
          <input
            type="text"
            value={expense.description}
            name=""
            placeholder={
              expense.type === "income"
                ? "Enter income description"
                : expense.category === "Travel"
                  ? "Enter trip name or description"
                  : "Enter expense description (eg. Dinner)"
            }
            id=""
            required
            onChange={(e) =>
              setExpense({ ...expense, description: e.target.value })
            }
          />
        </div>

        <div className="field-box">
          <input
            required
            type="text"
            value={expense.amount}
            name=""
            placeholder={
              expense.type === "income"
                ? "Enter income amount"
                : expense.category === "Travel"
                  ? "Enter trip cash amount"
                  : "Enter amount of expense"
            }
            id=""
            onChange={(e) => setExpense({ ...expense, amount: e.target.value })}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field-box select-box">
          <select
            required
            value={expense.category}
            onChange={(e) => setExpense({ ...expense, category: e.target.value })}
          >
            <option value="">Enter your category</option>
            {(expense.type === "income" ? incomeCategories : expenseCategories).map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="field-box date-box">
          <input
            required
            type="date"
            name=""
            value={expense.date}
            placeholder="Enter date of expense"
            id=""
            onChange={(e) => setExpense({ ...expense, date: e.target.value })}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field-box select-box">
          <select
            aria-label="Payment method"
            value={expense.paymentMethod || "Cash"}
            onChange={(e) =>
              setExpense({ ...expense, paymentMethod: e.target.value })
            }
          >
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
      </div>

      <button type="submit" className="submit-btn">
        {isEditing
          ? "Update expense"
          : expense.type === "income"
            ? "Add income"
            : expense.category === "Travel"
              ? "Add Travel trip"
              : "Add expense"}
      </button>
    </form>
  );
}

export default ExpenseForm;
