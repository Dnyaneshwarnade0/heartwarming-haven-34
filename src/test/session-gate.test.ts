import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const source = readFileSync(resolve('public/app/session-gate.js'), 'utf8');

type LoginWindow = Window & {
  launchApp: () => void;
  hideLoginScreen: () => void;
  showLoginScreen: () => void;
  vssUxRefresh?: () => void;
};

function portal() {
  document.documentElement.className = '';
  document.body.innerHTML = `
    <div id="auth-container"></div>
    <div id="app-container" class="d-none"><button id="dashboard-action">Dashboard</button></div>
    <nav id="mobile-bottom-nav" class="d-none"></nav>
    <button id="ai-chat-fab"></button>
    <div id="ai-chat-panel"></div>`;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.className = '';
  document.body.innerHTML = '';
});

describe('Strict portal login gate', () => {
  it('does not open the dashboard or navigation when launch is attempted without a user', () => {
    portal();
    const launch = vi.fn();
    vi.stubGlobal('currentUser', null);
    vi.stubGlobal('launchApp', launch);
    vi.stubGlobal('hideLoginScreen', vi.fn());
    vi.stubGlobal('showLoginScreen', vi.fn());
    window.eval(source);

    (window as unknown as LoginWindow).launchApp();

    expect(launch).not.toHaveBeenCalled();
    expect(document.getElementById('app-container')?.classList.contains('d-none')).toBe(true);
    expect(document.getElementById('app-container')?.hasAttribute('inert')).toBe(true);
    expect(document.getElementById('mobile-bottom-nav')?.classList.contains('d-none')).toBe(true);
    expect(document.getElementById('auth-container')?.classList.contains('d-none')).toBe(false);
  });

  it('opens the portal after login and locks it again on logout', () => {
    portal();
    const app = document.getElementById('app-container')!;
    const auth = document.getElementById('auth-container')!;
    const refresh = vi.fn();
    vi.stubGlobal('currentUser', { username: 'admin', name: 'Administrator' });
    vi.stubGlobal('vssUxRefresh', refresh);
    vi.stubGlobal('hideLoginScreen', vi.fn(() => {
      auth.classList.add('d-none');
      app.classList.remove('d-none');
    }));
    vi.stubGlobal('showLoginScreen', vi.fn(() => {
      auth.classList.remove('d-none');
      app.classList.add('d-none');
    }));
    vi.stubGlobal('launchApp', vi.fn(() => (window as unknown as LoginWindow).hideLoginScreen()));
    window.eval(source);

    (window as unknown as LoginWindow).launchApp();
    expect(app.classList.contains('d-none')).toBe(false);
    expect(app.hasAttribute('inert')).toBe(false);
    expect(auth.classList.contains('d-none')).toBe(true);
    expect(refresh).toHaveBeenCalled();

    vi.stubGlobal('currentUser', null);
    (window as unknown as LoginWindow).showLoginScreen();
    expect(app.classList.contains('d-none')).toBe(true);
    expect(app.hasAttribute('inert')).toBe(true);
    expect(auth.classList.contains('d-none')).toBe(false);
  });
});
