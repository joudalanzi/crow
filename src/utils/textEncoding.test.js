import { fixUtf8Mojibake, normalizeProfileFields } from './textEncoding';

// UTF-8 bytes of "مدير عام" misread as Latin-1
const MOJIBAKE_MANAGER = 'Ù\u0085Ø¯Ù\u008AØ± Ø¹Ø§Ù\u0085';

describe('fixUtf8Mojibake', () => {
  it('repairs Arabic UTF-8 misread as Latin-1', () => {
    expect(fixUtf8Mojibake(MOJIBAKE_MANAGER)).toBe('مدير عام');
  });

  it('leaves correct Arabic unchanged', () => {
    expect(fixUtf8Mojibake('مدير عام')).toBe('مدير عام');
  });

  it('leaves ASCII unchanged', () => {
    expect(fixUtf8Mojibake('super_admin@gharab.com')).toBe('super_admin@gharab.com');
  });
});

describe('normalizeProfileFields', () => {
  it('fixes name and maps phone to mobile', () => {
    const out = normalizeProfileFields({
      name: MOJIBAKE_MANAGER,
      phone: '0500000000',
    });
    expect(out.name).toBe('مدير عام');
    expect(out.mobile).toBe('0500000000');
  });
});
