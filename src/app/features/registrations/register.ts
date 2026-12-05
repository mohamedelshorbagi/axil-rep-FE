import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AppConfigService } from '../../core/config/app-config.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { PublicArea, RegistrationFiles, RegistrationForm, RegistrationStatusView, RegistrationsApi } from '../../core/registrations/registrations.api';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'application/pdf'];

/** The file rules the server enforces by content; the form checks type and size early so the user is not told after a slow upload. */
export function validateFile(f: File | null, required: boolean): string | null {
  if (!f) return required ? 'register.err.fileRequired' : null;
  if (!ACCEPTED.includes(f.type)) return 'register.err.fileType';
  if (f.size > MAX_FILE_BYTES) return 'register.err.fileSize';
  if (f.size === 0) return 'register.err.fileType';
  return null;
}

/** Translation keys of the errors in the form; an empty object means it can be sent. */
export function validateRegistration(f: RegistrationForm, files: RegistrationFiles): Record<string, string> {
  const e: Record<string, string> = {};
  const digits = f.phone.replace(/\D/g, '').length;
  if (digits < 8 || digits > 15) e['phone'] = 'register.err.phone';
  if (f.requestedCode.trim()) return e;
  const text = (k: 'name' | 'ownerName' | 'licenseNo' | 'commercialRegister' | 'taxNo' | 'address', max: number) => {
    const v = f[k].trim();
    if (!v) e[k] = 'register.err.required';
    else if (v.length > max) e[k] = 'register.err.long';
  };
  text('name', 200); text('ownerName', 200); text('licenseNo', 50); text('commercialRegister', 50); text('taxNo', 50); text('address', 500);
  if (!f.areaId) e['areaId'] = 'register.err.area';
  if ((f.latitude === null) !== (f.longitude === null) || (f.latitude !== null && (f.latitude < -90 || f.latitude > 90)) || (f.longitude !== null && (f.longitude < -180 || f.longitude > 180)))
    e['location'] = 'register.err.location';
  for (const [k, file] of [['license', files.license], ['commercialRegister', files.commercialRegister], ['taxCard', files.taxCard]] as const) {
    const err = validateFile(file, true);
    if (err) e[k] = err;
  }
  if (files.other.length > 3) e['other'] = 'register.err.otherCount';
  else for (const f2 of files.other) { const err = validateFile(f2, false); if (err) { e['other'] = err; break; } }
  return e;
}

/** P-02 / P-19 on the web: a pharmacy applies for an account and checks the answer. Public, no sign-in. */
@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, Button, InputNumber, InputText, Message, Select, ToggleSwitch, TPipe],
  template: `
    <main class="page">
      <h1>{{ company }}</h1>
      <h2>{{ 'register.title' | t }}</h2>

      @if (submitted(); as s) {
        <p-message severity="success" data-testid="done">{{ 'register.done' | t }}</p-message>
        <p>{{ 'register.requestId' | t }}: <b class="ltr" data-testid="request-id">{{ s.id }}</b></p>
        <p class="muted">{{ 'register.doneHint' | t }}</p>
      } @else {
        <form (ngSubmit)="send()" novalidate data-testid="register-form" class="form">
          <label for="phone">{{ 'register.phone' | t }}</label>
          <input pInputText id="phone" name="phone" type="tel" class="ltr" [(ngModel)]="form.phone" [fluid]="true" />
          @if (errors()['phone']; as e) { <small class="err" data-testid="err-phone">{{ e | t }}</small> }

          <div class="check">
            <p-toggleswitch inputId="hasCode" name="hasCode" [(ngModel)]="hasCode" data-testid="has-code" />
            <label for="hasCode">{{ 'register.hasCode' | t }}</label>
          </div>

          @if (hasCode) {
            <label for="code">{{ 'register.code' | t }}</label>
            <input pInputText id="code" name="code" class="ltr" [(ngModel)]="form.requestedCode" [fluid]="true" />
            @if (errors()['requestedCode']; as e) { <small class="err">{{ e | t }}</small> }
          } @else {
            <label for="name">{{ 'register.name' | t }}</label>
            <input pInputText id="name" name="name" [(ngModel)]="form.name" [fluid]="true" />
            @if (errors()['name']; as e) { <small class="err" data-testid="err-name">{{ e | t }}</small> }

            <label for="owner">{{ 'register.owner' | t }}</label>
            <input pInputText id="owner" name="owner" [(ngModel)]="form.ownerName" [fluid]="true" />
            @if (errors()['ownerName']; as e) { <small class="err" data-testid="err-ownerName">{{ e | t }}</small> }

            <div class="three">
              <div>
                <label for="license">{{ 'register.licenseNo' | t }}</label>
                <input pInputText id="license" name="licenseNo" class="ltr" [(ngModel)]="form.licenseNo" [fluid]="true" />
                @if (errors()['licenseNo']; as e) { <small class="err" data-testid="err-licenseNo">{{ e | t }}</small> }
              </div>
              <div>
                <label for="cr">{{ 'register.commercial' | t }}</label>
                <input pInputText id="cr" name="cr" class="ltr" [(ngModel)]="form.commercialRegister" [fluid]="true" />
                @if (errors()['commercialRegister']; as e) { <small class="err" data-testid="err-commercialRegister">{{ e | t }}</small> }
              </div>
              <div>
                <label for="tax">{{ 'register.tax' | t }}</label>
                <input pInputText id="tax" name="tax" class="ltr" [(ngModel)]="form.taxNo" [fluid]="true" />
                @if (errors()['taxNo']; as e) { <small class="err" data-testid="err-taxNo">{{ e | t }}</small> }
              </div>
            </div>

            <label for="area">{{ 'register.area' | t }}</label>
            <p-select inputId="area" name="area" [options]="areas()" [optionLabel]="areaLabel()" optionValue="id" [(ngModel)]="form.areaId" [fluid]="true" appendTo="body" [filter]="true" />
            @if (errors()['areaId']; as e) { <small class="err" data-testid="err-areaId">{{ e | t }}</small> }

            <label for="address">{{ 'register.address' | t }}</label>
            <input pInputText id="address" name="address" [(ngModel)]="form.address" [fluid]="true" />
            @if (errors()['address']; as e) { <small class="err" data-testid="err-address">{{ e | t }}</small> }

            <div class="two">
              <div>
                <label for="lat">{{ 'register.latitude' | t }}</label>
                <p-inputnumber inputId="lat" name="lat" [(ngModel)]="form.latitude" [maxFractionDigits]="6" [useGrouping]="false" [fluid]="true" />
              </div>
              <div>
                <label for="lng">{{ 'register.longitude' | t }}</label>
                <p-inputnumber inputId="lng" name="lng" [(ngModel)]="form.longitude" [maxFractionDigits]="6" [useGrouping]="false" [fluid]="true" />
              </div>
            </div>
            <small class="muted">{{ 'register.locationHint' | t }}</small>
            @if (errors()['location']; as e) { <small class="err" data-testid="err-location">{{ e | t }}</small> }

            <h3>{{ 'register.documents' | t }}</h3>
            <p class="muted">{{ 'register.documentsHint' | t }}</p>
            @for (slot of slots; track slot.key) {
              <label [for]="'f-' + slot.key">{{ slot.label | t }}</label>
              <input [id]="'f-' + slot.key" type="file" accept="image/jpeg,image/png,application/pdf" (change)="pick(slot.key, $event)" [attr.data-testid]="'file-' + slot.key" />
              @if (errors()[slot.key]; as e) { <small class="err" [attr.data-testid]="'err-' + slot.key">{{ e | t }}</small> }
            }
            <label for="f-other">{{ 'register.doc.other' | t }}</label>
            <input id="f-other" type="file" multiple accept="image/jpeg,image/png,application/pdf" (change)="pick('other', $event)" data-testid="file-other" />
            @if (errors()['other']; as e) { <small class="err" data-testid="err-other">{{ e | t }}</small> }
          }

          @if (formError()) { <p-message severity="error" data-testid="form-error">{{ formError() }}</p-message> }
          <p-button type="submit" [label]="'register.submit' | t" [loading]="sending()" data-testid="submit" />
        </form>
      }

      <h3>{{ 'register.check' | t }}</h3>
      <form class="form" (ngSubmit)="check()" novalidate data-testid="status-form">
        <label for="sid">{{ 'register.requestId' | t }}</label>
        <input pInputText id="sid" name="sid" class="ltr" [(ngModel)]="statusId" [fluid]="true" />
        <label for="sphone">{{ 'register.phone' | t }}</label>
        <input pInputText id="sphone" name="sphone" type="tel" class="ltr" [(ngModel)]="statusPhone" [fluid]="true" />
        <p-button type="submit" severity="secondary" [label]="'register.checkButton' | t" data-testid="check" />
      </form>
      @if (status(); as st) {
        <p-message [severity]="st.status === 'approved' ? 'success' : st.status === 'rejected' ? 'error' : 'info'" data-testid="status-result">
          {{ 'registrations.st.' + st.status | t }}@if (st.reason) { : {{ st.reason }} }
          @if (st.status === 'approved') { <br />{{ 'register.approvedHint' | t }} }
        </p-message>
      }
      @if (statusError()) { <p-message severity="warn" data-testid="status-error">{{ statusError() }}</p-message> }

      <p class="muted"><a routerLink="/login">{{ 'register.signIn' | t }}</a></p>
    </main>
  `,
  styles: `
    :host { display: block; }
    .page { max-inline-size: 42rem; margin: 2rem auto; padding: 0 1rem; display: flex; flex-direction: column; gap: 0.5rem; }
    h1 { margin: 0; font-size: 1.4rem; }
    h2 { margin: 0 0 0.5rem; font-size: 1.15rem; font-weight: 500; }
    h3 { margin-block: 1.25rem 0.25rem; font-size: 1rem; }
    .form { display: flex; flex-direction: column; gap: 0.35rem; }
    .form label { font-weight: 500; margin-block-start: 0.5rem; }
    .two, .three { display: grid; gap: 0.75rem; }
    .two { grid-template-columns: 1fr 1fr; }
    .three { grid-template-columns: 1fr 1fr 1fr; }
    .two > div, .three > div { display: flex; flex-direction: column; gap: 0.35rem; }
    .check { display: flex; align-items: center; gap: 0.5rem; margin-block: 0.5rem; }
    .muted { color: var(--p-text-muted-color, #6b7280); margin: 0; }
    .err { color: var(--p-red-600, #dc2626); }
    .ltr { direction: ltr; unicode-bidi: plaintext; text-align: start; }
    @media (max-width: 40rem) { .two, .three { grid-template-columns: 1fr; } }
  `,
})
export class Register implements OnInit {
  private readonly api = inject(RegistrationsApi);
  private readonly i18n = inject(I18nService);
  protected readonly company = inject(AppConfigService).value.companyName ?? '';

  protected readonly areas = signal<PublicArea[]>([]);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly formError = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly submitted = signal<RegistrationStatusView | null>(null);
  protected readonly status = signal<RegistrationStatusView | null>(null);
  protected readonly statusError = signal<string | null>(null);
  protected readonly areaLabel = computed(() => (this.i18n.lang() === 'ar' ? 'nameAr' : 'nameEn'));
  protected hasCode = false;
  protected statusId = '';
  protected statusPhone = '';
  protected form: RegistrationForm = { phone: '', requestedCode: '', name: '', ownerName: '', licenseNo: '', commercialRegister: '', taxNo: '', areaId: '', address: '', latitude: null, longitude: null };
  protected files: RegistrationFiles = { license: null, commercialRegister: null, taxCard: null, other: [] };
  protected readonly slots = [
    { key: 'license', label: 'register.doc.license' },
    { key: 'commercialRegister', label: 'register.doc.commercial_register' },
    { key: 'taxCard', label: 'register.doc.tax_card' },
  ] as const;

  ngOnInit(): void {
    this.api.areas().subscribe({ next: (a) => this.areas.set(a), error: () => undefined });
  }

  protected pick(key: 'license' | 'commercialRegister' | 'taxCard' | 'other', ev: Event): void {
    const list = Array.from((ev.target as HTMLInputElement).files ?? []);
    if (key === 'other') this.files.other = list;
    else this.files[key] = list[0] ?? null;
    if (Object.keys(this.errors()).length) this.errors.set(this.validate());
  }

  private validate(): Record<string, string> {
    return validateRegistration(this.hasCode ? { ...this.form, requestedCode: this.form.requestedCode.trim() || ' ' } : { ...this.form, requestedCode: '' }, this.files);
  }

  protected send(): void {
    this.formError.set(null);
    const errs = this.validate();
    if (this.hasCode && !this.form.requestedCode.trim()) errs['requestedCode'] = 'register.err.required';
    this.errors.set(errs);
    if (Object.keys(errs).length) return;
    const form = this.hasCode ? this.form : { ...this.form, requestedCode: '' };
    this.sending.set(true);
    this.api.submit(form, this.files).subscribe({
      next: (r) => {
        this.sending.set(false);
        this.submitted.set(r);
        this.statusId = r.id;
        this.statusPhone = this.form.phone;
      },
      error: (e) => {
        this.sending.set(false);
        this.formError.set(this.errorText(e));
      },
    });
  }

  protected check(): void {
    this.status.set(null);
    this.statusError.set(null);
    if (!this.statusId.trim() || !this.statusPhone.trim()) {
      this.statusError.set(this.i18n.t('register.err.statusFields'));
      return;
    }
    this.api.status(this.statusId.trim(), this.statusPhone.trim()).subscribe({
      next: (s) => this.status.set(s),
      error: () => this.statusError.set(this.i18n.t('register.err.notFound')),
    });
  }

  private errorText(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      const m = (e.error as { error?: unknown } | null)?.error;
      if (typeof m === 'string' && (e.status === 400 || e.status === 409)) return m;
      if (e.status === 429) return this.i18n.t('register.err.tooMany');
    }
    return this.i18n.t('admin.err.failed');
  }
}
