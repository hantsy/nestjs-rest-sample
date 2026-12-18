import type { Role } from '../../../prisma/generated/prisma/client.js';

export interface UserPrincipal {
  readonly username: string;
  readonly id: string;
  readonly email: string;
  readonly roles: Role[];
}
