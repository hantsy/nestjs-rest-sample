import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { describeHttpError } from '../core/http-error';
import { Profile as ProfileData } from '../core/models';
import { UserService } from '../core/user.service';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.html',
  imports: [RouterLink],
})
export class ProfileComponent {
  private readonly userService = inject(UserService);
  protected readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly profile = signal<ProfileData | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  private load(): void {
    this.userService
      .profile()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => {
          this.profile.set(profile);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(describeHttpError(err));
          this.loading.set(false);
        },
      });
  }
}
