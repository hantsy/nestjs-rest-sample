import { registerAs } from '@nestjs/config';

export default registerAs('sendgrid', () => ({
  apiKey: process.env.SENDGRID_API_KEY || 'SG.test',
  from: process.env.SENDGRID_FROM || 'no-reply@example.com',
}));
