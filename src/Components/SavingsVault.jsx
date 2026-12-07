import { useState } from "react";
import { SavingsGoalsManager } from "./SavingsGoals";
import {
  decryptSavingsVault,
  encryptSavingsVault,
  createSavingsVaultEncryption,
  generateSavingsRecoveryCode,
  replaceSavingsVaultCode,
  unlockSavingsVault,
  updateSavingsVaultData,
} from "../utils/savingsVault";

const MINIMUM_CODE_LENGTH = 4;
const LOCKED_GOAL_DELETE_CODE = import.meta.env.VITE_LOCKED_GOAL_DELETE_CODE;

export default function SavingsVault({
  vaultRecord,
  onVaultRecordChange,
  legacyGoals,
  legacyMovements,
  onLegacyMigrated,
  selectedMonth,
  getAvailableBalancesForDate,
  onAddMovement,
  onRemoveGoalMovements,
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
  const [migrationRecoveryCodes, setMigrationRecoveryCodes] = useState([]);
  const [pendingRecovery, setPendingRecovery] = useState(null);
  const [legacyCode, setLegacyCode] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [saveErrors, setSaveErrors] = useState({});
  const [recoveringGoalId, setRecoveringGoalId] = useState(null);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [recoveryOpened, setRecoveryOpened] = useState(null);
  const [newRecoveryCode, setNewRecoveryCode] = useState("");
  const [confirmRecoveryCode, setConfirmRecoveryCode] = useState("");
  const [deletingLockedGoalId, setDeletingLockedGoalId] = useState(null);
  const [lockedDeleteCode, setLockedDeleteCode] = useState("");
  const [lockedDeleteMathAnswer, setLockedDeleteMathAnswer] = useState("");
  const [lockedDeleteChallenge, setLockedDeleteChallenge] = useState(null);
  const [lockedDeleteError, setLockedDeleteError] = useState("");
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
    setMigrationRecoveryCodes([]);
    setPendingRecovery(null);
    setLegacyCode("");
    setErrorMessage("");
    setSaveErrors({});
    setRecoveringGoalId(null);
    setRecoveryCodeInput("");
    setRecoveryOpened(null);
    setNewRecoveryCode("");
    setConfirmRecoveryCode("");
    setDeletingLockedGoalId(null);
    setLockedDeleteCode("");
    setLockedDeleteMathAnswer("");
    setLockedDeleteChallenge(null);
    setLockedDeleteError("");
  }

  function openVault() {
    clearFormState();
    setShowCreateForm(storedGoals.length === 0);
    if (!vaultRecord && hasLegacyData) {
      setMigrationData({
        goals: legacyGoals,
        movements: legacyMovements,
      });
      setMigrationRecoveryCodes([]);
    }
    setIsOpen(true);
  }

  function lockVault() {
    setIsOpen(false);
    clearFormState();
  }

  function registerGoalMovements(movements) {
    movements.forEach((movement) => onAddMovement(movement));
  }

  function registerMigratedGoalMovements(data) {
    data.goals.forEach((goal) => {
      registerGoalMovements(
        data.movements.filter((movement) => movement.goalId === goal.id),
      );
    });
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
      const recoveryCode = generateSavingsRecoveryCode();
      const encrypted = await encryptSavingsVault(data, newCode, recoveryCode);
      const nextRecords = [
        ...migrationRecords,
        { id: goal.id, encrypted },
      ];
      const nextRecoveryCodes = [
        ...migrationRecoveryCodes,
        { label: goal.name, code: recoveryCode },
      ];
      const nextIndex = migrationIndex + 1;

      if (nextIndex === migrationData.goals.length) {
        setPendingRecovery({
          type: "migration",
          records: nextRecords,
          codes: nextRecoveryCodes,
        });
      } else {
        setMigrationRecords(nextRecords);
        setMigrationRecoveryCodes(nextRecoveryCodes);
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
      const recoveryCode = generateSavingsRecoveryCode();
      const encrypted = await encryptSavingsVault(data, newCode, recoveryCode);
      const nextRecords = [...storedGoals, { id: goal.id, encrypted }];
      setPendingRecovery({
        type: "create",
        records: nextRecords,
        codes: [{ label: goal.name, code: recoveryCode }],
      });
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
      const opened = await unlockSavingsVault(record.encrypted, unlockCode);
      if (
        opened.data.goals.length !== 1 ||
        opened.data.goals[0].id !== record.id
      ) {
        throw new Error("The encrypted goal data is invalid.");
      }

      if (!opened.key) {
        const recoveryCode = generateSavingsRecoveryCode();
        const upgraded = await createSavingsVaultEncryption(
          opened.data,
          unlockCode,
          recoveryCode,
        );
        const nextRecords = storedGoals.map((storedGoal) =>
          storedGoal.id === record.id
            ? { ...storedGoal, encrypted: upgraded.record }
            : storedGoal,
        );
        setPendingRecovery({
          type: "upgrade",
          records: nextRecords,
          goalId: record.id,
          data: opened.data,
          code: unlockCode,
          key: upgraded.key,
          rawKey: upgraded.rawKey,
          codes: [{ label: opened.data.goals[0].name, code: recoveryCode }],
        });
        setUnlockCode("");
        return;
      }

      registerGoalMovements(opened.data.movements);
      setUnlockedGoals((current) => ({
        ...current,
        [record.id]: {
          data: opened.data,
          code: unlockCode,
          key: opened.key,
          rawKey: opened.rawKey,
        },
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

  function confirmPendingRecovery() {
    if (!pendingRecovery) return;

    try {
      if (pendingRecovery.type === "migration" && migrationData) {
        registerMigratedGoalMovements(migrationData);
      } else if (pendingRecovery.type === "upgrade") {
        registerGoalMovements(pendingRecovery.data.movements);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Goal transactions could not be added to Recent Expenses.",
      );
      return;
    }

    onVaultRecordChange({ version: 2, goals: pendingRecovery.records });
    if (pendingRecovery.type === "create") {
      onLegacyMigrated();
      setShowCreateForm(false);
      setGoalName("");
      setTargetAmount("");
      setTargetDate("");
      setNewCode("");
      setConfirmNewCode("");
    } else if (pendingRecovery.type === "migration") {
      onLegacyMigrated();
      setMigrationData(null);
      setMigrationIndex(0);
      setMigrationRecords([]);
      setMigrationRecoveryCodes([]);
      setShowCreateForm(pendingRecovery.records.length === 0);
    } else if (pendingRecovery.type === "upgrade") {
      setUnlockedGoals((current) => ({
        ...current,
        [pendingRecovery.goalId]: {
          data: pendingRecovery.data,
          code: pendingRecovery.code,
          key: pendingRecovery.key,
          rawKey: pendingRecovery.rawKey,
        },
      }));
      setUnlockingGoalId(null);
      setUnlockCode("");
    }
    setErrorMessage("");
    setPendingRecovery(null);
  }

  function cancelPendingRecovery() {
    if (pendingRecovery?.type === "create") {
      setGoalName("");
      setTargetAmount("");
      setTargetDate("");
      setNewCode("");
      setConfirmNewCode("");
    }
    if (pendingRecovery?.type === "upgrade") {
      setUnlockingGoalId(pendingRecovery.goalId);
      setUnlockCode("");
    }
    setErrorMessage("");
    setPendingRecovery(null);
  }

  async function copyRecoveryCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      setErrorMessage("");
    } catch {
      setErrorMessage(
        "Could not copy the recovery code. Select and copy it manually.",
      );
    }
  }

  async function unlockWithRecoveryCode(event, record) {
    event.preventDefault();
    setUnlockErrors((current) => ({ ...current, [record.id]: "" }));
    setIsBusy(true);
    try {
      const opened = await unlockSavingsVault(
        record.encrypted,
        recoveryCodeInput,
        "recovery",
      );
      if (
        opened.data.goals.length !== 1 ||
        opened.data.goals[0].id !== record.id
      ) {
        throw new Error("The encrypted goal data is invalid.");
      }
      setRecoveryOpened({ ...opened, recordId: record.id });
      setRecoveryCodeInput("");
    } catch (error) {
      setUnlockErrors((current) => ({
        ...current,
        [record.id]:
          error instanceof Error
            ? error.message
            : "The goal could not be recovered.",
      }));
    } finally {
      setIsBusy(false);
    }
  }

  async function resetRecoveredGoalCode(event, record) {
    event.preventDefault();
    setUnlockErrors((current) => ({ ...current, [record.id]: "" }));
    if (newRecoveryCode.length < MINIMUM_CODE_LENGTH) {
      setUnlockErrors((current) => ({
        ...current,
        [record.id]: `Use at least ${MINIMUM_CODE_LENGTH} characters for this goal's code.`,
      }));
      return;
    }
    if (newRecoveryCode !== confirmRecoveryCode) {
      setUnlockErrors((current) => ({
        ...current,
        [record.id]: "The codes do not match.",
      }));
      return;
    }
    if (!recoveryOpened || recoveryOpened.recordId !== record.id) {
      setUnlockErrors((current) => ({
        ...current,
        [record.id]: "Verify the recovery code first.",
      }));
      return;
    }

    setIsBusy(true);
    try {
      const encrypted = await replaceSavingsVaultCode(
        record.encrypted,
        recoveryOpened.rawKey,
        newRecoveryCode,
      );
      const nextRecords = storedGoals.map((storedGoal) =>
        storedGoal.id === record.id
          ? { ...storedGoal, encrypted }
          : storedGoal,
      );
      registerGoalMovements(recoveryOpened.data.movements);
      onVaultRecordChange({ version: 2, goals: nextRecords });
      setUnlockedGoals((current) => ({
        ...current,
        [record.id]: {
          data: recoveryOpened.data,
          code: newRecoveryCode,
          key: recoveryOpened.key,
          rawKey: recoveryOpened.rawKey,
        },
      }));
      setRecoveringGoalId(null);
      setRecoveryOpened(null);
      setNewRecoveryCode("");
      setConfirmRecoveryCode("");
      setUnlockingGoalId(null);
    } catch (error) {
      setUnlockErrors((current) => ({
        ...current,
        [record.id]:
          error instanceof Error
            ? error.message
            : "The goal's code could not be reset.",
      }));
    } finally {
      setIsBusy(false);
    }
  }

  function startLockedGoalDelete(goalId) {
    const first = Math.floor(Math.random() * 8) + 2;
    const second = Math.floor(Math.random() * 8) + 2;
    setDeletingLockedGoalId(goalId);
    setLockedDeleteCode("");
    setLockedDeleteMathAnswer("");
    setLockedDeleteChallenge({ first, second, answer: first * second });
    setLockedDeleteError("");
  }

  function cancelLockedGoalDelete() {
    setDeletingLockedGoalId(null);
    setLockedDeleteCode("");
    setLockedDeleteMathAnswer("");
    setLockedDeleteChallenge(null);
    setLockedDeleteError("");
  }

  function confirmLockedGoalDelete(event, record) {
    event.preventDefault();
    setLockedDeleteError("");
    if (!LOCKED_GOAL_DELETE_CODE) {
      setLockedDeleteError(
        "Locked-goal deletion is not configured in this local app.",
      );
      return;
    }
    if (lockedDeleteCode !== LOCKED_GOAL_DELETE_CODE) {
      setLockedDeleteError("Code is wrong");
      return;
    }
    if (
      !lockedDeleteChallenge ||
      Number(lockedDeleteMathAnswer) !== lockedDeleteChallenge.answer
    ) {
      setLockedDeleteError("The math answer is incorrect. Try again.");
      return;
    }

    const nextRecords = storedGoals.filter(
      (storedGoal) => storedGoal.id !== record.id,
    );
    onVaultRecordChange({ version: 2, goals: nextRecords });
    onRemoveGoalMovements(record.id);
    setShowCreateForm(nextRecords.length === 0);
    cancelLockedGoalDelete();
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
        const storedRecord = storedGoals.find((record) => record.id === goalId);
        if (!storedRecord) {
          throw new Error("The encrypted goal record could not be found.");
        }
        const encrypted = await updateSavingsVaultData(
          storedRecord.encrypted,
          unlocked.rawKey,
          nextData,
        );
        nextRecords = storedGoals.map((record) =>
          record.id === goalId ? { ...record, encrypted } : record,
        );
      }
      onVaultRecordChange({ version: 2, goals: nextRecords });

      if (nextData.goals.length === 0) {
        onRemoveGoalMovements(goalId);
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
          [goalId]: { ...unlocked, data: nextData },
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
        <span className="savings-vault-trigger-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="8.5" />
            <circle cx="12" cy="12" r="4.5" />
            <circle cx="12" cy="12" r="1" />
          </svg>
        </span>
        <span className="savings-vault-trigger-copy">
          <strong>Savings goals</strong>
          <small>Plan and grow your savings</small>
        </span>
        <span className="savings-vault-trigger-arrow" aria-hidden="true">
          &rarr;
        </span>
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
                  Each goal has its own security code and a separate recovery
                  code. Save the recovery code to reset a forgotten security
                  code.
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

            {pendingRecovery ? (
              <section
                className="savings-vault-recovery-setup"
                aria-labelledby="savings-vault-recovery-title"
              >
                <h3 id="savings-vault-recovery-title">
                  Save your recovery code
                </h3>
                <p>
                  This code can reset the goal's security code. Keep it
                  somewhere private; it is shown only once.
                </p>
                {pendingRecovery.codes.map(({ label, code }, index) => (
                  <div
                    className="savings-vault-recovery-code"
                    key={`${index}-${label}`}
                  >
                    <span>{label}</span>
                    <code>{code}</code>
                    <button
                      type="button"
                      className="savings-goal-cancel-btn"
                      onClick={() => copyRecoveryCode(code)}
                    >
                      Copy code
                    </button>
                  </div>
                ))}
                {errorMessage && (
                  <p className="savings-vault-error" role="alert">
                    {errorMessage}
                  </p>
                )}
                <button
                  type="button"
                  className="savings-goal-create-btn"
                  onClick={confirmPendingRecovery}
                >
                  I've saved the recovery code
                </button>
                <button
                  type="button"
                  className="savings-goal-cancel-btn"
                  onClick={cancelPendingRecovery}
                >
                  Cancel
                </button>
              </section>
            ) : hasUnsupportedVault ? (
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
                      {recoveringGoalId === record.id ? (
                        <form
                          className="savings-vault-form"
                          onSubmit={(event) =>
                            recoveryOpened
                              ? resetRecoveredGoalCode(event, record)
                              : unlockWithRecoveryCode(event, record)
                          }
                        >
                          <h3>Reset Goal {index + 1} security code</h3>
                          {!recoveryOpened ? (
                            <label>
                              Enter the recovery code
                              <input
                                type="text"
                                value={recoveryCodeInput}
                                onChange={(event) =>
                                  setRecoveryCodeInput(event.target.value)
                                }
                                autoComplete="off"
                                required
                                autoFocus
                              />
                            </label>
                          ) : (
                            <>
                              <p className="savings-vault-migration-note">
                                Recovery verified. Create a new security code
                                for this goal.
                              </p>
                              <label>
                                New security code (4 or more characters)
                                <input
                                  type="password"
                                  value={newRecoveryCode}
                                  onChange={(event) =>
                                    setNewRecoveryCode(event.target.value)
                                  }
                                  minLength={MINIMUM_CODE_LENGTH}
                                  required
                                  autoFocus
                                />
                              </label>
                              <label>
                                Confirm the new security code
                                <input
                                  type="password"
                                  value={confirmRecoveryCode}
                                  onChange={(event) =>
                                    setConfirmRecoveryCode(event.target.value)
                                  }
                                  minLength={MINIMUM_CODE_LENGTH}
                                  required
                                />
                              </label>
                            </>
                          )}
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
                              {isBusy
                                ? "Please wait..."
                                : recoveryOpened
                                  ? "Reset code"
                                  : "Verify recovery code"}
                            </button>
                            <button
                              type="button"
                              className="savings-goal-cancel-btn"
                              onClick={() => {
                                setRecoveringGoalId(null);
                                setRecoveryCodeInput("");
                                setRecoveryOpened(null);
                                setNewRecoveryCode("");
                                setConfirmRecoveryCode("");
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
                      ) : unlockingGoalId === record.id ? (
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
                          <button
                            type="button"
                            className="savings-vault-forgot-code"
                            onClick={() => {
                              setRecoveringGoalId(record.id);
                              setRecoveryCodeInput("");
                              setRecoveryOpened(null);
                              setNewRecoveryCode("");
                              setConfirmRecoveryCode("");
                              setUnlockErrors((current) => {
                                const next = { ...current };
                                delete next[record.id];
                                return next;
                              });
                            }}
                          >
                            Forgot security code?
                          </button>
                        </form>
                      ) : (
                        <div className="savings-vault-locked-actions">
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
                          {LOCKED_GOAL_DELETE_CODE && (
                            <button
                              type="button"
                              className="savings-vault-locked-delete-btn"
                              onClick={() => startLockedGoalDelete(record.id)}
                            >
                              Delete Goal
                            </button>
                          )}
                        </div>
                      )}
                      {deletingLockedGoalId === record.id && (
                        <form
                          className="savings-vault-form savings-vault-locked-delete-form"
                          onSubmit={(event) =>
                            confirmLockedGoalDelete(event, record)
                          }
                        >
                          <h3>Delete locked Goal {index + 1}?</h3>
                          <p className="savings-vault-delete-warning">
                            This permanently deletes the goal and its history.
                            Because it is locked, its saved balance cannot be
                            recovered or returned to Cash.
                          </p>
                          <label>
                            Deletion code
                            <input
                              type="password"
                              value={lockedDeleteCode}
                              onChange={(event) =>
                                setLockedDeleteCode(event.target.value)
                              }
                              required
                              autoFocus
                            />
                          </label>
                          <label>
                            {lockedDeleteChallenge
                              ? `Solve: ${lockedDeleteChallenge.first} × ${lockedDeleteChallenge.second} = ?`
                              : "Math puzzle"}
                            <input
                              type="number"
                              step="1"
                              value={lockedDeleteMathAnswer}
                              onChange={(event) =>
                                setLockedDeleteMathAnswer(event.target.value)
                              }
                              required
                            />
                          </label>
                          {lockedDeleteError && (
                            <p className="savings-vault-error" role="alert">
                              {lockedDeleteError}
                            </p>
                          )}
                          <div className="savings-goal-action-buttons">
                            <button
                              type="submit"
                              className="savings-goal-delete-confirm-btn"
                            >
                              Permanently delete
                            </button>
                            <button
                              type="button"
                              className="savings-goal-cancel-btn"
                              onClick={cancelLockedGoalDelete}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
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
