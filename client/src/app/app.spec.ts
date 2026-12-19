import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { USER_PRINCIPAL, makeToken } from './core/fixtures';
import { App } from './app';

describe('App shell', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  async function render(): Promise<ComponentFixture<App>> {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('shows sign-in and register actions to anonymous visitors', async () => {
    const fixture = await render();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('NestJS Blog');
    expect(text).toContain('Sign in');
    expect(text).toContain('Register');
    expect(text).not.toContain('Sign out');
    TestBed.inject(HttpTestingController).verify();
  });

  it('greets a stored principal with username, profile and sign-out', async () => {
    localStorage.setItem('client.auth.access_token', makeToken(USER_PRINCIPAL));
    const fixture = await render();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('hantsy');
    expect(text).toContain('Profile');
    expect(text).toContain('New post');
    expect(text).toContain('Sign out');
    TestBed.inject(HttpTestingController).verify();
  });
});
