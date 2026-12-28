import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppConfigService } from '../config/app-config.service';
import { PreferencesService } from './preferences.service';

function setup() {
  TestBed.configureTestingModule({ providers: [{ provide: AppConfigService, useValue: { value: { primaryColor: '' } } }] });
  const prefs = TestBed.inject(PreferencesService);
  prefs.init();
  return { prefs, root: document.documentElement };
}

describe('PreferencesService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('style');
  });

  it('starts light, with animations and the default theme', () => {
    const { prefs, root } = setup();
    expect([prefs.theme(), prefs.mode(), prefs.motion()]).toEqual(['default', 'light', true]);
    expect(root.classList.contains('app-dark')).toBe(false);
    expect(root.dataset['motion']).toBe('on');
  });

  it('applies a choice to the page and remembers it', () => {
    const { prefs, root } = setup();
    prefs.set({ theme: 'ocean', mode: 'dark', motion: false });
    expect(root.classList.contains('app-dark')).toBe(true);
    expect(root.dataset['motion']).toBe('off');
    expect(root.style.getPropertyValue('--side')).toBe('#0b1f3a');
    expect(JSON.parse(localStorage.getItem('axil.preferences')!)).toEqual({ theme: 'ocean', mode: 'dark', motion: false, density: 'comfortable' });
  });

  it('applies the chosen density, and keeps comfortable for an unknown one', () => {
    const { prefs, root } = setup();
    expect(root.dataset['density']).toBe('comfortable');
    prefs.set({ density: 'compact' });
    expect(root.dataset['density']).toBe('compact');
    TestBed.resetTestingModule();
    localStorage.setItem('axil.preferences', JSON.stringify({ density: 'tiny' }));
    expect(setup().prefs.density()).toBe('comfortable');
  });

  it('reads back what was saved', () => {
    localStorage.setItem('axil.preferences', JSON.stringify({ theme: 'violet', mode: 'dark', motion: false }));
    const { prefs } = setup();
    expect([prefs.theme(), prefs.mode(), prefs.motion()]).toEqual(['violet', 'dark', false]);
  });

  it('replaces unknown or broken saved values by the defaults', () => {
    localStorage.setItem('axil.preferences', JSON.stringify({ theme: 'pink', mode: 'dark', motion: 'yes' }));
    expect(setup().prefs.theme()).toBe('default');
    TestBed.resetTestingModule();
    localStorage.setItem('axil.preferences', '{not json');
    expect(setup().prefs.mode()).toBe('light');
  });

  it('reset puts theme, appearance and animations back', () => {
    const { prefs, root } = setup();
    prefs.set({ theme: 'coral', mode: 'dark', motion: false });
    prefs.reset();
    expect([prefs.theme(), prefs.mode(), prefs.motion()]).toEqual(['default', 'light', true]);
    expect(root.classList.contains('app-dark')).toBe(false);
    expect(root.style.getPropertyValue('--side')).toBe('');
  });
});
