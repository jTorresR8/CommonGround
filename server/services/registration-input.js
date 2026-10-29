function validateRegistration(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Provide an email and password.' };
  }

  // Only accept fields registration actually supports.
  const allowedFields = new Set(['email', 'password']);

  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return { error: 'Registration only accepts email and password.' };
  }

  if (typeof body.email !== 'string') {
    return { error: 'Provide a valid email address.' };
  }

  const email = body.email.trim().toLowerCase();

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return { error: 'Provide a valid email address.' };
  }

  if (
    typeof body.password !== 'string' ||
    body.password.length < 15 ||
    body.password.length > 128
  ) {
    return { error: 'Password must be between 15 and 128 characters.' };
  }

  return {
    email,
    password: body.password,
  };
}

module.exports = { validateRegistration };