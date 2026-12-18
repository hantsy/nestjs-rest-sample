import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';

// RFC 9562 shape: 8-4-4-4-12 hex digits, any version/variant. Prisma generates
// v4 UUIDs for the `uuid()` default; the check stays version-agnostic so
// migration-generated ids keep working.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ParseUuidPipe implements PipeTransform<string, string> {
  /**
   * Prisma analogue of ../server's ParseObjectIdPipe: returns the input
   * unchanged when it is a well-formed UUID.
   * @throws {BadRequestException} With INVALID_UUID_ID when validation fails.
   */
  transform(value: string, _metadata: ArgumentMetadata): string {
    if (!UUID_PATTERN.test(value)) {
      throw new BadRequestException(`${value} is not a valid uuid`, {
        errorCode: 'INVALID_UUID_ID',
      });
    }
    return value;
  }
}
