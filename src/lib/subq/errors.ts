export class SubqApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "SubqApiError";
    this.status = status;
    this.code = code;
  }
}

export async function toSubqError(response: Response) {
  let message = `SubQ request failed with status ${response.status}.`;
  let code: string | undefined;

  try {
    const body = (await response.json()) as {
      error?: { message?: string; code?: string };
    };
    if (body.error?.message) {
      message = body.error.message;
    }
    code = body.error?.code;
  } catch {
    // Keep the generic message when the response is not JSON.
  }

  return new SubqApiError(message, response.status, code);
}
