import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { ParseUuidPipe } from './parse-uuid.pipe';

describe('ParseUuidPipe', () => {
  let pipe: ParseUuidPipe;

  beforeEach(() => {
    pipe = new ParseUuidPipe();
  });

  it('should be defined', () => {
    expect(pipe).toBeDefined();
  });

  it('returns the value unchanged when it is a valid UUID', () => {
    const validId = randomUUID();
    expect(pipe.transform(validId, {} as never)).toEqual(validId);
  });

  it('throws BadRequestException when the value is not a UUID', () => {
    expect(() => pipe.transform('anerror', {} as never)).toThrow(
      BadRequestException,
    );
  });

  it('mentions the offending value in the error message', () => {
    expect(() => pipe.transform('not-a-uuid', {} as never)).toThrow(
      'not-a-uuid is not a valid uuid',
    );
  });
});
