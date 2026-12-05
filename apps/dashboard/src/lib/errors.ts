import { ApiError } from '../api/client';

/** API messages (in English, like the API contract) shown to people in Portuguese. */
const KNOWN_MESSAGES: Record<string, string> = {
  'min must be less than or equal to max': 'O mínimo precisa ser menor ou igual ao máximo.',
  'from must be before to': 'O início do período precisa ser antes do fim.',
};

/** A message in Portuguese for any error coming from the API or the network. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const known = KNOWN_MESSAGES[error.message];
    if (known) return known;
    if (error.status === 400) return 'A API recusou os valores enviados.';
    if (error.status === 404) return 'A API não encontrou o que foi pedido.';
    if (error.status >= 500) return 'A API teve um problema. Tente de novo em instantes.';
    return `A API respondeu com erro ${error.status}.`;
  }
  return 'Sem conexão com a API. Confira se ela está rodando.';
}
