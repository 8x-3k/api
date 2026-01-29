import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { CREDIT_CHANGE_REASON, PAYMENT_APPLE } from '../config';
import { BaseController } from './base.controller';
import { AdminModel, CreditModel, OrderModel, UserModel } from '../models';
import { UserService } from '../services/user.service';
import { SecurityUtils } from '../utils/security.utils';

export class MigrationController extends BaseController {
  securityUtils = new SecurityUtils();
  userService = new UserService();

  updateAppTypeOfCreditChange = async (req: Request, res: Response) => {
    console.log('[CreditChange.app_type] before getting users');
    const users = await UserModel.find();
    console.log('[CreditChange.app_type] got users');
    const userMap: any = {};
    users.forEach((user) => {
      userMap[user._id.toString()] = user.app_type;
    });
    console.log('[CreditChange.app_type] generated user map');
    const creditChanges = await CreditModel.find({
      $and: [{ app_type: { $exists: false } }, { reason: CREDIT_CHANGE_REASON.ACTIVATION }],
    });
    console.log('[CreditChange.app_type] got credit changes', creditChanges.length);

    const batch = 100;
    const nBatch = Math.floor(creditChanges.length / batch) + 1;
    for (let i = 0; i < nBatch; i++) {
      const startIdx = i * batch;
      const endIdx = Math.min((i + 1) * batch, creditChanges.length);
      await Promise.all(
        creditChanges.slice(startIdx, endIdx).map((change) => {
          if (change.to_user_id && userMap[change.to_user_id]) {
            change.app_type = userMap[change.to_user_id];
          }
          return change.save();
        })
      );
      console.log(`[Credit Change] updated ${startIdx + 1}-${endIdx}`);
    }
    return res.json({
      status: true,
      message: 'success',
      total: creditChanges.length,
    });
  };

  updateAppTypeOfCreditChangeV2 = async (req: Request, res: Response) => {
    const batch = 1000;
    const query = {
      $and: [{ app_type: '' }, { reason: CREDIT_CHANGE_REASON.ACTIVATION }],
    };
    const totalCount = await CreditModel.countDocuments(query);
    const nBatch = Math.floor(totalCount / batch) + 1;
    for (let i = 0; i < nBatch; i++) {
      const skip = 0;
      const limit = batch;
      const changes = await CreditModel.find(query, null, {
        sort: { created_at: 1 },
        limit,
        skip,
      });
      const userIds = changes.map((c) => c.to_user_id).filter((it) => !!it);
      const users = await UserModel.find({ _id: { $in: userIds.map((id) => mongoose.Types.ObjectId(id)) } });
      const appTypeMap: any = {};
      users.forEach((u) => {
        appTypeMap[u._id.toString()] = u.app_type;
      });
      await Promise.all(
        changes.map((change) => {
          if (change.to_user_id && appTypeMap[change.to_user_id]) {
            change.app_type = appTypeMap[change.to_user_id];
          }
          return change.save();
        })
      );
      console.log(`[Change.app_type] updated ${i * batch}-${i * batch + changes.length}`);
    }
    console.log('[Change.app_type] Migration finished!');
    return res.json({
      status: true,
      total: totalCount,
    });
  };

  fixPrevApplePay = async (req: Request, res: Response) => {
    return OrderModel.find({ payment: 'APPLY_PAY' })
      .then((orders) =>
        Promise.all(
          orders.map((order) => {
            order.payment = PAYMENT_APPLE;
            return order.save();
          })
        )
      )
      .then((orders) =>
        res.json({
          status: true,
          message: 'success',
          n: orders.length,
        })
      );
  };

  mergeSupportReseller = async (req: Request, res: Response) => {
    const usernameFrom = 'iboproadmin0918';
    const usernameTo = 'rch64';

    const adminFrom = await AdminModel.findOne({ username: usernameFrom });
    const adminTo = await AdminModel.findOne({ username: usernameTo });

    const updatedAdmins = await AdminModel.updateMany(
      { master: adminFrom?._id.toString() },
      { $set: { master: adminTo?._id.toString() } }
    );
    const updatedUsers = await UserModel.updateMany(
      { admin: adminFrom?._id.toString() },
      { $set: { admin: adminTo?._id.toString() } }
    );
    return res.json({
      status: true,
      message: 'success',
      updatedAdmins,
      updatedUsers,
    });
  };

  moveResellersToBrazil = async (req: Request, res: Response) => {
    try {
      const target = 'sac@itamaster.app.br';
      const excludes = ['heltonccc@hotmail.com', 'ativapps.oficial@gmail.com', target];
      const query = {
        $and: [
          { master: { $in: ['', '654e02c6f00176f436937280', '1', '654e02c6f00176f436937345'] } }, // prod
          // { master: { $in: ['', '65572a36c302ff52f8a8dce9', '1', '65572a36c302ff52f8a8ddae'] } }, // local
          { username: { $nin: excludes } },
        ],
      };

      const newMaster = await AdminModel.findOne({ username: target });
      if (!newMaster) throw new Error('New master reseller not found!');

      const updated = await AdminModel.updateMany(query, { $set: { master: newMaster._id.toString() } });
      return res.json({
        status: true,
        message: 'success',
        updated,
      });
    } catch (e) {
      return res.status(400).json({
        status: false,
        message: this.securityUtils.getErrorMessage(e, 'Failed to move resellers to Brazil!'),
      });
    }
  };

  revertActivationForMediaVision = async (req: Request, res: Response) => {
    try {
      const resellerId = '654e02c6f00176f436937632';
      const lastActivationTime = '2024-11-12 15:06:22';
      const numberOfDevices = 217;

      const creditHistories = await CreditModel.find(
        { reseller: resellerId, to_user_type: 'USER' },
        null,
        { sort: { created_at: -1 }, limit: numberOfDevices, skip: 0 }
      );
      const userIds = creditHistories.map(it => it.to_user_id);
      const users = await UserModel.find({ _id: { $in: userIds } });
      const currentTime = this.securityUtils.formatTime();

      let nHistory = 0, nDevice = 0;
      // deactivate users
      await Promise.all(users.map(user => {
        user.is_paid = false;
        user.expire_date = currentTime;
        user.note = (user.note || "") + "Reported by MediaVision";
        user.admin = '1';
        user.updated_at = currentTime;
        return user.save();
      })).then(users => nDevice = users.length);
      // revert credit history
      await Promise.all(creditHistories.map(history => {
        history.reverted = true;
        history.updated_at = currentTime;
        history.note = (history.note || "") + "Reported by MediaVersion";
        return history.save();
      })).then(histories => nHistory = histories.length);

      return res.json({ nHistory, nDevice });
    } catch (e) {
      return res.status(400).json({
        status: false,
        message: this.securityUtils.getErrorMessage(e, 'Failed to move resellers to Brazil!'),
      });
    }
  }

  revertActivationByMacs_241216 = async (req: Request, res: Response) => {
    try {
      const macs = req.body.macs;
      const users = await UserModel.find({ mac_address: { $in: macs } });
      return Promise.all(users.map(user => this.userService.deactivate(user)))
        .then(updatedUsers => res.json({
          status: false,
          message: `Deactivated ${updatedUsers.length} devices`,
        }));
    } catch (e) {
      return res.status(400).json({
        status: false,
        message: this.securityUtils.getErrorMessage(e, 'Failed to revert activations by macs!'),
      });
    }
  }
}

export const migrationController = new MigrationController();
