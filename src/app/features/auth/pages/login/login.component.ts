import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  protected mode: 'signin' | 'signup' = 'signin';
  protected errorMessage = '';
  protected infoMessage = '';

  protected async submit(): Promise<void> {
    this.errorMessage = '';
    this.infoMessage = '';

    if (this.form.invalid) {
      return;
    }

    const { email, password } = this.form.getRawValue();
    const result = this.mode === 'signin'
      ? await this.authService.signIn(email, password)
      : await this.authService.signUp(email, password);

    if (result.errorMessage) {
      this.errorMessage = result.errorMessage;
      return;
    }

    if (this.mode === 'signup' && result.requiresEmailVerification) {
      this.infoMessage = 'Account created. Please check your email to verify your account, then sign in.';
      this.mode = 'signin';
      return;
    }

    await this.router.navigateByUrl('/notes');
  }

  protected setMode(mode: 'signin' | 'signup'): void {
    this.mode = mode;
  }
}
