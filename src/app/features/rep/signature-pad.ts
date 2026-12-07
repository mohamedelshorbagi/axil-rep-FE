import { Component, ElementRef, output, signal, viewChild } from '@angular/core';
import { Button } from 'primeng/button';
import { TPipe } from '../../core/i18n/t.pipe';

/** The receiver signs with a finger, pen or mouse. Emits the drawing as a PNG, or null when cleared. */
@Component({
  selector: 'app-signature-pad',
  imports: [Button, TPipe],
  template: `
    <canvas #pad width="600" height="200" [attr.aria-label]="'rep.visit.signature' | t" data-testid="pad"
      (pointerdown)="start($event)" (pointermove)="move($event)" (pointerup)="end()" (pointercancel)="end()"></canvas>
    <div class="rp-row">
      <p-button size="small" severity="secondary" [label]="'rep.visit.clear' | t" [disabled]="!signed()" (onClick)="clear()" data-testid="clear" />
    </div>
  `,
  styles: `
    canvas { inline-size: 100%; max-inline-size: 600px; aspect-ratio: 3 / 1; background: #fff; border: 1px dashed var(--line); border-radius: 10px; touch-action: none; display: block; margin-block-end: 0.4rem; }
  `,
})
export class SignaturePad {
  readonly changed = output<File | null>();
  private readonly pad = viewChild.required<ElementRef<HTMLCanvasElement>>('pad');
  protected readonly signed = signal(false);
  private drawing = false;

  start(e: PointerEvent): void {
    const ctx = this.context(); if (!ctx) return;
    this.drawing = true;
    this.pad().nativeElement.setPointerCapture?.(e.pointerId);
    const { x, y } = this.point(e);
    ctx.beginPath(); ctx.moveTo(x, y);
  }

  move(e: PointerEvent): void {
    if (!this.drawing) return;
    const ctx = this.context(); if (!ctx) return;
    const { x, y } = this.point(e);
    ctx.lineTo(x, y); ctx.stroke();
    this.signed.set(true);
  }

  end(): void {
    if (!this.drawing) return;
    this.drawing = false;
    if (!this.signed()) return;
    this.pad().nativeElement.toBlob((b) => this.changed.emit(b ? new File([b], 'signature.png', { type: 'image/png' }) : null), 'image/png');
  }

  clear(): void {
    const c = this.pad().nativeElement;
    this.context()?.clearRect(0, 0, c.width, c.height);
    this.signed.set(false);
    this.changed.emit(null);
  }

  private context(): CanvasRenderingContext2D | null {
    const ctx = this.pad().nativeElement.getContext('2d');
    if (ctx) { ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.strokeStyle = '#111'; }
    return ctx;
  }

  private point(e: PointerEvent): { x: number; y: number } {
    const c = this.pad().nativeElement;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  }
}
