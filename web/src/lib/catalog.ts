// My products and services (§10b): the cards from the server.
import { api } from '@/lib/api';
import type { Card } from '@/lib/cards';

export const fetchCards = () => api<Card[]>('/api/catalog');

export const saveCard = (card: Omit<Card, 'id'>, id?: string) =>
  id ? api<Card>(`/api/catalog/${id}`, { method: 'PATCH', body: card }) : api<Card>('/api/catalog', { method: 'POST', body: card });

export const deleteCard = (id: string) => api<void>(`/api/catalog/${id}`, { method: 'DELETE' });
