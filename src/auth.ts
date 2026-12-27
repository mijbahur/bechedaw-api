import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { admin, jwt } from 'better-auth/plugins';
import { createAccessControl } from 'better-auth/plugins/access';
import {
  adminAc,
  defaultStatements,
  userAc,
} from 'better-auth/plugins/admin/access';
import { db } from './config/db.ts';
import { env } from './config/env.ts';

const accessControl = createAccessControl(defaultStatements);
const roles = {
  admin: accessControl.newRole(adminAc.statements),
  user: accessControl.newRole(userAc.statements),
  seller: accessControl.newRole(userAc.statements),
};

export const auth = betterAuth({
  database: mongodbAdapter(db),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.BETTER_AUTH_URL],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  user: {
    modelName: 'users',
    fields: {
      image: 'profileImage',
    },
    additionalFields: {
      accountType: {
        type: ['user', 'seller'],
        required: false,
        defaultValue: 'user',
        input: true,
        returned: false,
      },
      sellerStatus: {
        type: ['pending', 'approved', 'rejected', 'suspended'],
        required: false,
        input: false,
      },
    },
  },
  plugins: [
    admin({
      defaultRole: 'user',
      ac: accessControl,
      roles,
    }),
    jwt(),
  ],
  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const { accountType, ...userData } = user as typeof user & {
            accountType?: 'user' | 'seller';
          };
          if (accountType !== 'user' && accountType !== 'seller') {
            return { data: user };
          }
          return {
            data: {
              ...userData,
              role: accountType,
              ...(accountType === 'seller' ? { sellerStatus: 'pending' } : {}),
            },
          };
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (context) => {
      if (context.path !== '/sign-up/email') {
        return;
      }

      const password = context.body?.password;
      if (
        typeof password === 'string' &&
        (!/[A-Z]/.test(password) || !/[a-z]/.test(password))
      ) {
        throw new APIError('BAD_REQUEST', {
          message:
            'Password must include at least one uppercase and one lowercase letter.',
        });
      }
    }),
  },
});
