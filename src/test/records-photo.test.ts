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
  it('does not fetch or attach student photos or save records on startup', async () => {
    vi.useFakeTimers();
    const student = { id: 'stud-1', name: { mr: 'वेदांत गव्हाणे', en: 'Vedant Gavhane' } };
    const toast = vi.fn();
    vi.stubGlobal('studentsDatabase', [student]);
    vi.stubGlobal('getStudentName', (record: typeof student) => record.name.mr);
    vi.stubGlobal('createToast', toast);
    const save = vi.fn();
    const fetchPhotos = vi.fn();
    vi.stubGlobal('saveDatabase', save);
    vi.stubGlobal('fetch', fetchPhotos);

    window.eval(source);
    await vi.advanceTimersByTimeAsync(900);

    expect(student).not.toHaveProperty('photo');
    expect(fetchPhotos).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });
});
