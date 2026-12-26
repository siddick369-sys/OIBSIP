import crypto from 'crypto';
import { SignJWT, jwtVerify, importPKCS8, importSPKI } from 'jose';
import type { AppConfig } from '../../../config/env';

export interface AccessTokenPayload {
  sub: string; // User ID
  sid: string; // Session ID
  sv: number; // Security version
  typ: 'access';
  jti: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export interface JwtKeyPair {
  privateKey: Awaited<ReturnType<typeof importPKCS8>>;
  publicKey: Awaited<ReturnType<typeof importSPKI>>;
}

let cachedDevKeys: Promise<JwtKeyPair> | null = null;

function normalizePem(pem: string): string {
  return pem.replace(/\\n/g, '\n').trim();
}

export async function loadJwtKeys(config: AppConfig): Promise<JwtKeyPair> {
  if (config.JWT_PRIVATE_KEY && config.JWT_PUBLIC_KEY) {
    const privateKey = await importPKCS8(normalizePem(config.JWT_PRIVATE_KEY), 'EdDSA');
    const publicKey = await importSPKI(normalizePem(config.JWT_PUBLIC_KEY), 'EdDSA');
    return { privateKey, publicKey };
  }

  if (config.NODE_ENV === 'production') {
    throw new Error('JWT_PRIVATE_KEY and JWT_PUBLIC_KEY are required in production.');
  }

  if (!cachedDevKeys) {
    cachedDevKeys = (async () => {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
      const pkcs8 = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
      const spki = publicKey.export({ type: 'spki', format: 'pem' }).toString();
      return {
        privateKey: await importPKCS8(pkcs8, 'EdDSA'),
        publicKey: await importSPKI(spki, 'EdDSA'),
      };
    })();
  }
  return cachedDevKeys;
}

export async function signAccessToken(
  params: { userId: string; sessionId: string; securityVersion: number },
  keys: JwtKeyPair,
  config: AppConfig,
): Promise<{ token: string; jti: string; expiresInSeconds: number }> {
  const jti = crypto.randomUUID();
  const expiresInSeconds = Math.min(config.ACCESS_TOKEN_TTL_SECONDS, 600);
  const now = Math.floor(Date.now() / 1000);

  const token = await new SignJWT({
    sid: params.sessionId,
    sv: params.securityVersion,
    typ: 'access',
  })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
    .setSubject(params.userId)
    .setIssuer(config.JWT_ISSUER)
    .setAudience(config.JWT_AUDIENCE)
    .setJti(jti)
    .setIssuedAt(now)
    .setExpirationTime(now + expiresInSeconds)
    .sign(keys.privateKey);

  return { token, jti, expiresInSeconds };
}

export async function verifyAccessToken(
  token: string,
  keys: JwtKeyPair,
  config: AppConfig,
): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, keys.publicKey, {
    algorithms: ['EdDSA'],
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
    clockTolerance: 0,
  });

  if (
    payload.typ !== 'access' ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.sid !== 'string' ||
    payload.sid.length === 0 ||
    typeof payload.jti !== 'string' ||
    payload.jti.length === 0 ||
    typeof payload.sv !== 'number' ||
    !Number.isInteger(payload.sv) ||
    payload.sv < 1 ||
    typeof payload.iat !== 'number' ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('Invalid access token claims');
  }

  return payload as unknown as AccessTokenPayload;
}
