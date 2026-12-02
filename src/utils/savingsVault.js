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

async function deriveEncryptionKey(code, salt) {
  if (!globalThis.crypto?.subtle) {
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

export async function encryptSavingsVault(data, code) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Secure encryption is not available in this browser.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveEncryptionKey(code, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(data)),
  );

  return {
    version: 1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptSavingsVault(record, code) {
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
