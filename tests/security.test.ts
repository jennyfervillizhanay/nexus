import { describe, it, expect } from 'vitest';
import { encrypt, decrypt } from '../backend/src/security';
describe.skipIf(process.env.NEXUS_TEST_MODE !== 'true')(
  'Secretos con la clave temporal aislada',
  () => {
    it('cifra con IV aleatorio, permite descifrado y rechaza alteraciones', () => {
      const value = { adapter: 'local', secret: 'valor-sintetico' };
      const a = encrypt(value),
        b = encrypt(value);
      expect(a).not.toBe(b);
      expect(a).not.toContain(value.secret);
      expect(decrypt(a)).toEqual(value);
      const parts = a.split('.');
      parts[1] = (parts[1][0] === '0' ? '1' : '0') + parts[1].slice(1);
      expect(() => decrypt(parts.join('.'))).toThrow();
    });
  },
);
