import { describe, expect, it } from 'vitest';
import { unwrap } from '../../src/lib/supabase';

describe('unwrap', () => {
  it('returns data on success', async () => {
    const rows = await unwrap<{ id: string }[]>(
      Promise.resolve({ data: [{ id: 'a' }], error: null }),
    );
    expect(rows).toEqual([{ id: 'a' }]);
  });
  it('throws the database error message', async () => {
    await expect(
      unwrap<null>(Promise.resolve({ data: null, error: { message: 'insufficient_funds' } })),
    ).rejects.toThrow('insufficient_funds');
  });
});
