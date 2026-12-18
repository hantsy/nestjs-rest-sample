import { SetMetadata } from '@nestjs/common';
import { HAS_ROLES_KEY } from '../auth.constants';
import type { Role } from '../../../prisma/generated/prisma/client.js';

export const HasRoles = (...args: Role[]) => SetMetadata(HAS_ROLES_KEY, args);
