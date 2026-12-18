import type { Role } from '../../../prisma/generated/prisma/client.js';

export interface JwtPayload {
  readonly upn: string;
  readonly sub: string;
  readonly email: string;
  readonly roles: Role[];
}
