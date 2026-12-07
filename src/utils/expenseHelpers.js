export function isNestedExpense(expense) {
  return Boolean(expense.parentEntryId || expense.parentTripId);
}

export function isGoalTransfer(expense) {
  return Boolean(expense.goalMovementId);
}
