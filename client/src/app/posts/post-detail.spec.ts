import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ADMIN_PRINCIPAL, USER_PRINCIPAL, makeToken } from '../core/fixtures';
import { Post } from '../core/models';
import { PostDetailComponent } from './post-detail';

const POST: Post = {
  _id: 'p1',
  title: 'Hello',
  content: 'World',
  createdBy: USER_PRINCIPAL.sub,
};

/** Owned by a different account, to exercise the authorship rule. */
const FOREIGN_POST: Post = {
  _id: 'p1',
  title: 'Hello',
  content: 'World',
  createdBy: '507f1f77bcf86cd799439099',
};

/** What the data initializers create: no author at all. */
const AUTHORLESS_POST: Post = { _id: 'p1', title: 'Hello', content: 'World' };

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
  async function open(
    fixture: ComponentFixture<PostDetailComponent>,
    post: Post = POST,
  ): Promise<void> {
    fixture.detectChanges();
    httpMock.expectOne('/posts/p1').flush(post);
    httpMock.expectOne('/posts/p1/comments').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function renderWithToken(
    token: string | null,
    post: Post = POST,
  ): Promise<ComponentFixture<PostDetailComponent>> {
    if (token) {
      localStorage.setItem('client.auth.access_token', token);
    }
    const fixture = TestBed.createComponent(PostDetailComponent);
    fixture.componentInstance.id = 'p1';
    await open(fixture, post);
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

  describe('Edit is gated on authorship, not just role (PUT /posts/:id)', () => {
    it('hides Edit from a USER viewing another user’s post', async () => {
      const fixture = await renderWithToken(makeToken(USER_PRINCIPAL), FOREIGN_POST);
      const text = fixture.nativeElement.textContent as string;
      expect(text).not.toContain('Edit');
    });

    it('still lets an ADMIN edit a post they did not author', async () => {
      const fixture = await renderWithToken(makeToken(ADMIN_PRINCIPAL), FOREIGN_POST);
      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('Edit');
    });

    // Split in two: AuthService reads the stored token once at construction and
    // the TestBed keeps a single instance, so a second render inside the same
    // test would still carry the first principal.
    it('hides Edit from a USER on an authorless (seeded) post', async () => {
      const fixture = await renderWithToken(makeToken(USER_PRINCIPAL), AUTHORLESS_POST);
      expect(fixture.nativeElement.textContent as string).not.toContain('Edit');
    });

    it('shows Edit to an ADMIN on an authorless (seeded) post', async () => {
      const fixture = await renderWithToken(makeToken(ADMIN_PRINCIPAL), AUTHORLESS_POST);
      expect(fixture.nativeElement.textContent as string).toContain('Edit');
    });

    it('shows Edit to the actual author', async () => {
      const fixture = await renderWithToken(makeToken(USER_PRINCIPAL), POST);
      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('Edit');
    });
  });
});
