import { useState } from "react";
import { SavingsGoalsManager } from "./SavingsGoals";
import {
  decryptSavingsVault,
  encryptSavingsVault,
} from "../utils/savingsVault";

const MINIMUM_CODE_LENGTH = 4;

export default function SavingsVault({
  vaultRecord,
  onVaultRecordChange,
  legacyGoals,
  legacyMovements,
  onLegacyMigrated,
  selectedMonth,
  getAvailableBalancesForDate,
  onAddMovement,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [unlockedGoals, setUnlockedGoals] = useState({});
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [goalName, setGoalName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [newCode, setNewCode] = useState("");
  const [confirmNewCode, setConfirmNewCode] = useState("");
  const [unlockingGoalId, setUnlockingGoalId] = useState(null);
  const [unlockCode, setUnlockCode] = useState("");
  const [unlockErrors, setUnlockErrors] = useState({});
  const [migrationData, setMigrationData] = useState(null);
  const [migrationIndex, setMigrationIndex] = useState(0);
  const [migrationRecords, setMigrationRecords] = useState([]);
  const [legacyCode, setLegacyCode] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [saveErrors, setSaveErrors] = useState({});
  const [isBusy, setIsBusy] = useState(false);

  const storedGoals =
    vaultRecord?.version === 2 && Array.isArray(vaultRecord.goals)
      ? vaultRecord.goals
      : [];
  const hasLegacyData =
    legacyGoals.length > 0 || legacyMovements.length > 0;
  const isLegacyVault = vaultRecord?.version === 1;
  const hasUnsupportedVault = Boolean(
    vaultRecord && vaultRecord.version !== 1 && vaultRecord.version !== 2,
  );

  function clearFormState() {
    setUnlockedGoals({});
    setShowCreateForm(false);
    setGoalName("");
    setTargetAmount("");
    setTargetDate("");
    setNewCode("");
    setConfirmNewCode("");
    setUnlockingGoalId(null);
    setUnlockCode("");
    setUnlockErrors({});
    setMigrationData(null);
    setMigrationIndex(0);
    setMigrationRecords([]);
    setLegacyCode("");
    setErrorMessage("");
    setSaveErrors({});
  }

  function openVault() {
    clearFormState();
    setShowCreateForm(storedGoals.length === 0);
    if (!vaultRecord && hasLegacyData) {
      setMigrationData({
        goals: legacyGoals,
        movements: legacyMovements,
      });
    }
    setIsOpen(true);
  }

  function lockVault() {
    setIsOpen(false);
    clearFormState();
  }

  async function unlockLegacyVault(event) {
    event.preventDefault();
    setErrorMessage("");
    setIsBusy(true);
    try {
      const data = await decryptSavingsVault(vaultRecord, legacyCode);
      if (data.goals.length === 0) {
        onVaultRecordChange({ version: 2, goals: [] });
        onLegacyMigrated();
      } else {
        setMigrationData(data);
        setMigrationIndex(0);
        setMigrationRecords([]);
        setLegacyCode("");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The saved goals could not be opened.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function migrateGoal(event) {
    event.preventDefault();
    setErrorMessage("");
    if (newCode.length < MINIMUM_CODE_LENGTH) {
      setErrorMessage(
        `Use at least ${MINIMUM_CODE_LENGTH} characters for this goal's code.`,
      );
      return;
    }
    if (newCode !== confirmNewCode) {
      setErrorMessage("The codes do not match.");
      return;
    }

    const goal = migrationData.goals[migrationIndex];
    if (!goal) {
      setErrorMessage("The goal to migrate could not be found.");
      return;
    }

    setIsBusy(true);
    try {
      const data = {
        goals: [goal],
        movements: migrationData.movements.filter(
          (movement) => movement.goalId === goal.id,
        ),
      };
      const encrypted = await encryptSavingsVault(data, newCode);
      const nextRecords = [
        ...migrationRecords,
        { id: goal.id, encrypted },
      ];
      const nextIndex = migrationIndex + 1;

      if (nextIndex === migrationData.goals.length) {
        onVaultRecordChange({ version: 2, goals: nextRecords });
        onLegacyMigrated();
        setMigrationData(null);
        setMigrationIndex(0);
        setMigrationRecords([]);
        setShowCreateForm(nextRecords.length === 0);
      } else {
        setMigrationRecords(nextRecords);
        setMigrationIndex(nextIndex);
      }
      setNewCode("");
      setConfirmNewCode("");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The goal could not be encrypted.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function createGoal(event) {
    event.preventDefault();
    setErrorMessage("");
    const target = Number(targetAmount);
    if (!goalName.trim() || !Number.isFinite(target) || target <= 0 || !targetDate) {
      setErrorMessage("Enter the goal name, a valid amount, and a date.");
      return;
    }
    if (newCode.length < MINIMUM_CODE_LENGTH) {
      setErrorMessage(
        `Use at least ${MINIMUM_CODE_LENGTH} characters for this goal's code.`,
      );
      return;
    }
    if (newCode !== confirmNewCode) {
      setErrorMessage("The codes do not match.");
      return;
    }

    const goal = {
      id: crypto.randomUUID(),
      name: goalName.trim(),
      targetAmount: target,
      targetDate,
    };
    const data = { goals: [goal], movements: [] };

    setIsBusy(true);
    try {
      const encrypted = await encryptSavingsVault(data, newCode);
      const nextRecords = [...storedGoals, { id: goal.id, encrypted }];
      onVaultRecordChange({ version: 2, goals: nextRecords });
      onLegacyMigrated();
      setShowCreateForm(false);
      setGoalName("");
      setTargetAmount("");
      setTargetDate("");
      setNewCode("");
      setConfirmNewCode("");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The goal could not be encrypted.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function unlockGoal(event, record) {
    event.preventDefault();
    setUnlockErrors((current) => ({ ...current, [record.id]: "" }));
    setIsBusy(true);
    try {
      const opened = await decryptSavingsVault(record.encrypted, unlockCode);
      if (
        opened.goals.length !== 1 ||
        opened.goals[0].id !== record.id
      ) {
        throw new Error("The encrypted goal data is invalid.");
      }
      setUnlockedGoals((current) => ({
        ...current,
        [record.id]: { data: opened, code: unlockCode },
      }));
      setUnlockingGoalId(null);
      setUnlockCode("");
    } catch (error) {
      setUnlockErrors((current) => ({
        ...current,
        [record.id]:
          error instanceof Error
            ? error.message
            : "The goal could not be opened.",
      }));
    } finally {
      setIsBusy(false);
    }
  }

  async function saveGoalData(goalId, nextData, movement) {
    setSaveErrors((current) => ({ ...current, [goalId]: "" }));
    const unlocked = unlockedGoals[goalId];
    if (!unlocked) {
      setSaveErrors((current) => ({
        ...current,
        [goalId]: "Unlock this goal before changing it.",
      }));
      return false;
    }

    setIsBusy(true);
    try {
      let nextRecords;
      if (nextData.goals.length === 0) {
        nextRecords = storedGoals.filter((record) => record.id !== goalId);
      } else {
        const encrypted = await encryptSavingsVault(nextData, unlocked.code);
        nextRecords = storedGoals.map((record) =>
          record.id === goalId ? { ...record, encrypted } : record,
        );
      }
      onVaultRecordChange({ version: 2, goals: nextRecords });

      if (nextData.goals.length === 0) {
        setShowCreateForm(nextRecords.length === 0);
        setUnlockedGoals((current) => {
          const next = { ...current };
          delete next[goalId];
          return next;
        });
        setSaveErrors((current) => {
          const next = { ...current };
          delete next[goalId];
          return next;
        });
      } else {
        setUnlockedGoals((current) => ({
          ...current,
          [goalId]: { data: nextData, code: unlocked.code },
        }));
      }
      if (movement) onAddMovement(movement);
      return true;
    } catch (error) {
      setSaveErrors((current) => ({
        ...current,
        [goalId]:
          error instanceof Error
            ? error.message
            : "The goal could not be saved.",
      }));
      return false;
    } finally {
      setIsBusy(false);
    }
  }

  const migratingGoal =
    migrationData?.goals[migrationIndex] || null;

  return (
    <>
      <button
        type="button"
        className="savings-vault-trigger"
        onClick={openVault}
        aria-haspopup="dialog"
      >
        GOAL
      </button>

      {isOpen && (
        <div className="travel-modal-backdrop" onClick={lockVault}>
          <section
            className="travel-modal savings-vault-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="savings-vault-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") lockVault();
            }}
            tabIndex="-1"
          >
            <div className="travel-modal-header">
              <div>
                <h2 id="savings-vault-title">Savings Goals</h2>
                <p>
                  Each goal has its own code. Codes are not stored. A forgotten
                  code cannot be recovered.
                </p>
              </div>
              <button
                type="button"
                className="travel-modal-close"
                aria-label="Lock and close savings goals"
                onClick={lockVault}
              >
                ×
              </button>
            </div>

            {hasUnsupportedVault ? (
              <p className="savings-vault-error" role="alert">
                The saved goal data has an unsupported format.
              </p>
            ) : isLegacyVault && !migrationData ? (
              <form
                className="savings-vault-form"
                onSubmit={unlockLegacyVault}
              >
                <label>
                  Enter the previous shared code to migrate your goals
                  <input
                    type="password"
                    value={legacyCode}
                    onChange={(event) => setLegacyCode(event.target.value)}
                    required
                    autoFocus
                  />
                </label>
                {errorMessage && (
                  <p className="savings-vault-error" role="alert">
                    {errorMessage}
                  </p>
                )}
                <button
                  type="submit"
                  className="savings-goal-create-btn"
                  disabled={isBusy}
                >
                  {isBusy ? "Please wait..." : "Continue"}
                </button>
              </form>
            ) : migratingGoal ? (
              <form className="savings-vault-form" onSubmit={migrateGoal}>
                <p className="savings-vault-migration-note">
                  Set a separate code for goal {migrationIndex + 1} of{" "}
                  {migrationData.goals.length}: {migratingGoal.name}
                </p>
                <label>
                  Create this goal's code
                  <input
                    type="password"
                    value={newCode}
                    onChange={(event) => setNewCode(event.target.value)}
                    minLength={MINIMUM_CODE_LENGTH}
                    required
                    autoFocus
                  />
                </label>
                <label>
                  Confirm this goal's code
                  <input
                    type="password"
                    value={confirmNewCode}
                    onChange={(event) =>
                      setConfirmNewCode(event.target.value)
                    }
                    minLength={MINIMUM_CODE_LENGTH}
                    required
                  />
                </label>
                {errorMessage && (
                  <p className="savings-vault-error" role="alert">
                    {errorMessage}
                  </p>
                )}
                <button
                  type="submit"
                  className="savings-goal-create-btn"
                  disabled={isBusy}
                >
                  {isBusy
                    ? "Please wait..."
                    : migrationIndex + 1 === migrationData.goals.length
                      ? "Finish"
                      : "Save code and continue"}
                </button>
              </form>
            ) : (
              <>
                {storedGoals.map((record, index) => {
                  const unlocked = unlockedGoals[record.id];
                  if (unlocked) {
                    return (
                      <div className="savings-vault-goal" key={record.id}>
                        <button
                          type="button"
                          className="savings-goal-cancel-btn"
                          onClick={() =>
                            setUnlockedGoals((current) => {
                              const next = { ...current };
                              delete next[record.id];
                              return next;
                            })
                          }
                        >
                          Lock goal
                        </button>
                        <SavingsGoalsManager
                          goals={unlocked.data.goals}
                          movements={unlocked.data.movements}
                          selectedMonth={selectedMonth}
                          getAvailableBalancesForDate={
                            getAvailableBalancesForDate
                          }
                          goalSecurityCode={unlocked.code}
                          onSaveData={(data, movement) =>
                            saveGoalData(record.id, data, movement)
                          }
                          isSaving={isBusy}
                          saveError={saveErrors[record.id]}
                          showHeader={false}
                          showCreateForm={false}
                        />
                      </div>
                    );
                  }

                  return (
                    <article
                      className="savings-vault-locked-goal"
                      key={record.id}
                    >
                      {unlockingGoalId === record.id ? (
                        <form
                          className="savings-vault-form"
                          onSubmit={(event) => unlockGoal(event, record)}
                        >
                          <h3>Goal {index + 1}</h3>
                          <label>
                            Enter Goal {index + 1}'s security code
                            <input
                              type="password"
                              value={unlockCode}
                              onChange={(event) =>
                                setUnlockCode(event.target.value)
                              }
                              required
                              autoFocus
                            />
                          </label>
                          {unlockErrors[record.id] && (
                            <p className="savings-vault-error" role="alert">
                              {unlockErrors[record.id]}
                            </p>
                          )}
                          <div className="savings-goal-action-buttons">
                            <button
                              type="submit"
                              className="savings-goal-create-btn"
                              disabled={isBusy}
                            >
                              {isBusy ? "Please wait..." : "Unlock"}
                            </button>
                            <button
                              type="button"
                              className="savings-goal-cancel-btn"
                              onClick={() => {
                                setUnlockingGoalId(null);
                                setUnlockCode("");
                                setUnlockErrors((current) => {
                                  const next = { ...current };
                                  delete next[record.id];
                                  return next;
                                });
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="savings-goal-add-btn"
                          aria-label={`Open Goal ${index + 1}`}
                          onClick={() => {
                            setUnlockingGoalId(record.id);
                            setUnlockCode("");
                            setUnlockErrors((current) => {
                              const next = { ...current };
                              delete next[record.id];
                              return next;
                            });
                          }}
                        >
                          <span className="savings-vault-goal-index">
                            Goal {index + 1}
                          </span>
                          <span className="savings-vault-goal-hint">
                            Open with your security code
                          </span>
                          <span
                            className="savings-vault-goal-arrow"
                            aria-hidden="true"
                          >
                            &rarr;
                          </span>
                        </button>
                      )}
                    </article>
                  );
                })}

                {storedGoals.length > 0 && !showCreateForm && (
                  <button
                    type="button"
                    className="savings-goal-create-btn savings-vault-new-goal-btn"
                    onClick={() => {
                      setErrorMessage("");
                      setShowCreateForm(true);
                    }}
                  >
                    Create new goal
                  </button>
                )}

                {showCreateForm && (
                  <form className="savings-vault-form" onSubmit={createGoal}>
                    <h3>
                      {storedGoals.length ? "Create a new goal" : "Create a goal"}
                    </h3>
                    <label>
                      Goal name
                      <input
                        type="text"
                        value={goalName}
                        onChange={(event) => setGoalName(event.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Goal amount
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={targetAmount}
                        onChange={(event) => setTargetAmount(event.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Goal date
                      <input
                        type="date"
                        value={targetDate}
                        onChange={(event) => setTargetDate(event.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Create this goal's code (4 or more characters)
                      <input
                        type="password"
                        value={newCode}
                        onChange={(event) => setNewCode(event.target.value)}
                        minLength={MINIMUM_CODE_LENGTH}
                        required
                      />
                    </label>
                    <label>
                      Confirm this goal's code
                      <input
                        type="password"
                        value={confirmNewCode}
                        onChange={(event) =>
                          setConfirmNewCode(event.target.value)
                        }
                        minLength={MINIMUM_CODE_LENGTH}
                        required
                      />
                    </label>
                    {errorMessage && (
                      <p className="savings-vault-error" role="alert">
                        {errorMessage}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="savings-goal-create-btn"
                      disabled={isBusy}
                    >
                      {isBusy
                        ? "Please wait..."
                        : storedGoals.length
                          ? "Create goal"
                          : "OK"}
                    </button>
                    {storedGoals.length > 0 && (
                      <button
                        type="button"
                        className="savings-goal-cancel-btn"
                        onClick={() => {
                          setShowCreateForm(false);
                          setGoalName("");
                          setTargetAmount("");
                          setTargetDate("");
                          setNewCode("");
                          setConfirmNewCode("");
                          setErrorMessage("");
                        }}
                        disabled={isBusy}
                      >
                        Cancel
                      </button>
                    )}
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
