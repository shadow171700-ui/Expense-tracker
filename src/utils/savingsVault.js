const ENCRYPTION_ITERATIONS = 310_000;

export class IncorrectVaultCodeError extends Error {
  constructor() {
    super("The code is incorrect. Please try again.");
    this.name = "IncorrectVaultCodeError";
  }
}

function bytesToBase64(bytes) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function normalizeRecoveryCode(code) {
  return code.replace(/[\s-]/g, "").toLowerCase();
}

function hasSecureCrypto() {
  return Boolean(globalThis.crypto?.subtle);
}

async function deriveEncryptionKey(code, salt) {
  if (!hasSecureCrypto()) {
    throw new Error("Secure encryption is not available in this browser.");
  }

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(code),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: ENCRYPTION_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function wrapEncryptionKey(rawKey, code) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrappingKey = await deriveEncryptionKey(code, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    wrappingKey,
    rawKey,
  );

  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

async function unwrapEncryptionKey(record, code) {
  if (
    !record ||
    typeof record.salt !== "string" ||
    typeof record.iv !== "string" ||
    typeof record.ciphertext !== "string"
  ) {
    throw new Error("The encrypted goal key is invalid.");
  }

  const salt = base64ToBytes(record.salt);
  const iv = base64ToBytes(record.iv);
  const ciphertext = base64ToBytes(record.ciphertext);
  const wrappingKey = await deriveEncryptionKey(code, salt);

  try {
    return new Uint8Array(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv }, wrappingKey, ciphertext),
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "OperationError") {
      throw new IncorrectVaultCodeError();
    }
    throw error;
  }
}

async function importDataKey(rawKey) {
  return crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encryptPayload(data, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(data)),
  );

  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

async function decryptPayload(record, key) {
  if (
    !record ||
    typeof record.iv !== "string" ||
    typeof record.ciphertext !== "string"
  ) {
    throw new Error("The encrypted goal data is invalid.");
  }

  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(record.iv) },
    key,
    base64ToBytes(record.ciphertext),
  );
  const data = JSON.parse(new TextDecoder().decode(plaintext));
  if (!Array.isArray(data.goals) || !Array.isArray(data.movements)) {
    throw new Error("The encrypted goal data has an invalid format.");
  }
  return data;
}

export function generateSavingsRecoveryCode() {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure recovery codes are not available in this browser.");
  }

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hexadecimal = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return hexadecimal.match(/.{1,4}/g).join("-").toUpperCase();
}

export async function createSavingsVaultEncryption(data, code, recoveryCode) {
  if (!hasSecureCrypto()) {
    throw new Error("Secure encryption is not available in this browser.");
  }
  if (!recoveryCode) {
    throw new Error("A recovery code is required to encrypt this goal.");
  }

  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const key = await importDataKey(rawKey);
  const [primaryKey, recoveryKey, payload] = await Promise.all([
    wrapEncryptionKey(rawKey, code),
    wrapEncryptionKey(rawKey, normalizeRecoveryCode(recoveryCode)),
    encryptPayload(data, key),
  ]);

  return {
    record: {
      version: 2,
      primaryKey,
      recoveryKey,
      payload,
    },
    key,
    rawKey,
  };
}

export async function encryptSavingsVault(data, code, recoveryCode) {
  const { record } = await createSavingsVaultEncryption(
    data,
    code,
    recoveryCode,
  );
  return record;
}

export async function decryptSavingsVault(record, code) {
  if (record?.version === 2) {
    const unlocked = await unlockSavingsVault(record, code);
    return unlocked.data;
  }

  if (
    !record ||
    record.version !== 1 ||
    typeof record.salt !== "string" ||
    typeof record.iv !== "string" ||
    typeof record.ciphertext !== "string"
  ) {
    throw new Error("The encrypted goal data is invalid.");
  }

  const salt = base64ToBytes(record.salt);
  const iv = base64ToBytes(record.iv);
  const ciphertext = base64ToBytes(record.ciphertext);
  const key = await deriveEncryptionKey(code, salt);
  let plaintext;

  try {
    plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext,
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "OperationError") {
      throw new IncorrectVaultCodeError();
    }
    throw error;
  }

  const data = JSON.parse(new TextDecoder().decode(plaintext));
  if (!Array.isArray(data.goals) || !Array.isArray(data.movements)) {
    throw new Error("The encrypted goal data has an invalid format.");
  }
  return data;
}

export async function unlockSavingsVault(record, code, keyType = "primary") {
  if (record?.version === 1) {
    if (keyType === "recovery") {
      throw new Error(
        "Recovery is not set up for this goal yet. Unlock it with its current security code to set one up.",
      );
    }
    return {
      data: await decryptSavingsVault(record, code),
      key: null,
      rawKey: null,
    };
  }
  if (record?.version !== 2 || !["primary", "recovery"].includes(keyType)) {
    throw new Error("The encrypted goal data is invalid.");
  }

  const passcode =
    keyType === "recovery" ? normalizeRecoveryCode(code) : code;
  const wrappedKey = keyType === "recovery" ? record.recoveryKey : record.primaryKey;
  const rawKey = await unwrapEncryptionKey(wrappedKey, passcode);
  const key = await importDataKey(rawKey);

  return {
    data: await decryptPayload(record.payload, key),
    key,
    rawKey,
  };
}

export async function updateSavingsVaultData(record, rawKey, data) {
  if (record?.version !== 2 || !rawKey) {
    throw new Error("The encrypted goal key is unavailable.");
  }
  const key = await importDataKey(rawKey);
  const payload = await encryptPayload(data, key);
  return { ...record, payload };
}

export async function replaceSavingsVaultCode(record, rawKey, code) {
  if (record?.version !== 2 || !rawKey) {
    throw new Error("The encrypted goal key is unavailable.");
  }
  const primaryKey = await wrapEncryptionKey(rawKey, code);
  return { ...record, primaryKey };
}
