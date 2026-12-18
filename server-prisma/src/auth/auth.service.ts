import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { compare } from 'bcrypt';
import jwtConfig from '../config/jwt.config';
import { UserService } from '../user/user.service';
import type { AccessToken } from './interface/access-token.interface';
import type { JwtPayload as TokenPayload } from './interface/jwt-payload.interface';
import type { UserPrincipal } from './interface/user-principal.interface';

@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
    @Inject(jwtConfig.KEY)
    private jwtConf: ConfigType<typeof jwtConfig>,
  ) {}

  /**
   * Checks the password against the stored bcrypt hash and returns the user's
   * principal on a match. Prisma has no model hooks, so the comparison is done
   * here explicitly (the ../server variant uses a Mongoose `comparePassword`
   * document method).
   * @throws {NotFoundException} USER_NOT_FOUND, propagated unchanged from the
   * user lookup when the username does not exist.
   * @throws {UnauthorizedException} INVALID_CREDENTIALS on a password mismatch.
   */
  async validateUser(username: string, pass: string): Promise<UserPrincipal> {
    const user = await this.userService.findByUsername(username);
    const matched = await compare(pass, user.password);
    if (!matched) {
      throw new UnauthorizedException(`username or password is not matched`, {
        errorCode: 'INVALID_CREDENTIALS',
      });
    }

    const { id, email, roles } = user;
    return {
      id,
      username,
      email,
      roles: roles ?? [],
    };
  }

  private buildPayload(user: UserPrincipal): TokenPayload {
    return {
      upn: user.username,
      sub: user.id,
      email: user.email,
      roles: user.roles,
    };
  }

  /**
   * Signs an access token with the default JWT secret and a refresh token with
   * the dedicated refresh secret/expiry, both carrying the same claims.
   */
  async login(user: UserPrincipal): Promise<AccessToken> {
    const payload = this.buildPayload(user);
    const [access_token, refresh_token] = await Promise.all([
      this.jwtService.signAsync(payload),
      this.jwtService.signAsync(payload, {
        secret: this.jwtConf.refreshSecretKey,
        expiresIn: this.jwtConf.refreshExpiresIn as never,
      }),
    ]);
    return { access_token, refresh_token };
  }

  /**
   * Verifies a refresh token and returns a new access/refresh token pair from
   * its claims, without reloading the user or invalidating the supplied token.
   * @throws {UnauthorizedException} INVALID_REFRESH_TOKEN when verification of
   * the supplied token fails. Signing failures propagate unchanged.
   */
  async refreshToken(refreshToken: string): Promise<AccessToken> {
    let payload: TokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<TokenPayload>(refreshToken, {
        secret: this.jwtConf.refreshSecretKey,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token', {
        errorCode: 'INVALID_REFRESH_TOKEN',
      });
    }

    const user: UserPrincipal = {
      id: payload.sub,
      username: payload.upn,
      email: payload.email,
      roles: payload.roles,
    };
    return this.login(user);
  }
}
