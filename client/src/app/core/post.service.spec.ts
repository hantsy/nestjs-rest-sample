import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Post } from './models';
import { PostService } from './post.service';

const SAMPLE_POST: Post = {
  _id: '6535aae6f0e0b1a1c0ffee01',
  title: 'Generate a NestJS project',
  content: 'content',
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('PostService', () => {
  let service: PostService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PostService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('list sends skip/limit and appends q only when a keyword is present', async () => {
    const first = firstValueFrom(service.list());
    let req = httpMock.expectOne('/posts?skip=0&limit=10');
    expect(req.request.method).toBe('GET');
    req.flush([SAMPLE_POST]);
    expect((await first).length).toBe(1);

    const second = firstValueFrom(service.list('nest', 20, 10));
    req = httpMock.expectOne('/posts?skip=20&limit=10&q=nest');
    req.flush([]);
    expect(await second).toEqual([]);
  });

  it('get fetches a single post', async () => {
    const pending = firstValueFrom(service.get(SAMPLE_POST._id));
    httpMock.expectOne(`/posts/${SAMPLE_POST._id}`).flush(SAMPLE_POST);
    expect(await pending).toEqual(SAMPLE_POST);
  });

  it('create reads the new id from the Location header of the empty 201', async () => {
    const pending = firstValueFrom(service.create({ title: 't', content: 'c' }));
    const req = httpMock.expectOne('/posts');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ title: 't', content: 'c' });
    req.flush(null, { status: 201, statusText: 'Created', headers: { Location: '/posts/new-id' } });
    expect(await pending).toBe('new-id');
  });

  it('update sends PUT and tolerates the empty 204', async () => {
    const pending = firstValueFrom(service.update('id-1', { title: 'a', content: 'b' }));
    const req = httpMock.expectOne('/posts/id-1');
    expect(req.request.method).toBe('PUT');
    req.flush(null, { status: 204, statusText: 'No Content' });
    // HttpClient emits a single null body for the empty 204 response.
    await expect(pending).resolves.toBeNull();
  });

  it('delete sends DELETE and tolerates the empty 204', async () => {
    const pending = firstValueFrom(service.remove('id-1'));
    const req = httpMock.expectOne('/posts/id-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await expect(pending).resolves.toBeNull();
  });

  it('commentsOf lists comments for a post', async () => {
    const pending = firstValueFrom(service.commentsOf('id-1'));
    httpMock.expectOne('/posts/id-1/comments').flush([{ _id: 'c1', content: 'hi' }]);
    expect(await pending).toEqual([{ _id: 'c1', content: 'hi' }]);
  });

  it('addComment posts content and reads the comment id from Location', async () => {
    const pending = firstValueFrom(service.addComment('id-1', 'Great post!'));
    const req = httpMock.expectOne('/posts/id-1/comments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ content: 'Great post!' });
    req.flush(null, {
      status: 201,
      statusText: 'Created',
      headers: { Location: '/posts/id-1/comments/c2' },
    });
    expect(await pending).toBe('c2');
  });
});
