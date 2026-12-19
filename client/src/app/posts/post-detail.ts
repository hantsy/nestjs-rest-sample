import { DatePipe } from '@angular/common';
import { Component, DestroyRef, Input, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { describeHttpError } from '../core/http-error';
import { Comment, Post } from '../core/models';
import { PostService } from '../core/post.service';

@Component({
  selector: 'app-post-detail',
  templateUrl: './post-detail.html',
  imports: [DatePipe, RouterLink],
})
export class PostDetailComponent {
  /** Populated from the `:id` route segment by withComponentInputBinding(). */
  @Input() id = '';

  private readonly postService = inject(PostService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly post = signal<Post | null>(null);
  protected readonly comments = signal<Comment[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly commentError = signal<string | null>(null);
  protected readonly submittingComment = signal(false);
  protected readonly deleting = signal(false);

  // Arrow functions so each change-detection run re-reads AuthService signals
  // (zoneless templates track signal reads inside called functions).

  /**
   * Matches PUT /posts/:id: the server allows the post's author, or any ADMIN.
   * The role gate (@HasRoles) runs first, then authorship is checked against the
   * document, so a logged-in USER viewing someone else's post is refused here
   * and would receive 403 POST_NOT_AUTHOR from the API.
   *
   * Posts created by the data initializers carry no `createdBy`, so only an
   * ADMIN can edit those -- an empty author never matches a real user id.
   */
  protected readonly canEdit = () => {
    if (this.auth.hasAnyRole(['ADMIN'])) return true;
    const owner = this.post()?.createdBy;
    return !!owner && owner === this.auth.currentUser()?.sub;
  };
  /** Matches @HasRoles(USER) on POST /posts/:id/comments — ADMIN-only accounts are rejected by the server. */
  protected readonly canComment = () => this.auth.hasAnyRole(['USER']);
  /** Matches @HasRoles(ADMIN) on DELETE /posts/:id. */
  protected readonly canDelete = () => this.auth.hasAnyRole(['ADMIN']);

  ngOnInit(): void {
    this.load();
  }

  protected addComment(content: string): void {
    const trimmed = content.trim();
    if (!trimmed || this.submittingComment()) {
      return;
    }
    this.submittingComment.set(true);
    this.commentError.set(null);
    this.postService
      .addComment(this.id, trimmed)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submittingComment.set(false);
          this.loadComments();
        },
        error: (err: unknown) => {
          this.commentError.set(describeHttpError(err));
          this.submittingComment.set(false);
        },
      });
  }

  protected deletePost(): void {
    if (!confirm('Delete this post? This cannot be undone.')) {
      return;
    }
    this.deleting.set(true);
    this.error.set(null);
    this.postService.remove(this.id).subscribe({
      next: () => this.router.navigate(['/']),
      error: (err: unknown) => {
        this.error.set(describeHttpError(err));
        this.deleting.set(false);
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.postService
      .get(this.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (post) => {
          this.post.set(post);
          this.loading.set(false);
          this.loadComments();
        },
        error: (err: unknown) => {
          this.error.set(describeHttpError(err));
          this.loading.set(false);
        },
      });
  }

  private loadComments(): void {
    this.postService
      .commentsOf(this.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (comments) => this.comments.set(comments),
        error: (err: unknown) => this.commentError.set(describeHttpError(err)),
      });
  }
}
