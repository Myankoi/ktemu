import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AUTH_ME_KEY } from '../auth/hooks'
import {
  createItem,
  fetchItemDetail,
  fetchLostMatches,
  fetchMyItems,
  fetchPublicItems,
  flagItem,
  searchItems,
  updateItemStatus,
  type PublicItemsQuery,
} from './api'

export const MY_ITEMS_KEY = ['items', 'me'] as const

export function useMyItems(enabled = true) {
  return useQuery({
    queryKey: MY_ITEMS_KEY,
    queryFn: fetchMyItems,
    enabled,
  })
}

export function useCreateItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createItem,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MY_ITEMS_KEY })
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_KEY })
    },
  })
}

export function useUpdateItemStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'open' | 'archived' }) =>
      updateItemStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MY_ITEMS_KEY })
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_KEY })
    },
  })
}

export function usePublicItems(params: PublicItemsQuery) {
  return useQuery({
    queryKey: ['items', 'public', params],
    queryFn: () => fetchPublicItems(params),
  })
}

export function useSearchItems() {
  return useMutation({
    mutationFn: searchItems,
  })
}

export function useItemDetail(itemId: string | undefined) {
  return useQuery({
    queryKey: ['items', 'detail', itemId],
    queryFn: () => fetchItemDetail(itemId!),
    enabled: Boolean(itemId),
  })
}

export function useLostMatches(itemId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['items', 'matches', itemId],
    queryFn: () => fetchLostMatches(itemId!),
    enabled: Boolean(itemId) && enabled,
  })
}

export function useFlagItem() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      flagItem(id, reason),
  })
}

