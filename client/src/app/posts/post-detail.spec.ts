import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ADMIN_PRINCIPAL, USER_PRINCIPAL, makeToken } from '../core/fixtures';
import { Post } from '../core/models';
import { PostDetailComponent } from './post-detail';

const POST: Post = { _id: 'p1', title: 'Hello', content: 'World' };

describe('PostDetailComponent role gating', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  /** Opens the detail page and answers the post + comments requests. */
  async function open(fixture: ComponentFixture<PostDetailComponent>): Promise<void> {
    fixture.detectChanges();
    httpMock.expectOne('/posts/p1').flush(POST);
    httpMock.expectOne('/posts/p1/comments').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function renderWithToken(
    token: string | null,
  ): Promise<ComponentFixture<PostDetailComponent>> {
    if (token) {
      localStorage.setItem('client.auth.access_token', token);
    }
    const fixture = TestBed.createComponent(PostDetailComponent);
    fixture.componentInstance.id = 'p1';
    await open(fixture);
    return fixture;
  }

  it('anonymous visitors get no action controls and a sign-in hint', async () => {
    const fixture = await renderWithToken(null);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Hello');
    expect(text).not.toContain('Edit');
    expect(text).not.toContain('Delete');
    expect(text).toContain('Sign in');
  });

  it('a USER sees Edit and the comment form, but no Delete', async () => {
    const fixture = await renderWithToken(makeToken(USER_PRINCIPAL));
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Edit');
    expect(text).toContain('Add comment');
    expect(text).not.toContain('Delete');
  });

  it('an ADMIN sees Delete but is denied the comment form (@HasRoles(USER) on the server)', async () => {
    const fixture = await renderWithToken(makeToken(ADMIN_PRINCIPAL));
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Delete');
    expect(text).toContain('Edit');
    expect(text).not.toContain('Add comment');
    expect(text).toContain('Only accounts with the USER role');
  });
});
