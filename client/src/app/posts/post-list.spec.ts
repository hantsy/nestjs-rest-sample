import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Post } from '../core/models';
import { PostListComponent } from './post-list';

const POSTS: Post[] = [
  { _id: 'p1', title: 'Generate a NestJS project', content: 'first' },
  { _id: 'p2', title: 'Create CRUD RESTful APIs', content: 'second' },
];

describe('PostListComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function create(): ComponentFixture<PostListComponent> {
    const fixture = TestBed.createComponent(PostListComponent);
    fixture.detectChanges();
    return fixture;
  }

  /** Lets the zoneless signal writes propagate, then re-renders. */
  async function settle(fixture: ComponentFixture<PostListComponent>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('renders the posts returned by GET /posts', async () => {
    const fixture = create();
    const req = httpMock.expectOne('/posts?skip=0&limit=10');
    expect(req.request.method).toBe('GET');
    req.flush(POSTS);
    await settle(fixture);

    const links = fixture.nativeElement.querySelectorAll('ul li a') as HTMLAnchorElement[];
    expect(links.length).toBe(2);
    expect(links[0].textContent?.trim()).toBe('Generate a NestJS project');
    expect(links[1].textContent?.trim()).toBe('Create CRUD RESTful APIs');

    // A partial page (2 of pageSize 10) disables Next: the API exposes no total count.
    const buttons = fixture.nativeElement.querySelectorAll('button') as HTMLButtonElement[];
    expect(buttons[buttons.length - 1].disabled).toBe(true);
  });

  it('shows the empty state when the list is empty', async () => {
    const fixture = create();
    httpMock.expectOne('/posts?skip=0&limit=10').flush([]);
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('No posts found');
  });

  it('surfaces an API failure', async () => {
    const fixture = create();
    httpMock
      .expectOne('/posts?skip=0&limit=10')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Request failed with status 500');
  });

  it('re-queries with the typed keyword on form submit', async () => {
    const fixture = create();
    httpMock.expectOne('/posts?skip=0&limit=10').flush(POSTS);
    await settle(fixture);

    const input = fixture.nativeElement.querySelector('input[name="q"]') as HTMLInputElement;
    input.value = 'nest';
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await settle(fixture);

    const searchReq = httpMock.expectOne('/posts?skip=0&limit=10&q=nest');
    expect(searchReq.request.method).toBe('GET');
    searchReq.flush([POSTS[0]]);
    await settle(fixture);
    expect(fixture.nativeElement.querySelectorAll('ul li a').length).toBe(1);
  });
});
