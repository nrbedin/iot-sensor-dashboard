import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { describeError } from './errors';

describe('describeError', () => {
  it('translates known API messages', () => {
    expect(describeError(new ApiError(400, 'min must be less than or equal to max'))).toBe(
      'O mínimo precisa ser menor ou igual ao máximo.',
    );
  });

  it.each([
    [400, 'querystring/limit must be <= 5000', 'A API recusou os valores enviados.'],
    [404, 'Route GET /x not found', 'A API não encontrou o que foi pedido.'],
    [503, 'Something went wrong', 'A API teve um problema. Tente de novo em instantes.'],
    [418, 'teapot', 'A API respondeu com erro 418.'],
  ])('falls back by status %i', (status, message, text) => {
    expect(describeError(new ApiError(status, message))).toBe(text);
  });

  it('explains network failures', () => {
    expect(describeError(new TypeError('Failed to fetch'))).toBe(
      'Sem conexão com a API. Confira se ela está rodando.',
    );
  });
});
