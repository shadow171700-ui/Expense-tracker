export function isNestedExpense(expense) {
  return Boolean(expense.parentEntryId || expense.parentTripId);
}

export function isGoalTransfer(expense) {
  return Boolean(expense.goalMovementId);
}

export function isSavingWithdrawal(expense) {
  return Boolean(expense.isSavingWithdrawal);
}

export function getSavingsBalances(expenses, throughDate = "9999-12-31") {
  return expenses.reduce(
    (balances, item) => {
      const itemDate = String(item.date || "");
      if (
        isNestedExpense(item) ||
        isGoalTransfer(item) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(itemDate) ||
        itemDate > throughDate
      ) {
        return balances;
      }

      const account =
        (item.paymentMethod || "Cash") === "Bank" ? "bank" : "cash";
      if (isSavingWithdrawal(item)) {
        balances[account] -= Number(item.amount || 0);
      } else if (
        item.type !== "income" &&
        (item.category === "Saving" ||
          String(item.description || "").trim().toLowerCase() === "saving")
      ) {
        balances[account] += Number(item.amount || 0);
      }

      return balances;
    },
    { cash: 0, bank: 0 },
  );
}
