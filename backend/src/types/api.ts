export interface ApiSuccess<T> {
  code: 0
  message: string
  data: T
}

export interface ApiFailure {
  code: number
  message: string
  data: null
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = status,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}
