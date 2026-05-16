const HASH_ALGORITHM = 'SHA-256';
const PBKDF2_ITERATIONS = 120000;
const KEY_LENGTH = 256;

const bytesToBase64 = (bytes) => {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
};

const base64ToBytes = (value) => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const getKeyMaterial = (password) =>
  crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

export const hashPassword = async (password, salt = null) => {
  const saltBytes = salt ? base64ToBytes(salt) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await getKeyMaterial(password);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: HASH_ALGORITHM,
    },
    keyMaterial,
    KEY_LENGTH
  );

  return {
    passwordHash: bytesToBase64(new Uint8Array(bits)),
    passwordSalt: bytesToBase64(saltBytes),
    passwordAlgorithm: `PBKDF2-${HASH_ALGORITHM}`,
    passwordIterations: PBKDF2_ITERATIONS,
  };
};

export const verifyPassword = async (password, userRecord) => {
  if (!userRecord?.passwordHash || !userRecord?.passwordSalt) return false;
  const result = await hashPassword(password, userRecord.passwordSalt);
  return result.passwordHash === userRecord.passwordHash;
};

export const isStrongPassword = (password) =>
  typeof password === 'string' && password.length >= 8;

export const buildSession = (user) => ({
  user,
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
});

export const isSessionValid = (session) =>
  Boolean(session?.user && session?.expiresAt && new Date(session.expiresAt) > new Date());
