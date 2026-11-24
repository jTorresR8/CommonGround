export interface User {
  id: string;
  email: string;
  role: 'member' | 'admin';
}

async function authRequest(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(`/api/auth${path}`, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    throw new Error('Unable to reach the server. Please try again.');
  }

  return response;
}

async function checkResponse(response: Response): Promise<void> {
  if (response.ok) return;

  const data = await response.json().catch(() => null);

  throw new Error(typeof data?. error === 'string' ? data.error : 'Unable to complete the request. Please try again.');
}

async function postWithCrsf(path: string, body?: {email: string; password: string},): Promise<Response> {
  const tokenResponse = await authRequest('/csrf');
  await checkResponse(tokenResponse);

  const { csrfToken } = await tokenResponse.json();

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const response = await authRequest(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  await checkResponse(response);

  return response;
}

export async function getCurrentUser(): Promise<User | null> {
    const response = await authRequest('/me');
    if (response.status === 401) return null;

    await checkResponse(response);
    const data = await response.json();
    return data.user as User;
}

export async function login(email: string, password: string): Promise<User> {
  const response = await postWithCrsf('/login', { email: email.trim(), password,
  });

  const data = await response.json();
  return data.user as User;
}

export async function adminLogin(email: string, password: string): Promise<User> {
  const response = await postWithCrsf('/admin-login', { email: email.trim(), password });
  const data = await response.json();
  return data.user as User;
}

export async function register(
email: string, password: string): Promise<void> {
  await postWithCrsf('/register', { email: email.trim(), password });
}

export async function logout(): Promise<void> {
  await postWithCrsf('/logout');
}
