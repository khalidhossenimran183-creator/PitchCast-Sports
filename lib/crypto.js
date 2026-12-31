import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit recommended nonce for GCM
const AUTH_TAG_LENGTH = 16;
const FORMAT_VERSION = 'v1';

/**
 * Reads and validates the 64-hex-character (32-byte) AES-256-GCM master key
 * from process.env.BYOK_SECRET_KEY.
 * @returns {Buffer}
 */
function getSecretKey() {
  const raw = (process.env.BYOK_SECRET_KEY || '').trim();
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new Error(
      'BYOK_SECRET_KEY is missing or invalid. Set a 64-character hex string (32 random bytes) in server environment variables.'
    );
  }
  return Buffer.from(raw, 'hex');
}

/**
 * Encrypts a plaintext secret using AES-256-GCM with a random 96-bit IV.
 * Output format: v1:<ivHex>:<authTagHex>:<ciphertextHex>
 * @param {string} plainText
 * @returns {string}
 */
export function encryptSecret(plainText) {
  if (typeof plainText !== 'string' || plainText.length === 0) {
    throw new Error('Cannot encrypt an empty secret.');
  }
  const key = getSecretKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${FORMAT_VERSION}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a value previously encrypted with encryptSecret().
 * Fails closed if the payload format, key, or GCM auth tag is invalid.
 * @param {string} payload
 * @returns {string}
 */
export function decryptSecret(payload) {
  if (typeof payload !== 'string' || !payload) {
    throw new Error('Encrypted secret payload is missing.');
  }
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) {
    throw new Error('Unsupported encrypted secret format.');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  if (!/^[0-9a-fA-F]+$/.test(ivHex) || !/^[0-9a-fA-F]+$/.test(tagHex) || !/^[0-9a-fA-F]+$/.test(dataHex)) {
    throw new Error('Malformed encrypted secret encoding.');
  }

  const key = getSecretKey();
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const ciphertext = Buffer.from(dataHex, 'hex');

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error('Invalid IV or authentication tag length.');
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Masks a TURN Token ID for safe display in the browser UI.
 * @param {string} tokenId
 * @returns {string}
 */
export function maskTokenId(tokenId) {
  const clean = typeof tokenId === 'string' ? tokenId.trim() : '';
  if (!clean) return '';
  if (clean.length <= 8) {
    return `${clean.slice(0, 2)}••••${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}
