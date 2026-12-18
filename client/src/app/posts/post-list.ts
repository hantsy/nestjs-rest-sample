import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { describeHttpError } from '../core/http-error';
import { Post } from '../core/models';
import { PostService } from '../core/post.service';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-post-list',
  templateUrl: './post-list.html',
  imports: [RouterLink, DatePipe],
})
export class PostListComponent {
  private readonly postService = inject(PostService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly posts = signal<Post[]>([]);
  protected readonly keyword = signal('');
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly pageSize = PAGE_SIZE;

  /** The API answers a plain array without a total, so "next" is offered only when a full page came back. */
  protected readonly hasNext = computed(() => this.posts().length === PAGE_SIZE);

  constructor() {
    this.load();
  }

  protected search(term: string): void {
    this.keyword.set(term.trim());
    this.page.set(1);
    this.load();
  }

  protected nextPage(): void {
    if (this.hasNext()) {
      this.page.update((p) => p + 1);
      this.load();
    }
  }

  protected previousPage(): void {
    if (this.page() > 1) {
      this.page.update((p) => p - 1);
      this.load();
    }
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    const skip = (this.page() - 1) * PAGE_SIZE;
    this.postService
      .list(this.keyword(), skip, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (posts) => {
          this.posts.set(posts);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(describeHttpError(err));
          this.loading.set(false);
        },
      });
  }
}
