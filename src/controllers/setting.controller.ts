import { Request, Response } from 'express';
import { config } from '../config';
import { BaseController } from './base.controller';
import { SettingService } from '../services/setting.service';

export class SettingController extends BaseController {
  service = new SettingService();

  create = async (req: Request, res: Response) => {
    const key = req.body.key;
    const value = req.body.value;

    return this.service.create(key, value).then((item) =>
      res.json({
        status: true,
        data: item,
      })
    );
  };

  update = async (req: Request, res: Response) => {
    const key = req.body.key;
    const value = req.body.value;

    return this.service
      .getByKey(key)
      ?.then((item) => {
        item.value = value;
        return item.save();
      })
      .then((item) =>
        res.json({
          status: true,
          data: item,
        })
      );
  };

  getGeneralAppSettings = async (req: Request, res: Response) => {
    try {
      return Promise.all([this.service.getGeneral(), this.service.getAppPrice()]).then(([setting, price]) =>
        res.json({
          status: true,
          message: 'Success',
          data: {
            name: setting?.appName,
            price,
          },
        })
      );
    } catch (error) {
      return res.status(400).json({
        status: true,
        message: 'Something went wrong',
        details: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  getPaymentStatus = async (req: Request, res: Response) => {
    const { stripe, paypal } = config.payment;
    const setting = await this.service.getGeneral();
    return res.json({
      price: setting?.price!,
      currency: setting?.currency,
      paypal: false, // !!paypal.client && !!paypal.secret,
      stripe: !!stripe.secret,
      cielo: true,
    });
  };
}

export const settingController = new SettingController();
