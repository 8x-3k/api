import dotenv from 'dotenv';
import { DeviceUtilsBase } from '../utils/device.utils.base';
export * from './constants';

dotenv.config();

const deviceUtils = new DeviceUtilsBase();

export const config = {
  mongoUri: process.env.MONGODB_URI,
  dbBackup: process.env.DB_BACKUP,
  domain: process.env.APP_DOMAIN!,
  domain_ngrok: process.env.NGROK_DOMAIN || '',
  jwtPrivateKey: process.env.JWT_PRIVATE_KEY,
  jwtIssuer: process.env.JWT_ISSUER,
  payment: {
    stripe: {
      secret: process.env.STRIPE_SECRET_KEY || '',
      secondary: {
        symbol: 'SECOND',
        secret: process.env.STRIPE_SECRET_KEY_2 || '',
        appTypes: (process.env.STRIPE_APP_TYPES_2 || '').split(",").filter(it => !!it),
      }
    },
    paypal: {
      client: process.env.PAYPAL_CLIENT_ID || '',
      secret: process.env.PAYPAL_CLIENT_SECRET || '',
      mode: process.env.PAYPAL_MODE || '',
      lg: {
        client: process.env.PAYPAL_CLIENT_ID_LG || '',
        secret: process.env.PAYPAL_CLIENT_SECRET_LG || '',
      },
      second: {
        client: process.env.PAYPAL_CLIENT_ID_2 || '',
        secret: process.env.PAYPAL_CLIENT_SECRET_2 || '',
      },
    },
  },
  allAroundKey: process.env.ALL_AROUND_KEY || '987654',
  recaptchaKey: process.env.RECAPTCHA_KEY || '',
  siteType: process.env.SITE_TYPE || deviceUtils.SITE_9X,
  sendgridKey: process.env.SENDGRID_API_KEY || "",
};
