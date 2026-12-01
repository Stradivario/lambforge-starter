import { createServer, Server } from 'node:http';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

/**
 * A stand-in for Firebase's token service, so the e2e suite can sign REAL
 * ID tokens: a key pair, its public half served as a JWKS over HTTP, and
 * `token()` to mint one. The API runs its normal verification (signature,
 * issuer, audience, expiry) - only the key source is ours
 * (`FIREBASE_JWKS_URL`, auth.config.ts).
 *
 *   const issuer = await startTokenIssuer();
 *   const api = await startApi('local', issuer.env);
 *   const token = await issuer.token('ada');
 */
export const E2E_PROJECT = 'e2e-project';

export interface TokenIssuer {
  /** Environment for `startApi`: where the keys are, which project. */
  env: Record<string, string>;
  /** A signed ID token for `uid`. `claims` override (e.g. `exp`, `aud`). */
  token(uid: string, claims?: Record<string, unknown>): Promise<string>;
  /** The `Authorization` header for `uid`. */
  bearer(uid: string): Promise<Record<string, string>>;
  stop(): Promise<void>;
}

export async function startTokenIssuer(): Promise<TokenIssuer> {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'e2e', alg: 'RS256' };
  const server: Server = createServer((_req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as { port: number };

  const token: TokenIssuer['token'] = (uid, claims = {}) =>
    new SignJWT({
      email: `${uid}@example.com`,
      email_verified: true,
      name: uid,
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'e2e' })
      .setSubject(uid)
      .setIssuer(`https://securetoken.google.com/${E2E_PROJECT}`)
      .setAudience((claims.aud as string) ?? E2E_PROJECT)
      .setIssuedAt()
      .setExpirationTime((claims.exp as number) ?? '1h')
      .sign(privateKey);

  return {
    env: {
      FIREBASE_JWKS_URL: `http://127.0.0.1:${port}/jwks`,
      FIREBASE_PROJECT_ID: E2E_PROJECT,
    },
    token,
    bearer: async (uid) => ({ authorization: `Bearer ${await token(uid)}` }),
    stop: () => new Promise((ok) => server.close(() => ok())),
  };
}
