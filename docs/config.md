# Externalizing the configuration

!!! note "NestJS version"
This guide was written for **NestJS 7** (mid-2020). Code samples, file paths
and dependency versions are preserved exactly as they were for that release,
so they deliberately differ from the current master branch, which runs
NestJS 12 with the application under the server directory.

So far, all the configuration in our application works only for the local development environment, and the values are hard-coded.

In the development and deployment stages of a real-world application, we need a flexible way to change the production configuration without any code changes, as the application is deployed continuously through a predefined delivery pipeline.

NestJS provides excellent configuration support: your application can read configuration values from environment variables, a _.env_ file, and more. For details, see the [Configuration](https://docs.nestjs.com/techniques/configuration) chapter of the official NestJS documentation.

In this post, we will move the configuration values hard-coded in the previous posts into a central place, organized with the NestJS config facilities.

## Introduction to ConfigModule

First of all, install the `@nestjs/config` package.

```bash
npm install @nestjs/config
```

Simply import `ConfigModule` in the top-level `AppModule`.

```typescript

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [ConfigModule.forRoot()],
})
export class AppModule {}
```

This registers a `ConfigService` you can use to read configuration properties via its `get` method.

```typescript
configService.get<string>('MONGO_URI')
```

Internally, NestJS reads the `.env` file in the project root.

The following is a sample of the content of the `.env` file.

```env
MONGO_URI=mongodb://localhost/blog
```

If you want to read configuration from an environment-specific file, e.g. `.dev.env` for the development phase, configure its location in `ConfigModule`.

```typescript
ConfigModule.forRoot({
  envFilePath: '.dev.env',
});
```

For container or cloud deployments, it is more common to supply the configuration through a config server, environment variables, or a K8s _ConfigMap_.

## Externalizing application configurations

Personally, I prefer to keep a hard-coded default configuration for the development phase and override it with environment variables in production.

NestJS also supports loading custom configuration, reading values from environment variables as needed.

In the `AppModule`, disable `.env` file support for `ConfigModule`.

```typescript
@Module({
   imports:[
    	ConfigModule.forRoot({ ignoreEnvFile: true }),
	] 
})
export class AppModule{}
```

Then create a _config_ folder to organize all configuration files of this application.

In the config folder, add a new configuration for the _Mongo_ database.

```typescript
//config/mongodb.config.ts

import { registerAs } from '@nestjs/config';

export default registerAs('mongodb', () => ({
  uri: process.env.MONGODB_URI || 'mongodb://localhost/blog',
}));
```

Here we use `registerAs` to group all configuration keys under the _mongodb_ namespace.

In the `DatabaseModule`, load the _mongodb_ configuration.

```typescript
import { databaseConnectionProviders } from './database-connection.providers';

@Module({
  imports: [ConfigModule.forFeature(mongodbConfig)],
  providers: [...databaseConnectionProviders,],
  exports: [...databaseConnectionProviders, ],
})
export class DatabaseModule { }
```

!!! info "Global vs scoped configuration"
The NestJS ConfigModule can also load the configuration globally, but here we deliberately do not want to expose the mongodb config to other modules.

Then change the database connection providers like this.

```typescript
import { ConfigType } from '@nestjs/config';
import { Connection, createConnection } from 'mongoose';
import mongodbConfig from '../config/mongodb.config';
import { DATABASE_CONNECTION } from './database.constants';

export const databaseConnectionProviders = [
  {
    provide: DATABASE_CONNECTION,
    useFactory: (dbConfig: ConfigType<typeof mongodbConfig>): Connection =>
      createConnection(dbConfig.uri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        //see: https://mongoosejs.com/docs/deprecations.html#findandmodify
        useFindAndModify: false
      }),
    inject: [mongodbConfig.KEY],
  }
];
```

In the code above, the provider declares the token `mongodbConfig.KEY`, which lets you inject the config instance as type `ConfigType<typeof mongodbConfig>` in the factory method and read the configuration in a **type-safe** way via `dbConfig.uri`.

Similarly, create a configuration for JWT authentication and move the existing JWT options into this file.

```typescript
//config/jwt.config.ts
import { registerAs } from '@nestjs/config';

export default registerAs('jwt', () => ({
  secretKey: process.env.JWT_SECRET_KEY || 'rzxlszyykpbgqcflzxsqcysyhljt',
  expiresIn: process.env.JWT_EXPIRES_IN || '3600s',
}));

```

In the `AuthModule`, apply the configuration like this.

```typescript
import { ConfigModule, ConfigType } from '@nestjs/config';
import jwtConfig from '../config/jwt.config';

@Module({
  imports: [
    ConfigModule.forFeature(jwtConfig),
    ...
    JwtModule.registerAsync({
      imports: [ConfigModule.forFeature(jwtConfig)],
      useFactory: (config: ConfigType<typeof jwtConfig>) => {
        return {
          secret: config.secretKey,
          signOptions: { expiresIn: config.expiresIn },
        } as JwtModuleOptions;
      },
      inject: [jwtConfig.KEY],
    }),
  ],
....
})
export class AuthModule {}
```

And open the _jwt.stretagy.ts_ file, then change the value of **secretOrKey** to read from `jwtConfig`.

```typescript
import jwtConfig from '../../config/jwt.config';
import { ConfigType } from '@nestjs/config';
//...

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(@Inject(jwtConfig.KEY) config: ConfigType<typeof jwtConfig>) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.secretKey,
    });
  }
  //...
}
```

In a production environment, these settings can be changed simply by declaring environment variables like this.

```base
export MONGODB_URI=mongodb://localhost:27019/blog
```

Or set them in the docker-compose file like this.

```typescript
version: '3.8' # specify docker-compose version
services:
  //...  
  api:
    environment:
      - "MONGODB_URI=mongodb://mongodb:27017/blog"
	//...
```

Deployment will be covered as a new topic in a future post.

## Testing configurations

Here is an example of testing the configuration in `jwt-config.spec.ts`.

```typescript
import { ConfigModule, ConfigType } from '@nestjs/config';
import { TestingModule, Test } from '@nestjs/testing';
import jwtConfig from './jwt.config';

describe('jwtConfig', () => {
  let config: ConfigType<typeof jwtConfig>;
  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule.forFeature(jwtConfig)],
    }).compile();

    config = module.get<ConfigType<typeof jwtConfig>>(jwtConfig.KEY);
  });

  it('should be defined', () => {
    expect(jwtConfig).toBeDefined();
  });

  it('should contains expiresIn and secret key', async () => {
    expect(config.expiresIn).toBe('3600s');
    expect(config.secretKey).toBe('rzxlszyykpbgqcflzxsqcysyhljt');
  });
});
```

Grab [the source code from my GitHub](https://github.com/hantsy/nestjs-sample) and switch to the branch [feat/config](https://github.com/hantsy/nestjs-sample/blob/feat/config).
