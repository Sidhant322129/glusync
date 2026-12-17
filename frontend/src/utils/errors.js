import axios from 'axios';

/**
 * Extracts a safe, user-facing error message and metadata from an Axios error.
 * Never exposes stack traces, SQL errors, or credentials.
 * @param {unknown} error
 * @returns {{ message: string, status: number | null, isCanceled: boolean, isNetworkError: boolean }}
 */
export function extractApiError(error) {
  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return {
      message: '',
      status: null,
      isCanceled: true,
      isNetworkError: false,
    };
  }

  if (!error?.response) {
    return {
      message: 'Unable to connect. Please check your connection and try again.',
      status: null,
      isCanceled: false,
      isNetworkError: true,
    };
  }

  const { status, data } = error.response;
  const serverMessage =
    typeof data?.message === 'string' && data.message.trim()
      ? data.message.trim()
      : typeof data?.error === 'string' && data.error.trim()
        ? data.error.trim()
        : '';

  if (status === 401) {
    return {
      message: serverMessage || 'Your session has expired. Please log in again.',
      status,
      isCanceled: false,
      isNetworkError: false,
    };
  }

  if (status === 429) {
    return {
      message: serverMessage || 'Too many requests. Please wait a moment and try again.',
      status,
      isCanceled: false,
      isNetworkError: false,
    };
  }

  if (status >= 500) {
    return {
      message: 'Something went wrong on the server. Please try again.',
      status,
      isCanceled: false,
      isNetworkError: false,
    };
  }

  return {
    message: serverMessage || 'Request could not be completed.',
    status,
    isCanceled: false,
    isNetworkError: false,
  };
}
