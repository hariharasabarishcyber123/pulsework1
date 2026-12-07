// JWT settings - the secret MUST come from the environment (.env), never hard-coded
const tokenLifetimeSeconds = 15 * 60;

const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32 || /^(your_|change_this|replace_with)/i.test(secret)) {
    throw new Error('JWT_SECRET must be a non-placeholder random value of at least 32 bytes');
  }
  return secret;
};

module.exports = {
  getSecret,
  tokenLifetimeSeconds,
};
