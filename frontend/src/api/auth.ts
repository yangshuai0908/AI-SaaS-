import { apiRequest } from './request'

export interface AuthUser {
  id: string
  email: string
  createdAt: string
}

export interface AuthCredentials {
  email: string
  password: string
}

export function getCurrentUser(): Promise<AuthUser | null> {
  return apiRequest<{ user: AuthUser | null }>({ url: '/auth/session', method: 'GET' }).then((data) => data.user)
}

export function registerUser(input: AuthCredentials): Promise<AuthUser> {
  return apiRequest<AuthUser>({ url: '/auth/register', method: 'POST', data: input })
}

export function loginUser(input: AuthCredentials): Promise<AuthUser> {
  return apiRequest<AuthUser>({ url: '/auth/login', method: 'POST', data: input })
}

export function logoutUser(): Promise<{ loggedOut: boolean }> {
  return apiRequest<{ loggedOut: boolean }>({ url: '/auth/logout', method: 'POST' })
}

export function updatePassword(currentPassword: string, newPassword: string): Promise<{ changed: boolean }> {
  return apiRequest<{ changed: boolean }>({
    url: '/auth/password',
    method: 'POST',
    data: { currentPassword, newPassword },
  })
}
