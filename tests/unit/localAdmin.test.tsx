import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../src/lib/i18n';
import Admin from '../../src/pages/Admin';
import { GUILD_FLAGS, guildDisplayName, guildOptions } from '../../src/lib/guilds';
import { ALL_POSITIONS } from '../../src/lib/hierarchy';
import {
  branchAdmins,
  isBranchAdmin,
  localRankFor,
  localRolesFor,
  rankOptions,
  roleOptions,
  setBranchAdmin,
  setLocalRank,
  setLocalRole,
} from '../../src/lib/localAdmin';
import { registerLocal } from '../../src/lib/localAccounts';

// President on this device, database tables missing: the admin selects
// must still list the six branches, the roles and the ranks, and grants
// must stick locally. (Regression: the selects showed only a placeholder.)
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({
    can: () => true,
    isPresident: true,
    isAdmin: true,
    refresh: async () => undefined,
  }),
}));

beforeAll(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            code: 'PGRST205',
            message: "Could not find the table 'public.guilds' in the schema cache",
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        ),
    ),
  );
});

beforeEach(() => localStorage.clear());

describe('admin lists before the database is set up', () => {
  it('branch choices are the six official sections with flags', () => {
    const choices = guildOptions([]);
    expect(choices.map((g) => g.slug)).toEqual([
      'zero',
      'king',
      'fire',
      'eclipse',
      'stellar',
      'nova',
    ]);
    expect(`${GUILD_FLAGS} ${guildDisplayName(choices[0].name)}`).toBe('🇲🇦 🇪🇬 『 A.L.F. ♛ ZERO 』');
  });

  it('position structure holds 20 seats and role/rank lists are never empty', () => {
    expect(ALL_POSITIONS).toHaveLength(20);
    expect(roleOptions([]).map((r) => r.key)).toEqual([
      'kingdom_founder',
      'vice_kingdom_founder',
      'emperor',
      'vice_emperor',
      'lord',
      'vice_lord',
      'marquis',
      'vice_marquis',
      'gorosei',
      'dream_lord',
      'vice_gorosei',
      'count',
      'vice_counts',
      'yonko',
      'quincy',
      'sinoso',
      'king',
      'vice_kings',
      'princes',
      'vice_princes',
      'admiral',
      'admin',
    ]);
    // The ladder stops at admiral.
    expect(rankOptions([])).toHaveLength(8);
    expect(rankOptions([]).at(-1)?.name_ar).toBe('أدميرال');
    // Database rows win over the on-device list.
    const dbRole = [{ id: 'x', key: 'admin', name_ar: 'أدمن', name_en: 'Admin', level: 5 }];
    expect(roleOptions(dbRole).map((r) => r.key)).toContain('vice_kingdom_founder');
    // The programmers are never grantable from the panel.
    const dbVice = [
      { id: 'y', key: 'vice_founder', name_ar: 'نائب المؤسس', name_en: 'Vice Founder', level: 1 },
    ];
    expect(roleOptions(dbVice).map((r) => r.key)).not.toContain('vice_founder');
  });

  it('branch admin, role and rank grants persist on the device', () => {
    setBranchAdmin('zero', 'بطل المملكة', false);
    setBranchAdmin('zero', 'بطل المملكة', false);
    expect(branchAdmins('zero')).toEqual(['بطل المملكة']);
    expect(isBranchAdmin('بطل المملكة', 'zero')).toBe(true);
    expect(isBranchAdmin('بطل المملكة', 'king')).toBe(false);
    setBranchAdmin('zero', 'بطل المملكة', true);
    expect(branchAdmins('zero')).toEqual([]);

    setLocalRole('بطل المملكة', 'admin', false);
    expect(localRolesFor('بطل المملكة')).toEqual(['admin']);
    setLocalRole('بطل المملكة', 'admin', true);
    expect(localRolesFor('بطل المملكة')).toEqual([]);

    setLocalRank('بطل المملكة', 'local-rank-8');
    expect(localRankFor('بطل المملكة')?.name_ar).toBe('أدميرال');
  });

  it('admin panel selects list branches and positions, and a grant sticks', async () => {
    await registerLocal({
      username: 'مساعد الملك',
      email: '',
      nickname: '',
      guildSlug: 'zero',
      language: 'ar',
      password: 'kingdom-pass-1',
    });
    render(<Admin />);

    // Branch-admins select: placeholder + the seven sections.
    const branchSelects = await screen.findAllByLabelText('القسم');
    const branchSelect = branchSelects[0] as HTMLSelectElement;
    await waitFor(() => expect(branchSelect.options.length).toBe(7));
    expect(branchSelect.options[1].textContent).toContain('『 A.L.F. ♛ ZERO 』');
    expect(branchSelect.options[6].textContent).toContain('NOVA');

    // Administrative-positions select lists the seats, not just "المنصب".
    const roleSelect = screen.getAllByLabelText('المنصب')[0] as HTMLSelectElement;
    await waitFor(() => expect(roleSelect.options.length).toBe(23));
    expect([...roleSelect.options].map((o) => o.textContent)).toContain('أدمن');

    // Kingdom positions select lists all 20 seats.
    const positionSelects = screen.getAllByLabelText('المنصب') as HTMLSelectElement[];
    const kingdomPositions = positionSelects.find((s) => s.options.length === 20);
    expect(kingdomPositions).toBeTruthy();

    // Grant branch admin locally and see the chip + stored value.
    fireEvent.change(branchSelect, { target: { value: 'official-zero' } });
    const nameInputs = screen.getAllByLabelText('اسم مستخدم العضو');
    fireEvent.change(nameInputs[1], { target: { value: 'مساعد الملك' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة أدمن للفرع' }));
    expect(await screen.findByText(/🛡️ مساعد الملك/)).toBeInTheDocument();
    expect(branchAdmins('zero')).toEqual(['مساعد الملك']);
    expect(await screen.findByText('تم التنفيذ.')).toBeInTheDocument();
  });

  it('skill stages are capped by the card width in CSS', () => {
    const css = readFileSync('src/styles/index.css', 'utf8');
    expect(css).toContain('.skill-game {\n  justify-items: stretch;\n}');
    expect(css).toMatch(/\.goal-3d,\n\.power-wrap,[\s\S]*?max-width: 100%;/);
    expect(css).toContain('margin-inline: auto;');
    expect(css).not.toMatch(/width:\s*100vw/);
  });
});
