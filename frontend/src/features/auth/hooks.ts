import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchAuthMe,
  loginAccount,
  logoutAccount,
  registerAccount,
  updateAvatarMood,
} from './api'
import type { AuthMeResponse, TemuMoodName } from './types'

export const AUTH_ME_KEY = ['auth', 'me'] as const

export function useAuthMe() {
  return useQuery({
    queryKey: AUTH_ME_KEY,
    queryFn: fetchAuthMe,
    retry: false,
    staleTime: 60_000,
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: loginAccount,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_KEY })
    },
  })
}

export function useRegister() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: registerAccount,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_KEY })
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logoutAccount,
    onSuccess: () => {
      queryClient.setQueryData(AUTH_ME_KEY, null)
    },
  })
}

export function useUpdateMood() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (mood: TemuMoodName) => updateAvatarMood(mood),
    onSuccess: ({ user }) => {
      queryClient.setQueryData<AuthMeResponse | null>(AUTH_ME_KEY, (prev) =>
        prev ? { ...prev, user } : prev,
      )
    },
  })
}
