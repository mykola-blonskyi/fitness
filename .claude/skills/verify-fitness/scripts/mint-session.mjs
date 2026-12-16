// Prints a fitness.session-token value for the verification stack.
// Run through `stack.sh cookie` - module resolution needs cwd=frontend/.
import { encode } from 'next-auth/jwt';

const sub = process.env.VERIFY_SUB;
const email = process.env.VERIFY_EMAIL;
const maxAge = 60 * 60 * 24;

process.stdout.write(
  await encode({
    token: { identitySub: sub, sub, email, name: 'Verify User' },
    secret: process.env.AUTH_SECRET,
    salt: 'fitness.session-token',
    maxAge,
  }),
);
