import { useState } from "react";

function getLocalDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getFormDate(selectedMonth) {
  const today = getLocalDate();
  return selectedMonth === today.slice(0, 7) ? today : `${selectedMonth}-01`;
}

function getLastDateOfMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDate = new Date(year, monthNumber, 0);
  return `${lastDate.getFullYear()}-${String(lastDate.getMonth() + 1).padStart(2, "0")}-${String(lastDate.getDate()).padStart(2, "0")}`;
}

function getSavedAmount(movements, goalId) {
  return movements
    .filter((movement) => movement.goalId === goalId)
    .reduce(
      (total, movement) =>
        total +
        (movement.type === "deposit" ? 1 : -1) *
          Number(movement.amount || 0),
      0,
    );
}

function getDeleteChallenge() {
    const first = Math.floor(Math.random() * 8) + 2;
    const second = Math.floor(Math.random() * 8) + 2;
    return { first, second, answer: first * second };
}

export function SavingsGoalsManager({
  goals = [],
  movements = [],
  selectedMonth,
  getAvailableBalancesForDate,
  onSaveData,
  goalSecurityCode,
  isSaving,
  saveError,
  showHeader = true,
  showCreateForm = true,
}) {
  const [goalName, setGoalName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [activeAction, setActiveAction] = useState(null);
  const [actionAmount, setActionAmount] = useState("");
  const [actionDate, setActionDate] = useState(() => getFormDate(selectedMonth));
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [actionError, setActionError] = useState("");
  const [deletingGoalId, setDeletingGoalId] = useState(null);
  const [deleteSecurityCode, setDeleteSecurityCode] = useState("");
  const [deleteMathAnswer, setDeleteMathAnswer] = useState("");
  const [deleteDate, setDeleteDate] = useState(() => getFormDate(selectedMonth));
  const [deleteChallenge, setDeleteChallenge] = useState(null);
  const [deleteError, setDeleteError] = useState("");

  async function createGoal(event) {
    event.preventDefault();
    const name = goalName.trim();
    const target = Number(targetAmount);
    if (!name || !Number.isFinite(target) || target <= 0) return;

    const saved = await onSaveData({
      goals: [...goals, { id: crypto.randomUUID(), name, targetAmount: target, targetDate }],
      movements,
    });
    if (!saved) return;
    setGoalName("");
    setTargetAmount("");
    setTargetDate("");
  }

  function openAction(goalId, type) {
    setActiveAction({ goalId, type });
    setActionAmount("");
    setActionDate(getFormDate(selectedMonth));
    setPaymentMethod("Cash");
    setActionError("");
  }

  function cancelAction() {
    setActiveAction(null);
    setActionError("");
  }

  function startDelete(goalId) {
    setDeletingGoalId(goalId);
    setDeleteSecurityCode("");
    setDeleteMathAnswer("");
    setDeleteDate(getFormDate(selectedMonth));
    setDeleteChallenge(getDeleteChallenge());
    setDeleteError("");
  }

  function cancelDelete() {
    setDeletingGoalId(null);
    setDeleteSecurityCode("");
    setDeleteMathAnswer("");
    setDeleteDate(getFormDate(selectedMonth));
    setDeleteChallenge(null);
    setDeleteError("");
  }

  async function confirmDelete(event, goal) {
    event.preventDefault();
    setDeleteError("");

    if (deleteSecurityCode !== goalSecurityCode) {
      setDeleteError("That goal's security code is incorrect.");
      return;
    }

    if (!deleteChallenge || Number(deleteMathAnswer) !== deleteChallenge.answer) {
      setDeleteError("The math answer is incorrect. Try again.");
      return;
    }

    const remainingAmount = Math.max(0, getSavedAmount(movements, goal.id));
    const returnMovement = remainingAmount > 0
      ? {
          id: crypto.randomUUID(),
          goalId: goal.id,
          type: "withdraw",
          amount: remainingAmount,
          date: deleteDate,
          paymentMethod: "Cash",
        }
      : null;
    const nextMovements = returnMovement
      ? [...movements, returnMovement]
      : movements;
    const saved = await onSaveData({
      goals: goals.filter((item) => item.id !== goal.id),
      movements: nextMovements,
    }, returnMovement);
    if (!saved) {
      setDeleteError("The goal could not be deleted. Please try again.");
    }
  }

  async function submitAction(event, goal, savedAmount) {
    event.preventDefault();
    const amount = Number(actionAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError("Enter an amount greater than zero.");
      return;
    }

    if (activeAction.type === "deposit") {
      const availableBalances = getAvailableBalancesForDate(actionDate);
      const availableAmount =
        paymentMethod === "Bank"
          ? availableBalances.bank
          : availableBalances.cash;
      if (amount > availableAmount) {
        setActionError(`Only ₹${Math.max(0, availableAmount).toFixed(2)} is available in ${paymentMethod}.`);
        return;
      }
    } else if (amount > savedAmount) {
      setActionError(`Only ₹${Math.max(0, savedAmount).toFixed(2)} is saved in this goal.`);
      return;
    }

    const movement = {
      id: crypto.randomUUID(),
      goalId: goal.id,
      type: activeAction.type,
      amount,
      date: actionDate,
      paymentMethod,
    };
    const saved = await onSaveData({
      goals,
      movements: [...movements, movement],
    }, movement);
    if (!saved) return;
    setActiveAction(null);
    setActionError("");
  }

  return (
    <section className="savings-goals" aria-labelledby="savings-goals-title">
      {showHeader && (
        <div className="savings-goals-header">
          <div>
            <h2 id="savings-goals-title">Savings Goals</h2>
            <p>Set a target and track the money you set aside.</p>
          </div>
        </div>
      )}

      {showCreateForm && (
        <form className="savings-goal-create" onSubmit={createGoal}>
          <input
            type="text"
            aria-label="Savings goal name"
            placeholder="Goal name (e.g. New phone)"
            value={goalName}
            onChange={(event) => setGoalName(event.target.value)}
            required
          />
          <input
            type="number"
            aria-label="Savings goal target amount"
            placeholder="Target amount"
            min="0.01"
            step="0.01"
            value={targetAmount}
            onChange={(event) => setTargetAmount(event.target.value)}
            required
          />
          <input
            type="date"
            aria-label="Savings goal target date"
            value={targetDate}
            onChange={(event) => setTargetDate(event.target.value)}
          />
          <button type="submit" className="savings-goal-create-btn" disabled={isSaving}>
            Create goal
          </button>
        </form>
      )}

      {goals.length > 0 ? (
        <div className="savings-goals-grid">
          {goals.map((goal) => {
            const savedAmount = getSavedAmount(movements, goal.id);
            const safeSavedAmount = Math.max(0, savedAmount);
            const target = Number(goal.targetAmount || 0);
            const progress =
              target > 0
                ? Math.min((safeSavedAmount / target) * 100, 100)
                : 0;
            const goalMovements = movements
              .filter((movement) => movement.goalId === goal.id)
              .slice()
              .reverse();

            return (
              <article className="savings-goal-card" key={goal.id}>
                <div className="savings-goal-card-header">
                  <div>
                    <h3>{goal.name}</h3>
                    {goal.targetDate && <p>Target date · {goal.targetDate}</p>}
                  </div>
                  <button
                    type="button"
                    className="savings-goal-delete"
                    onClick={() => startDelete(goal.id)}
                    disabled={isSaving}
                    title="Confirm with this goal's code and a math puzzle"
                    aria-label={`Delete ${goal.name} goal`}
                  >
                    Delete Goal
                  </button>
                </div>

                {deletingGoalId === goal.id && (
                  <form
                    className="savings-goal-delete-confirm"
                    onSubmit={(event) => confirmDelete(event, goal)}
                  >
                    <h4>Confirm goal deletion</h4>
                    <p>
                      Enter this goal's security code and solve the puzzle.
                      {safeSavedAmount > 0 &&
                        ` ₹${safeSavedAmount.toFixed(2)} will be returned to Cash.`}
                      {" "}Deleting also removes its history.
                    </p>
                    <label>
                      Security code
                      <input
                        type="password"
                        value={deleteSecurityCode}
                        onChange={(event) =>
                          setDeleteSecurityCode(event.target.value)
                        }
                        minLength={4}
                        autoComplete="off"
                        required
                      />
                    </label>
                    <label>
                      {deleteChallenge
                        ? `Solve: ${deleteChallenge.first} × ${deleteChallenge.second} = ?`
                        : "Math puzzle"}
                      <input
                        type="number"
                        step="1"
                        value={deleteMathAnswer}
                        onChange={(event) =>
                          setDeleteMathAnswer(event.target.value)
                        }
                        required
                      />
                    </label>
                    {safeSavedAmount > 0 && (
                      <label className="savings-goal-delete-return-date">
                        Return date
                        <input
                          type="date"
                          min={`${selectedMonth}-01`}
                          max={getLastDateOfMonth(selectedMonth)}
                          value={deleteDate}
                          onChange={(event) => setDeleteDate(event.target.value)}
                          required
                        />
                      </label>
                    )}
                    {deleteError && (
                      <p className="savings-goal-error" role="alert">
                        {deleteError}
                      </p>
                    )}
                    <div className="savings-goal-action-buttons">
                      <button
                        type="submit"
                        className="savings-goal-delete-confirm-btn"
                        disabled={isSaving}
                      >
                        {isSaving ? "Please wait..." : "Delete goal"}
                      </button>
                      <button
                        type="button"
                        className="savings-goal-cancel-btn"
                        onClick={cancelDelete}
                        disabled={isSaving}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div className="savings-goal-amounts">
                  <strong>₹{safeSavedAmount.toFixed(2)}</strong>
                  <span>of ₹{target.toFixed(2)}</span>
                </div>
                <div
                  className="savings-goal-progress"
                  role="progressbar"
                  aria-label={`${goal.name} savings progress`}
                  aria-valuemin="0"
                  aria-valuemax={target}
                  aria-valuenow={safeSavedAmount}
                >
                  <span style={{ width: `${progress}%` }} />
                </div>
                <p className="savings-goal-remaining">
                  {safeSavedAmount >= target
                    ? "Goal reached!"
                    : `₹${(target - safeSavedAmount).toFixed(2)} left to save`}
                </p>

                <div className="savings-goal-actions">
                  <button
                    type="button"
                    className="savings-goal-add-btn"
                    onClick={() => openAction(goal.id, "deposit")}
                    disabled={isSaving}
                  >
                    Add savings
                  </button>
                  <button
                    type="button"
                    className="savings-goal-withdraw-btn"
                    onClick={() => openAction(goal.id, "withdraw")}
                    disabled={savedAmount <= 0 || isSaving}
                  >
                    Withdraw
                  </button>
                </div>

                {activeAction?.goalId === goal.id && (
                  <form
                    className="savings-goal-action-form"
                    onSubmit={(event) =>
                      submitAction(event, goal, safeSavedAmount)
                    }
                  >
                    <label>
                      {activeAction.type === "deposit" ? "Move from" : "Return to"}
                      <select
                        value={paymentMethod}
                        onChange={(event) => setPaymentMethod(event.target.value)}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Bank">Bank</option>
                      </select>
                    </label>
                    <label>
                      Amount
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={actionAmount}
                        onChange={(event) => setActionAmount(event.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Date
                      <input
                        type="date"
                        min={`${selectedMonth}-01`}
                        max={getLastDateOfMonth(selectedMonth)}
                        value={actionDate}
                        onChange={(event) => setActionDate(event.target.value)}
                        required
                      />
                    </label>
                    {actionError && (
                      <p className="savings-goal-error" role="alert">
                        {actionError}
                      </p>
                    )}
                    <div className="savings-goal-action-buttons">
                      <button
                        type="submit"
                        className="savings-goal-add-btn"
                        disabled={isSaving}
                      >
                        {activeAction.type === "deposit" ? "Save amount" : "Withdraw amount"}
                      </button>
                      <button
                        type="button"
                        className="savings-goal-cancel-btn"
                        onClick={cancelAction}
                        disabled={isSaving}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {saveError && (
                  <p className="savings-goal-error" role="alert">
                    {saveError}
                  </p>
                )}

                {goalMovements.length > 0 && (
                  <details className="savings-goal-history">
                    <summary>History ({goalMovements.length})</summary>
                    <ul>
                      {goalMovements.map((movement) => (
                        <li key={movement.id}>
                          <span>
                            {movement.type === "deposit" ? "Added" : "Withdrawn"}
                            {" · "}{movement.date} · {movement.paymentMethod}
                          </span>
                          <strong>
                            {movement.type === "deposit" ? "+" : "-"}₹
                            {Number(movement.amount || 0).toFixed(2)}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="savings-goals-empty">
          No goals yet. Create one to start saving towards something.
        </p>
      )}
    </section>
  );
}
