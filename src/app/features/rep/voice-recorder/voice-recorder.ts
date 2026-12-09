import { Component, OnDestroy, output, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { TPipe } from '../../../core/i18n/t.pipe';

export interface Recording { file: File; seconds: number }

/** Records a voice note with the browser's microphone. Audio types the server accepts only. */
@Component({
  selector: 'app-voice-recorder',
  imports: [Button, TPipe],
  templateUrl: './voice-recorder.html',
})
export class VoiceRecorder implements OnDestroy {
  readonly recorded = output<Recording>();
  protected readonly supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  protected readonly recording = signal(false);
  protected readonly denied = signal(false);
  private recorder: MediaRecorder | null = null;

  async start(): Promise<void> {
    this.denied.set(false);
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { this.denied.set(true); return; }
    const parts: Blob[] = [];
    const started = Date.now();
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const type = (recorder.mimeType || 'audio/webm').split(';')[0];
      const name = type === 'audio/mp4' ? 'note.m4a' : type === 'audio/ogg' ? 'note.ogg' : 'note.webm';
      this.recorded.emit({ file: new File(parts, name, { type }), seconds: Math.min(Math.max(Math.round((Date.now() - started) / 1000), 1), 3600) });
    };
    recorder.start();
    this.recorder = recorder;
    this.recording.set(true);
  }

  stop(): void {
    this.recorder?.stop();
    this.recorder = null;
    this.recording.set(false);
  }

  ngOnDestroy(): void {
    if (!this.recorder) return;
    // leaving the screen throws the unfinished recording away and releases the microphone
    this.recorder.onstop = null;
    this.recorder.stream.getTracks().forEach((t) => t.stop());
  }
}
