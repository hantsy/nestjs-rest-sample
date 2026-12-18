import { Component, DestroyRef, Input, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { describeHttpError } from '../core/http-error';
import { PostService } from '../core/post.service';

@Component({
  selector: 'app-post-form',
  templateUrl: './post-form.html',
  imports: [ReactiveFormsModule, RouterLink],
})
export class PostFormComponent {
  /** Set from the route when editing; empty for /posts/new. */
  @Input() id = '';

  private readonly postService = inject(PostService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    title: ['', [Validators.required, Validators.minLength(1)]],
    content: ['', [Validators.required, Validators.minLength(1)]],
  });

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly isEdit = () => this.id !== '';

  ngOnInit(): void {
    if (this.id) {
      this.loading.set(true);
      this.postService
        .get(this.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (post) => {
            this.form.patchValue({ title: post.title, content: post.content });
            this.loading.set(false);
          },
          error: (err: unknown) => {
            this.error.set(describeHttpError(err));
            this.loading.set(false);
          },
        });
    }
  }

  protected submit(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const value = this.form.getRawValue();
    const operation: Observable<string | void> = this.id
      ? this.postService.update(this.id, value)
      : this.postService.create(value);
    operation.subscribe({
      next: (createdId) => {
        this.saving.set(false);
        const target = this.id || (typeof createdId === 'string' ? createdId : '');
        this.router.navigate(['/posts', target]);
      },
      error: (err: unknown) => {
        this.error.set(describeHttpError(err));
        this.saving.set(false);
      },
    });
  }
}
