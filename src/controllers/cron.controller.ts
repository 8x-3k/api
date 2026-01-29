import { Request, Response } from 'express';
import { BaseController } from './base.controller';
import { OrderModel, PlaylistModel, UserModel } from '../models';
import { CommonUtils } from '../utils/common.utils';

export class CronController extends BaseController {
  commonUtils = new CommonUtils();

  cleanDB = async (req: Request, res: Response) => {
    try {
      const limit = req.body.limit || 10;
      const dt = new Date();
      dt.setMonth(dt.getMonth() - 1);
      const formatted = this.commonUtils.formatTime('Y-m-d H:i:s', dt);
      const users = await UserModel.find(
        {
          $and: [{ is_paid: false }, { is_disputed: { $ne: true } }, { expire_date: { $lte: formatted } }],
        },
        null,
        {
          sort: { created_at: 1 },
          skip: 0,
          limit,
        }
      );
      const userIds = users.map((it) => it._id.toString());
      const playlistDeleted = await PlaylistModel.deleteMany({ user_id: { $in: userIds } });
      const orderDeleted = await OrderModel.deleteMany({ user_id: { $in: userIds } });
      const userDeleted = await UserModel.deleteMany({ _id: { $in: userIds } });

      return res.json({
        users: userDeleted.n,
        playlists: playlistDeleted.n,
        orders: orderDeleted.n,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };
}

export const cronController = new CronController();
