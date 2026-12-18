import { AuthResponse, JwtPayload } from './models';

/**
 * Test-only fixtures. Never imported by application code, so nothing here
 * ships in the bundle.
 */

export const USER_PRINCIPAL: JwtPayload = {
  upn: 'hantsy',
  sub: '507f1f77bcf86cd799439011',
  email: 'hantsy@example.com',
  roles: ['USER'],
};

export const ADMIN_PRINCIPAL: JwtPayload = {
  upn: 'admin',
  sub: '507f1f77bcf86cd799439012',
  email: 'admin@example.com',
  roles: ['ADMIN'],
};

/** Builds an unsigned-but-structurally-valid JWT so AuthService can decode claims. */
export function makeToken(claims: JwtPayload): string {
  return `fake.${btoa(JSON.stringify(claims))}.signature`;
}

export function authResponse(claims: JwtPayload, nonce = '1'): AuthResponse {
  const [header, payload] = makeToken(claims).split('.');
  return {
    access_token: `${header}.${payload}.sig-${nonce}`,
    refresh_token: `refresh.${nonce}`,
  };
}
