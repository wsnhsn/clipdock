export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public field?: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export const unavailable = () =>
  new ApiError(
    404,
    'CLIP_UNAVAILABLE',
    'Clipboard unavailable. Check the code. Its time may have run out, or it may have been received once or deleted.',
  );
