import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { authResponse, USER_PRINCIPAL } from '../core/fixtures';
import { LoginComponent } from './login';

describe('LoginComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function fillAndSubmit(username: string, password: string) {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const form = fixture.nativeElement as HTMLElement;
    for (const [selector, value] of [
      ['#username', username],
      ['#password', password],
    ] as const) {
      const field = form.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      // Reactive forms listen for input events; setting .value alone would not update the control.
      field.dispatchEvent(new Event('input'));
    }
    form
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return fixture;
  }

  it('renders username and password fields', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#username')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#password')).toBeTruthy();
  });

  it('posts credentials and navigates home on success', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    const fixture = fillAndSubmit('hantsy', 'password');

    const req = httpMock.expectOne('/auth/login');
    expect(req.request.body).toEqual({ username: 'hantsy', password: 'password' });
    req.flush(authResponse(USER_PRINCIPAL));
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('shows the 401 message on bad credentials', async () => {
    const fixture = fillAndSubmit('hantsy', 'wrong');
    httpMock
      .expectOne('/auth/login')
      .flush(
        { statusCode: 401, message: 'username or password is not matched' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('username or password is not matched');
    expect(localStorage.getItem('client.auth.access_token')).toBeNull();
  });

  it('does not submit while the form is empty', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    expect(httpMock.match('/auth/login').length).toBe(0);
  });
});
