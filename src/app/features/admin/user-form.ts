import { HttpErrorResponse } from '@angular/common/http';
import { UserForm } from '../../core/admin/admin.api';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field errors as translation keys; an empty object means the form can be sent. Mirrors the server rules so mistakes show before the request. */
export function validateUser(f: Pick<UserForm, 'fullName' | 'email' | 'phone'>): Record<string, string> {
  const errors: Record<string, string> = {};
  const email = f.email?.trim() ?? '';
  const phone = f.phone?.trim() ?? '';
  if (!f.fullName.trim()) errors['fullName'] = 'users.err.nameRequired';
  if (!email && !phone) errors['contact'] = 'users.err.contactRequired';
  if (email && !EMAIL.test(email)) errors['email'] = 'users.err.emailInvalid';
  if (phone && phone.replace(/\D/g, '').length < 7) errors['phone'] = 'users.err.phoneInvalid';
  return errors;
}

/** Turns a failed admin call into a translation key. 409 means e-mail or phone is already used. */
export function adminErrorKey(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 409) return 'users.err.duplicate';
    if (e.status === 403) return 'error.forbidden.title';
    if (e.status === 404) return 'admin.err.notFound';
  }
  return 'admin.err.failed';
}

/** The message the server sent for a rule it enforces (for example "cannot deactivate your own account"), if any. */
export function serverMessage(e: unknown): string | null {
  if (e instanceof HttpErrorResponse && e.status === 400) {
    const m = (e.error as { error?: unknown } | null)?.error;
    return typeof m === 'string' ? m : null;
  }
  return null;
}
