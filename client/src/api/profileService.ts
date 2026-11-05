export type ProfileMode =
  | 'dating'
  | 'friends'
  | 'study_buddy'
  | 'organizations';

export interface UserProfile {
  id: string;
  mode: ProfileMode;
  displayName: string;
}

async function request(path: string, options: RequestInit = {}) {
  let response: Response;

  try {
    response = await fetch(path, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    throw new Error('Unable to reach the server. Please try again.');
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Unable to complete the request.',
    );
  }

  if (!data) {
    throw new Error('The server returned an unexpected response.');
  }

  return data;
}

export async function getProfiles(): Promise<UserProfile[]> {
  const data = await request('/api/profiles');
  return data.profiles;
}

export async function createProfile(
  displayName: string,
  mode: ProfileMode,
): Promise<UserProfile> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request('/api/profiles', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      displayName: displayName.trim(),
      mode,
    }),
  });

  return data.profile;
}

export interface SavedInterest {
  id: string;
  slug: string;
  name: string;
  kind: string;
}

export async function getProfileInterests(
  profileId: string,
): Promise<SavedInterest[]> {
  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/interests`,
  );

  return data.interests;
}

export async function addProfileInterest(
  profileId: string,
  interestId: string,
): Promise<SavedInterest> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/interests`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ interestId }),
    },
  );

  return data.interest;
}

export type Gender = 'man' | 'woman' | 'other';

export interface AccountDetails {
  gender: Gender | null;
}

export async function getAccountDetails(): Promise<AccountDetails> {
  const data = await request('/api/profiles/details');
  return data.details;
}

export async function saveAccountDetails(
  gender: Gender,
): Promise<AccountDetails> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request('/api/profiles/details', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ gender }),
  });

  return data.details;
}

export interface DiscoveryCandidate {
  profileId: string;
  displayName: string;
  score: number;
  meaningfulPairs: number;
  distanceMiles: number | null;
  includedBy: 'threshold' | 'interest_override';
  matchedOverrides: string[];
  sharedInterests: string[];
}

export interface DiscoveryResponse {
  total: number;
  results: DiscoveryCandidate[];
  hasMore: boolean;
}

export async function getDiscovery(
  profileId: string,
  minimum: number,
): Promise<DiscoveryResponse> {
  return request(
    `/api/profiles/${encodeURIComponent(profileId)}/discovery?minimum=${minimum}`,
  );
}
