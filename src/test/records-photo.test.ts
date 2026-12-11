import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const source = readFileSync(resolve('public/app/records.js'), 'utf8');

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('Automatic student photos', () => {
  it('attaches a matching photo without showing a startup notification', async () => {
    vi.useFakeTimers();
    const student = { id: 'stud-1', name: { mr: 'वेदांत गव्हाणे', en: 'Vedant Gavhane' } };
    const toast = vi.fn();
    vi.stubGlobal('studentsDatabase', [student]);
    vi.stubGlobal('getStudentName', (record: typeof student) => record.name.mr);
    vi.stubGlobal('createToast', toast);
    vi.stubGlobal('saveDatabase', vi.fn());
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      json: async () => [{ name: 'वेदांत गव्हाणे', url: '/photos/vedant.jpg' }],
    }));

    window.eval(source);
    await vi.advanceTimersByTimeAsync(900);

    expect(student).toHaveProperty('photo', '/photos/vedant.jpg');
    expect(toast).not.toHaveBeenCalled();
  });
});
