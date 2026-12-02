export type ProfileMode =
  | 'dating'
  | 'friends'
  | 'study_buddy'
  | 'organizations';

export interface UserProfile {
  bio?: string | null;
  id: string;
  mode: ProfileMode;
  displayName: string;
  isActive: boolean;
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

  if (response.status === 204) return null;

  if (!data) {
    throw new Error('The server returned an unexpected response.');
  }

  return data;
}

export async function getProfiles(): Promise<UserProfile[]> {
  const data = await request('/api/profiles');
  return data.profiles.map(
    (profile: Omit<UserProfile, 'isActive'> & {
      isActive: boolean | number;
    }) => ({
      ...profile,
      isActive: Boolean(profile.isActive),
    }),
  );
}

export async function saveProfileBio(profileId: string, bio: string): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');
  await request(`/api/profiles/${encodeURIComponent(profileId)}/bio`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ bio }),
  });
}

export async function createProfile(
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
      mode
    }),
  });

  return {
    ...data.profile,
    isActive: true,
  };
}

export async function deleteProfile(profileId: string): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  await request(`/api/profiles/${encodeURIComponent(profileId)}`, {
    method: 'DELETE',
    headers: {
      'X-CSRF-Token': csrfToken,
    },
  });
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

export async function removeProfileInterest(
  profileId: string,
  interestId: string,
): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  await request(
    `/api/profiles/${encodeURIComponent(profileId)}/interests/${encodeURIComponent(interestId)}`,
    {
      method: 'DELETE',
      headers: {
        'X-CSRF-Token': csrfToken,
      },
    },
  );
}

export async function addProfileArtist(
  profileId: string,
  externalId: string,
): Promise<SavedInterest> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/interests/artist`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ externalId }),
    },
  );

  return data.interest;
}

export async function addProfileMovie(
  profileId: string,
  externalId: string,
): Promise<SavedInterest> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/interests/movie`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ externalId }),
    },
  );

  return data.interest;
}

export async function addProfileBook(
  profileId: string,
  externalId: string,
): Promise<SavedInterest> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/interests/book`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ externalId }),
    },
  );

  return data.interest;
}

export type Gender = 'man' | 'woman' | 'other';

export interface AccountDetails {
  email: string;
  displayName: string | null;
  phoneNumber: string | null;
  profileEmail: string | null;
  age: number | null;
  birthDate: string | null;
  gender: Gender | null;
  smokes: boolean | null;
  drinks: boolean | null;
}

export async function getAccountDetails(): Promise<AccountDetails> {
  const data = await request('/api/profiles/details');
  return data.details;
}

export interface SaveAccountDetailsInput {
  gender: Gender;
  displayName?: string;
  phoneNumber?: string;
  profileEmail?: string;
  birthDate?: string | null;
  smokes?: boolean | null;
  drinks?: boolean | null;
}

export async function saveAccountDetails(
  input: Gender | SaveAccountDetailsInput,
): Promise<AccountDetails> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const details = typeof input === 'string'
    ? { gender: input }
    : input;

  const data = await request('/api/profiles/details', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify(details),
  });

  return data.details;
}

export interface DiscoveryInterest {
  id: string;
  slug: string;
  name: string;
  kind: string;
  isShared: boolean;
  imageUrl: string | null;
  authors: string[];
  firstPublishYear: number | null;
  releaseDate: string | null;
}

export interface DiscoveryCandidate {
  sharedCourses: Pick<SavedCourse, 'id' | 'courseCode' | 'title'>[];
  socialLinks?: DiscoverySocialLink[];
  isDemo: boolean;
  age: number | null;
  profileId: string;
  displayName: string;
  score: number;
  meaningfulPairs: number;
  distanceMiles: number | null;
  includedBy: 'threshold' | 'interest_override';
  matchedOverrides: string[];
  sharedInterests: string[];
  bio: string;
  photoUrl: string | null;
  photoUrls: string[];
  interests: DiscoveryInterest[];
}

export interface ProfilePhoto {
  id: string;
  position: number;
  url: string;
}

export async function getProfilePhotos(profileId: string, scope: 'profiles' | 'club-media' = 'profiles'): Promise<ProfilePhoto[]> {
  const data = await request(`/api/${scope}/${encodeURIComponent(profileId)}/photos`);
  return data.photos;
}

export async function uploadProfilePhoto(profileId: string, file: File, scope: 'profiles' | 'club-media' = 'profiles'): Promise<ProfilePhoto> {
  const { csrfToken } = await request('/api/auth/csrf');
  const form = new FormData();
  form.append('photo', file);
  const data = await request(`/api/${scope}/${encodeURIComponent(profileId)}/photos`, {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: form,
  });
  return data.photo;
}

export async function deleteProfilePhoto(profileId: string, photoId: string, scope: 'profiles' | 'club-media' = 'profiles'): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');
  await request(`/api/${scope}/${encodeURIComponent(profileId)}/photos/${encodeURIComponent(photoId)}`, {
    method: 'DELETE',
    headers: { 'X-CSRF-Token': csrfToken },
  });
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

export interface ProfileDecisionResult {
  matched: boolean;
  matchId?: string | null;
  skipped?: boolean;
}

export async function saveProfileDecision(
  profileId: string,
  targetProfileId: string,
  decision: 'connect' | 'skip',
): Promise<ProfileDecisionResult> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  return request(
    `/api/profiles/${encodeURIComponent(profileId)}/decision`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ targetProfileId, decision }),
    },
  );
}

export async function reportProfile(
  profileId: string,
  reason: string,
  comment: string,
): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');
  if (typeof csrfToken !== 'string') throw new Error('Unable to prepare the request. Please try again.');
  await request(`/api/profiles/${encodeURIComponent(profileId)}/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ reason, comment }),
  });
}

export interface AdminAccount {
  userId: string;
  email: string;
  profileId: string | null;
  mode: ProfileMode | null;
  displayName: string | null;
}

export interface AdminReport {
  id: string;
  profileId: string;
  mode: ProfileMode;
  displayName: string;
  reporterEmail: string;
  reason: string;
  comment: string | null;
  createdAt: string;
}

export interface AdminProfile {
  photoUrls: string[];
  profileId: string;
  mode: ProfileMode;
  displayName: string;
  gender: string | null;
  age: number | null;
  bio: string | null;
  email: string;
  interests: string[];
}

async function adminMutation(path: string, method: 'DELETE') {
  const { csrfToken } = await request('/api/auth/csrf');
  if (typeof csrfToken !== 'string') throw new Error('Unable to prepare the request. Please try again.');
  await request(path, { method, headers: { 'X-CSRF-Token': csrfToken } });
}

export async function getAdminAccounts(): Promise<AdminAccount[]> {
  const data = await request('/api/admin/accounts');
  return data.accounts;
}

export async function getAdminReports(): Promise<AdminReport[]> {
  const data = await request('/api/admin/reports');
  return data.reports;
}

export async function getAdminProfile(profileId: string): Promise<AdminProfile> {
  const data = await request(`/api/admin/profiles/${encodeURIComponent(profileId)}`);
  return data.profile;
}

export async function deleteAdminProfile(profileId: string): Promise<void> {
  await adminMutation(`/api/admin/profiles/${encodeURIComponent(profileId)}`, 'DELETE');
}

export async function dismissAdminReport(reportId: string): Promise<void> {
  await adminMutation(`/api/admin/reports/${encodeURIComponent(reportId)}`, 'DELETE');
}

export interface ProfileMatch {
  sharedCourses: Pick<SavedCourse, 'id' | 'courseCode' | 'title'>[];
  socialLinks?: DiscoverySocialLink[];
  isDemo: boolean;
  photoUrl: string | null;
  photoUrls: string[];
  interests: DiscoveryInterest[];
  score: number;
  age: number | null;
  bio: string | null;
  matchId: string;
  profileId: string;
  displayName: string;
  mode: ProfileMode;
  matchedAt: string;
}

export async function getProfileMatches(
  profileId: string,
): Promise<ProfileMatch[]> {
  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/matches`,
  );

  return data.matches;
}

export interface ChatMessage {
  id: string;
  senderProfileId: string;
  clientMessageId: string;
  body: string;
  createdAt: string;
}

export interface MessageHistory {
  myProfileId: string;
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: string;
}

export async function getMatchMessages(
  matchId: string,
  after = '0',
): Promise<MessageHistory> {
  return request(
    `/api/matches/${encodeURIComponent(matchId)}/messages` +
      `?after=${encodeURIComponent(after)}`,
  );
}

export async function sendMatchMessage(
  matchId: string,
  body: string,
  clientMessageId: string,
): Promise<ChatMessage> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/matches/${encodeURIComponent(matchId)}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        body,
        clientMessageId,
      }),
    },
  );

  return data.message;
}

export interface ProfileConversation {
  matchId: string;
  profileId: string;
  displayName: string;
  mode: ProfileMode;
  lastMessage: string;
  lastMessageAt: string;
  lastSenderProfileId: string;
}

export async function getProfileConversations(
  profileId: string,
): Promise<ProfileConversation[]> {
  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/conversations`,
  );

  return data.conversations;
}

export async function unmatchProfile(matchId: string): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  await request(
    `/api/matches/${encodeURIComponent(matchId)}/unmatch`,
    {
      method: 'POST',
      headers: {
        'X-CSRF-Token': csrfToken,
      },
    },
  );
}

export async function blockMatchedUser(matchId: string): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  await request(
    `/api/matches/${encodeURIComponent(matchId)}/block`,
    {
      method: 'POST',
      headers: {
        'X-CSRF-Token': csrfToken,
      },
    },
  );
}


export type LifestylePreference = 'any' | 'yes' | 'no';
export type GenderPreference = 'men' | 'women' | 'everyone';

export interface ProfilePreferences {
  smokingPreference: LifestylePreference;
  drinkingPreference: LifestylePreference;
  genderPreference: GenderPreference;
  minAge: number | null;
  maxAge: number | null;
  maxDistanceMiles: number | null;
}

export async function getProfilePreferences(
  profileId: string,
): Promise<ProfilePreferences> {
  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/preferences`,
  );

  return data.preferences;
}

export async function saveProfilePreferences(
  profileId: string,
  preferences: Partial<ProfilePreferences>,
): Promise<ProfilePreferences> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/preferences`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify(preferences),
    },
  );

  return data.preferences;
}

export async function saveAccountLocation(
  latitude: number,
  longitude: number,
): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  await request('/api/profiles/location', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ latitude, longitude }),
  });
}

export async function setProfileActive(
  profileId: string,
  isActive: boolean,
): Promise<boolean> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ isActive }),
    },
  );

  return data.isActive;
}

export interface SavedCourse {
  id: string;
  institutionCode: string;
  courseCode: string;
  title: string;
  credits: string;
  catalogYear: string;
}

export async function getProfileCourses(
  profileId: string,
): Promise<SavedCourse[]> {
  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/courses`,
  );

  return data.courses;
}

export async function addProfileCourse(
  profileId: string,
  courseId: string,
): Promise<SavedCourse> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  const data = await request(
    `/api/profiles/${encodeURIComponent(profileId)}/courses`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ courseId }),
    },
  );

  return data.course;
}

export async function removeProfileCourse(
  profileId: string,
  courseId: string,
): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');

  if (typeof csrfToken !== 'string') {
    throw new Error('Unable to prepare the request. Please try again.');
  }

  await request(
    `/api/profiles/${encodeURIComponent(profileId)}/courses/${encodeURIComponent(courseId)}`,
    {
      method: 'DELETE',
      headers: {
        'X-CSRF-Token': csrfToken,
      },
    },
  );
}
export type SocialProvider = 'instagram' | 'linkedin' | 'github' | 'discord';

export interface DiscoverySocialLink {
  provider: SocialProvider;
  url: string;
}

export interface SocialConnections {
  connections: { provider: SocialProvider; displayName: string | null; discoveryUrl: string | null }[];
  availableProviders: SocialProvider[];
}

export async function getSocialConnections(): Promise<SocialConnections> {
  return request('/api/social-connections');
}

export async function startSocialConnection(provider: SocialProvider): Promise<string> {
  const { csrfToken } = await request('/api/auth/csrf');
  const { authorizationUrl } = await request('/api/social-connections/' + provider + '/start', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
  });
  return authorizationUrl;
}

export async function removeSocialConnection(provider: SocialProvider): Promise<void> {
  const { csrfToken } = await request('/api/auth/csrf');
  await request('/api/social-connections/' + provider, {
    method: 'DELETE',
    headers: { 'X-CSRF-Token': csrfToken },
  });
}

export async function setSocialDiscoveryLink(
  provider: SocialProvider,
  show: boolean,
  profileUrl: string,
): Promise<string | null> {
  const { csrfToken } = await request('/api/auth/csrf');
  const { discoveryUrl } = await request('/api/social-connections/' + provider + '/discovery', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ show, profileUrl }),
  });
  return discoveryUrl;
}
