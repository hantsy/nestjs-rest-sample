import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { describeHttpError } from '../core/http-error';
import { UserService } from '../core/user.service';

@Component({
  selector: 'app-register',
  templateUrl: './register.html',
  imports: [ReactiveFormsModule, RouterLink],
})
export class RegisterComponent {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  // Mirrors server/src/user/register.dto.ts (zod): username min 1, valid email,
  // password 8..20, names optional.
  protected readonly form = inject(NonNullableFormBuilder).group({
    username: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(20)]],
    firstName: [''],
    lastName: [''],
  });

  protected readonly error = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly registered = signal(false);

  protected submit(): void {
    if (this.form.invalid || this.submitting()) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    this.userService.register(this.form.getRawValue()).subscribe({
      next: () => {
        this.registered.set(true);
        this.submitting.set(false);
        // 201 + Location `/users/:id`; no auto-login on this server, so route to sign-in.
        setTimeout(() => this.router.navigate(['/login']), 1200);
      },
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 409) {
          // Server body: { message: "username:x is existed", errorCode:
          // 'USERNAME_EXISTS' | 'EMAIL_EXISTS' } (errorCode verified live).
          const code = (err.error as { errorCode?: string } | null)?.errorCode;
          const reason =
            code === 'EMAIL_EXISTS'
              ? 'that email is already taken'
              : 'that username is already taken';
          this.error.set(`Registration failed — ${reason}. ${describeHttpError(err)}`);
        } else {
          this.error.set(describeHttpError(err));
        }
        this.submitting.set(false);
      },
    });
  }
}
