export const APP_BACKUP_FORMAT = "expense-tracker-backup";

export const APP_STORAGE_KEYS = [
  "expense",
  "savingsGoals",
  "goalMovements",
  "goalBalanceIndex",
  "savingsGoalsVault",
  "monthBalance",
  "theme",
];

export function createAppBackup(storage = globalThis.localStorage) {
  return {
    format: APP_BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    storage: Object.fromEntries(
      APP_STORAGE_KEYS.map((key) => [key, storage.getItem(key)]),
    ),
  };
}

function parseStoredValue(key, value) {
  if (value === null) return null;
  if (key === "theme" && (value === "dark" || value === "light")) {
    return value;
  }
  return JSON.parse(value);
}

export function parseAppBackup(contents) {
  const backup = JSON.parse(contents);
  if (
    !backup ||
    backup.format !== APP_BACKUP_FORMAT ||
    backup.version !== 1 ||
    !backup.storage ||
    typeof backup.storage !== "object" ||
    Array.isArray(backup.storage)
  ) {
    throw new Error("This is not a supported expense tracker backup.");
  }

  const restoredStorage = {};
  for (const key of APP_STORAGE_KEYS) {
    if (!Object.hasOwn(backup.storage, key)) {
      throw new Error("The backup is missing required app data.");
    }

    const value = backup.storage[key];
    if (value !== null && typeof value !== "string") {
      throw new Error("The backup contains invalid stored data.");
    }
    const parsedValue = parseStoredValue(key, value);

    if (key === "expense" && !Array.isArray(parsedValue)) {
      throw new Error("The backup contains invalid transaction data.");
    }
    if (
      (key === "savingsGoals" || key === "goalMovements") &&
      parsedValue !== null &&
      !Array.isArray(parsedValue)
    ) {
      throw new Error("The backup contains invalid savings data.");
    }
    if (
      key === "savingsGoalsVault" &&
      parsedValue !== null &&
      (typeof parsedValue !== "object" || Array.isArray(parsedValue))
    ) {
      throw new Error("The backup contains invalid encrypted goal data.");
    }
    restoredStorage[key] = value;
  }

  return restoredStorage;
}
