const apiOrigin = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

export function apiUrl(path: string) {
  return apiOrigin + '/api' + path
}
