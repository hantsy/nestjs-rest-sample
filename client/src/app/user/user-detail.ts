import { Component, DestroyRef, Input, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { describeHttpError } from '../core/http-error';
import { PublicUser } from '../core/models';
import { UserService } from '../core/user.service';

@Component({
  selector: 'app-user-detail',
  templateUrl: './user-detail.html',
  imports: [DatePipe, RouterLink],
})
export class UserDetailComponent {
  /** Populated from the `:id` route segment by withComponentInputBinding(). */
  @Input() id = '';

  private readonly userService = inject(UserService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = signal<PublicUser | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.userService
      // withPosts=true embeds the posts virtual populated by UserService.findById.
      .get(this.id, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          this.user.set(user);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(describeHttpError(err));
          this.loading.set(false);
        },
      });
  }
}
