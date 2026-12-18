import { Inject, Injectable } from '@nestjs/common';
// `import type` is required here: under isolatedModules + emitDecoratorMetadata,
// a type used in a decorated signature must not be a value import. DI resolves
// the parameter via the @Inject token, so the emitted metadata (Object) is unused.
import type { ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import jwtConfig from '../../config/jwt.config';
import type { JwtPayload } from '../interface/jwt-payload.interface';
import type { UserPrincipal } from '../interface/user-principal.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(@Inject(jwtConfig.KEY) config: ConfigType<typeof jwtConfig>) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.secretKey,
    });
  }

  //payload is the decoded jwt claims.
  validate(payload: JwtPayload): UserPrincipal {
    return {
      username: payload.upn,
      email: payload.email,
      id: payload.sub,
      roles: payload.roles,
    };
  }
}
