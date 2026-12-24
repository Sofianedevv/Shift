import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

describe('parseEnv', () => {
  it('applique le port par défaut et convertit les valeurs', () => {
    expect(parseEnv({})).toEqual({ API_PORT: 3101 });
    expect(parseEnv({ API_PORT: '4000' })).toEqual({ API_PORT: 4000 });
  });

  it.each(['', 'abc', '70000'])('refuse le port "%s" en nommant la variable', (port) => {
    expect(() => parseEnv({ API_PORT: port })).toThrow(/API_PORT/);
  });
});
