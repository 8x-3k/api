import { adminBasicController } from './basic.controller';
import { adminConfigController } from './config.controller';
import { adminCreditController } from './credit.controller';
import { adminDeviceController } from './device.controller';
import { adminDomainController } from './domain.controller';
import { adminNewsController } from './news.controller';
import { adminOrderController } from './order.controller';
import { adminPlaylistController } from './playlist.controller';
import { adminResellerController } from './reseller.controller';
import { adminReseller2Controller } from './reseller2.controller';
import { adminStatController } from './stat.controller';
import { adminSupportController } from './support.controller';

export default {
  basic: adminBasicController,
  config: adminConfigController,
  credit: adminCreditController,
  device: adminDeviceController,
  domain: adminDomainController,
  news: adminNewsController,
  order: adminOrderController,
  playlist: adminPlaylistController,
  reseller: adminResellerController,
  reseller2: adminReseller2Controller,
  stat: adminStatController,
  support: adminSupportController,
};
