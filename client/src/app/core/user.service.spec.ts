import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('profile GETs /profile', async () => {
    const pending = firstValueFrom(service.profile());
    httpMock
      .expectOne('/profile')
      .flush({ id: 'u1', username: 'hantsy', email: 'h@x.io', roles: ['USER'] });
    expect(await pending).toEqual({
      id: 'u1',
      username: 'hantsy',
      email: 'h@x.io',
      roles: ['USER'],
    });
  });

  it('get omits withPosts by default and sends it when requested', async () => {
    const plain = firstValueFrom(service.get('u1'));
    httpMock.expectOne('/users/u1').flush({ _id: 'u1' });
    await plain;

    const withPosts = firstValueFrom(service.get('u1', true));
    httpMock.expectOne('/users/u1?withPosts=true').flush({ _id: 'u1', posts: [] });
    expect((await withPosts).posts).toEqual([]);
  });

  it('register returns the id from the Location header of the 201', async () => {
    const pending = firstValueFrom(
      service.register({ username: 'u', email: 'u@x.io', password: 'password1' }),
    );
    const req = httpMock.expectOne('/register');
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 201, statusText: 'Created', headers: { Location: '/users/u9' } });
    expect(await pending).toBe('u9');
  });

  it('register surfaces the server 409 conflict message', async () => {
    const pending = firstValueFrom(
      service.register({ username: 'hantsy', email: 'other@x.io', password: 'password1' }),
    );
    httpMock
      .expectOne('/register')
      .flush(
        { statusCode: 409, message: 'username:hantsy is existed', error: 'Conflict' },
        { status: 409, statusText: 'Conflict' },
      );
    await expect(pending).rejects.toMatchObject({ status: 409 });
  });
});
