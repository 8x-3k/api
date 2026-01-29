import adminControllers from './admin';
import { adminController } from './admin.cms.controller';
import { backupController } from './backup.controller';
import { cronController } from './cron.controller';
import { downloadController } from './download.controller';
import { newsController } from './news.controller';
import { orderController } from './order.controller';
import { paypalController } from './paypal.controller';
import { playlistAppController } from './playlist.app.controller';
import { playlistWebController } from './playlist.web.controller';
import { settingController } from './setting.controller';
import { stripeController } from './stripe.controller';
import { userController } from './user.controller';
import { webappController } from './webapp.controller';

export default {
  admin: adminControllers,
  adminCMS: adminController,
  backup: backupController,
  cron: cronController,
  download: downloadController,
  news: newsController,
  order: orderController,
  paypal: paypalController,
  playlistApp: playlistAppController,
  playlistWeb: playlistWebController,
  settings: settingController,
  stripe: stripeController,
  user: userController,
  webapp: webappController,
};
