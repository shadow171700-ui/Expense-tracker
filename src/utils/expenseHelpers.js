export function isNestedExpense(expense) {
  return Boolean(expense.parentEntryId || expense.parentTripId);
}
