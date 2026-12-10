import { useMemo, useState } from "react";
import {
  isGoalTransfer,
  isNestedExpense,
  isSavingWithdrawal,
} from "../utils/expenseHelpers";

function getLocalDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function ExpenseList({
  expenses,
  selectedMonth,
  edit,
  onDelete,
  onAddExpense,
  onUpdateExpense,
}) {
  const [searchText, setSearchText] = useState("");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState("date");
  const [selectedEntryId, setSelectedEntryId] = useState(null);
  const [itemDescription, setItemDescription] = useState("");
  const [itemCategory, setItemCategory] = useState("");
  const [itemAmount, setItemAmount] = useState("");
  const [itemDate, setItemDate] = useState(getLocalDate);
  const [itemPaymentMethod, setItemPaymentMethod] = useState("Cash");
  const [editingDetailId, setEditingDetailId] = useState(null);

  const categories = [
    "All",
    ...new Set(["Travel", ...expenses.map((item) => item.category || "Other")]),
  ];

  const filteredExpenses = useMemo(() => {
    const search = searchText.toLowerCase();
    const result = expenses.filter((item) => {
      if (isNestedExpense(item)) return false;

      const matchesSearch =
        item.description.toLowerCase().includes(search) ||
        String(item.subcategory || "").toLowerCase().includes(search);
      const matchesCategory =
        category === "All" || (item.category || "Other") === category;
      const matchesMonth =
        String(item.date || "").slice(0, 7) === selectedMonth;

      return matchesSearch && matchesCategory && matchesMonth;
    });

    const expenseOrder = new Map(expenses.map((item, index) => [item.id, index]));
    return result.sort((a, b) => {
      if (sortBy === "date") {
        const dateDifference =
          new Date(b.date || "").getTime() - new Date(a.date || "").getTime();
        return dateDifference || expenseOrder.get(b.id) - expenseOrder.get(a.id);
      }
      return Number(b.amount) - Number(a.amount);
    });
  }, [expenses, searchText, category, sortBy, selectedMonth]);

  const selectedEntry = expenses.find(
    (item) => item.id === selectedEntryId && !isNestedExpense(item),
  );
  const entryDetails = expenses
    .filter(
      (item) =>
        item.parentEntryId === selectedEntryId ||
        item.parentTripId === selectedEntryId,
    )
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const spentAmount = entryDetails.reduce(
    (total, item) => total + Number(item.amount || 0),
    0,
  );
  const remainingAmount = Number(selectedEntry?.amount || 0) - spentAmount;

  function openEntry(entry) {
    setSelectedEntryId(entry.id);
    setEditingDetailId(null);
    setItemDescription("");
    setItemCategory("");
    setItemAmount("");
    setItemDate(getLocalDate());
    setItemPaymentMethod("Cash");
  }

  function addEntryDetail(event) {
    event.preventDefault();
    const detail = {
      description: itemDescription.trim(),
      subcategory: itemCategory.trim(),
      amount: Number(itemAmount),
      category: itemCategory.trim() || "Other",
      date: itemDate,
      type: "expense",
      paymentMethod: itemPaymentMethod,
      parentEntryId: selectedEntryId,
    };

    if (editingDetailId) {
      onUpdateExpense(editingDetailId, detail);
    } else {
      onAddExpense(detail);
    }

    setEditingDetailId(null);
    setItemDescription("");
    setItemCategory("");
    setItemAmount("");
    setItemPaymentMethod("Cash");
  }

  function startEditDetail(item) {
    setEditingDetailId(item.id);
    setItemDescription(item.description || "");
    setItemCategory(item.subcategory || item.category || "");
    setItemAmount(String(item.amount || ""));
    setItemDate(item.date || getLocalDate());
    setItemPaymentMethod(item.paymentMethod || "Cash");
  }

  function cancelEditDetail() {
    setEditingDetailId(null);
    setItemDescription("");
    setItemCategory("");
    setItemAmount("");
    setItemDate(getLocalDate());
    setItemPaymentMethod("Cash");
  }

  return (
    <div className="expense-list-wrapper">
      <div className="expense-toolbar">
        <div className="search-box">
          <span className="toolbar-icon">⌕</span>
          <input
            type="text"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search expenses..."
            className="toolbar-input"
          />
        </div>

        <div className="filter-box">
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="toolbar-select"
          >
            {categories.map((item) => (
              <option key={item} value={item}>
                {item === "All" ? "All Categories" : item}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-box">
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            className="toolbar-select"
          >
            <option value="date">Sort by Date</option>
            <option value="amount">Sort by Amount</option>
          </select>
        </div>
      </div>

      <h2 className="list-title">Recent Expenses ({filteredExpenses.length})</h2>

      {filteredExpenses.length > 0 ? (
        <ul className="expense-list-ul">
          {filteredExpenses.map((item) => {
            const categoryClass = (item.category || "Other").toLowerCase();
            const isIncome = item.type === "income";
            const isGoalEntry = isGoalTransfer(item);
            const isWithdrawal = isSavingWithdrawal(item);
            const paymentMethod = item.paymentMethod || "Cash";
            const nestedAmounts = expenses
              .filter(
                (detail) =>
                  detail.parentEntryId === item.id ||
                  detail.parentTripId === item.id,
              )
              .reduce(
                (totals, detail) => {
                  if (detail.type === "income") {
                    totals.income += Number(detail.amount || 0);
                  } else {
                    totals.expense += Number(detail.amount || 0);
                  }
                  return totals;
                },
                { income: 0, expense: 0 },
              );
            const entryBalance =
              Number(item.amount || 0) +
              nestedAmounts.income -
              nestedAmounts.expense;
            const bankAmount = paymentMethod === "Bank" ? Number(item.amount || 0) : 0;
            const cashAmount = paymentMethod === "Cash" ? Number(item.amount || 0) : 0;
            const amountText = `${isIncome ? "+" : "-"}₹${Number(item.amount || 0).toFixed(2)}`;
            const categoryLabel = `${item.category || "Other"}${item.subcategory ? ` · ${item.subcategory}` : ""}`;

            return (
              <li key={item.id} className="expense-row">
                <div className="expense-main">
                  <div className="expense-name">{item.description}</div>
                  <div className="expense-date">
                    {item.date}
                    {` · ${paymentMethod}`}
                  </div>
                  <div className="expense-row-details">
                    <span>Balance ₹{entryBalance.toFixed(2)}</span>
                    <span>Bank ₹{bankAmount.toFixed(2)} · Cash ₹{cashAmount.toFixed(2)}</span>
                  </div>
                </div>

                {isIncome || isGoalEntry ? (
                  <span className={`expense-tag ${categoryClass}`}>{categoryLabel}</span>
                ) : (
                  <button
                    type="button"
                    className={`expense-tag ${categoryClass}`}
                    onClick={() => openEntry(item)}
                    title={`Open ${item.description} details`}
                  >
                    {categoryLabel}
                  </button>
                )}
                <div
                  className={`expense-amount ${isIncome ? "income-amount" : "expense-amount"}`}
                >
                  {amountText}
                </div>

                {isGoalEntry ? (
                  <span
                    className="expense-entry-source"
                    title="Manage this movement in Savings Goals"
                  >
                    From savings goals
                  </span>
                ) : isWithdrawal ? (
                  <div className="expense-item-actions">
                    <span className="expense-entry-source">Savings withdrawal</span>
                    <button
                      type="button"
                      className="delete-btn"
                      onClick={() => onDelete(item.id)}
                      aria-label="Undo savings withdrawal"
                    >
                      Undo
                    </button>
                  </div>
                ) : (
                  <div className="expense-item-actions">
                    <button className="edit-btn" onClick={() => edit(item)}>Edit</button>
                    <button className="delete-btn" onClick={() => onDelete(item.id)}>Delete</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty-message">No Expense Founded!</p>
      )}

      {selectedEntry && (
        <div
          className="travel-modal-backdrop"
          onClick={() => setSelectedEntryId(null)}
        >
          <section
            className="travel-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="entry-modal-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSelectedEntryId(null);
            }}
            tabIndex="-1"
          >
            <div className="travel-modal-header">
              <div>
                <h2 id="entry-modal-title">{selectedEntry.description}</h2>
                <p>{selectedEntry.category} · {selectedEntry.date} · {selectedEntry.type}</p>
              </div>
              <button
                type="button"
                className="travel-modal-close"
                aria-label="Close transaction details"
                onClick={() => setSelectedEntryId(null)}
              >
                ×
              </button>
            </div>

            <div className="travel-modal-totals">
              <div><span>Cash</span><strong>₹{Number(selectedEntry.amount || 0).toFixed(2)}</strong></div>
              <div><span>Spent</span><strong>₹{spentAmount.toFixed(2)}</strong></div>
              <div className={remainingAmount < 0 ? "travel-balance-over" : ""}>
                <span>Balance</span><strong>₹{remainingAmount.toFixed(2)}</strong>
              </div>
            </div>

            <form className="travel-expense-form" onSubmit={addEntryDetail}>
              <select
                aria-label="Payment method"
                value={itemPaymentMethod}
                onChange={(event) => setItemPaymentMethod(event.target.value)}
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
              </select>
              <input
                type="text"
                aria-label="Detail description"
                placeholder="Description"
                value={itemDescription}
                onChange={(event) => setItemDescription(event.target.value)}
                required
              />
              <input
                type="text"
                aria-label="Custom category"
                placeholder="Category (type your own)"
                value={itemCategory}
                onChange={(event) => setItemCategory(event.target.value)}
                required
              />
              <input
                type="number"
                aria-label="Detail amount"
                placeholder="Amount"
                min="0.01"
                step="0.01"
                value={itemAmount}
                onChange={(event) => setItemAmount(event.target.value)}
                required
              />
              <input
                type="date"
                aria-label="Detail date"
                value={itemDate}
                onChange={(event) => setItemDate(event.target.value)}
                required
              />
              <button type="submit" className="travel-expense-submit">
                {editingDetailId ? "Update expense" : "Add expense"}
              </button>
              {editingDetailId && (
                <button
                  type="button"
                  className="travel-expense-cancel"
                  onClick={cancelEditDetail}
                >
                  Cancel edit
                </button>
              )}
            </form>

            <h3 className="travel-expense-list-title">Details ({entryDetails.length})</h3>
            {entryDetails.length > 0 ? (
              <ul className="travel-trip-expenses">
                {entryDetails.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.description}</strong>
                      <span>
                        {item.category} · {item.date}
                        {item.paymentMethod ? ` · ${item.paymentMethod}` : ""}
                      </span>
                    </div>
                    <strong>-₹{Number(item.amount || 0).toFixed(2)}</strong>
                    <div className="expense-item-actions">
                      <button
                        type="button"
                        className="edit-btn"
                        onClick={() => startEditDetail(item)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="delete-btn"
                        onClick={() => onDelete(item.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-message">No details added yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default ExpenseList;
