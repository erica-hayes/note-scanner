import { inject } from '@angular/core';
import { CanActivateFn, CanActivateChildFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  await authService.ensureInitialized();

  return authService.user() ? true : router.parseUrl('/auth/login');
};

export const authChildGuard: CanActivateChildFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  await authService.ensureInitialized();

  return authService.user() ? true : router.parseUrl('/auth/login');
};
