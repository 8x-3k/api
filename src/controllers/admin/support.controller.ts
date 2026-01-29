import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { ADMIN_SUPER, DISPUTE_TYPE, NOT_FOUND_USER, PAYMENT_PAYPAL, PAYMENT_STRIPE } from '../../config';
import { BaseController } from '../base.controller';
import { AdminService, OrderService, RecoverService, StatService, UserService } from '../../services';
import { CommonUtils } from '../../utils/common.utils';
import { IAdminDoc } from '../../types';

export class AdminSupportController extends BaseController {
  adminService = new AdminService();
  orderService = new OrderService();
  recoverService = new RecoverService();
  statService = new StatService();
  userService = new UserService();
  commonUtils = new CommonUtils();

  recoverMacAddress = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const params = req.body;
      const validator = new Validator(params, {
        old_mac: 'required',
        new_mac: 'required',
      });
      const isValid = await validator.check();

      if (!isValid) throw new Error('Invalid payload submitted!');

      const oldMac = params.old_mac.toLowerCase().trim();
      const newMac = params.new_mac.toLowerCase().trim();
      if (oldMac === newMac) {
        return res.json({
          status: true,
          message: 'Recovered old mac address!',
        });
      }
      const oldUser = await this.userService.getByMacAddress(oldMac);
      const newUser = await this.userService.getByMacAddress(newMac);
      if (!oldUser) throw new Error('User not found with the old mac address!');
      if (!newUser) throw new Error('User not found with the new mac address!');

      // check activated status of old user.
      const dt = new Date(oldUser.expire_date);
      if (!oldUser.is_paid || dt.getTime() < Date.now()) throw new Error('Old mac is not activated!');
      const dt1 = new Date(newUser.expire_date);
      if (dt1.getTime() > Date.now() + 7 * 86400 * 1000) throw new Error('New mac is activated already!');

      if (admin.role !== ADMIN_SUPER && !admin.isSupport) throw new Error('Permission denied!');
      oldUser.device_id = newUser.device_id;
      oldUser.updated_at = this.commonUtils.formatTime();
      await this.userService.deleteById(newUser._id.toString());
      await oldUser.save();

      // logs the recover history
      await this.recoverService.add({
        mac_old: oldMac,
        mac_new: newMac,
        reseller: admin._id.toString(),
      });

      return res.json({
        status: true,
        message: 'Recovered old mac address!',
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  findParentControl = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const params = req.body;
      const validator = new Validator(params, {
        mac_address: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');
      if (admin.role !== ADMIN_SUPER && !admin.isSupport) throw new Error('Permission denied!');

      const user = await this.userService.getByMacAddress(params.mac_address.toLowerCase().trim());
      if (!user) throw new Error('Not found the device!');

      return res.json({
        status: true,
        message: 'success',
        code: user.parent_control,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  findOrdersByEmail = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const params = req.body;
      const validator = new Validator(params, {
        page: 'required',
        limit: 'required',
        'sort.col': 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      if (admin.role !== ADMIN_SUPER && !admin.isSupport) throw new Error('Permission denied!');

      const page = params.page;
      const limit = params.limit;
      const skip = page * limit;
      const filter = params.filter;

      if (!filter.payer || filter.payer.length < 3) {
        return res.json({
          status: true,
          message: 'success',
          data: [],
          pager: {
            total: 0,
            limit,
            page,
          },
        });
      }

      const payer = filter.payer.trim();
      const query = {
        $or: [
          { 'payer.name.given_name': { $regex: new RegExp(payer), $options: 'i' } },
          { 'payer.name.surname': { $regex: new RegExp(payer), $options: 'i' } },
          { 'payer.email_address': { $regex: new RegExp(payer), $options: 'i' } },
        ],
      };
      const sort = this.paginateSort(params.sort);
      let rows =
        (await this.orderService.model?.find(query, null, {
          sort,
          limit,
          skip,
        })) || [];

      // find users of the orders.
      const userIds = rows.map((row) => row.user_id).filter((id) => id && !id.includes(NOT_FOUND_USER));
      const users = (await this.userService.model?.find({ _id: { $in: userIds } })) || [];
      let macMap: { [key: string]: any } = {};
      users.forEach((user) => {
        macMap[user._id.toString()] = user.mac_address;
      });

      const total = await this.orderService.model?.countDocuments(query);

      return res.json({
        status: true,
        message: 'success',
        data: rows.map(this.orderService.asSQLFormat).map((row) => ({ ...row, mac_address: macMap[row.user_id] || '' })),
        pager: {
          total,
          limit,
          page,
        },
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  /**
   * @for: super, support
   */
  changeDeviceKey = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER && !admin.isSupport) throw new Error('Permission denied');
      const validator = new Validator(req.body, {
        mac_address: 'required|string',
        device_key: 'required|string',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const mac_address = req.body.mac_address;
      const device_key_old = req.body.device_key;
      const user = await this.userService.getByMacAddress(mac_address);
      if (!user) throw new Error('Not found the mac address!');
      if (user.password !== device_key_old) throw new Error('Incorrect device key!');

      const device_key_new = this.securityUtils.getDeviceKey();
      user.password = device_key_new;
      await user.save();
      return res.json({
        status: true,
        message: 'Success!',
        mac_address,
        device_key_old,
        device_key_new,
      });
    } catch (error) {
      return res.status(400).json({ status: false, message: this.securityUtils.getErrorMessage(error) });
    }
  };

  checkPaidStatus = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER && !admin.isSupport) throw new Error('Permission denied!');
      const validator = new Validator(req.body, {
        mac_address: 'required|string',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const mac_address = req.body.mac_address;
      const user = await this.userService.getByMacAddress(mac_address);
      if (!user) throw new Error('Not found the mac address');

      return res.json({
        status: true,
        message: 'Success',
        data: {
          device_id: user.device_id,
          mac_address: user.mac_address,
          expire_date: user.expire_date,
          is_paid: user.is_paid,
          created_at: user.created_at,
          activated_at: user.activated_at,
        },
      });
    } catch (error) {
      return res.status(400).json({ status: false, message: this.securityUtils.getErrorMessage(error) });
    }
  };

  getDisputeOverview = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied!');
      const params = req.body;
      const validator = new Validator(params, {
        dateFrom: 'required',
        dateTo: 'required',
        appType: 'required|string',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const dFrom = this.commonUtils.formatTime('Y-m-d H:i:s', new Date(params.dateFrom * 1000));
      const dTo = this.commonUtils.formatOffsetTime(86400, 'Y-m-d H:i:s', new Date(params.dateTo * 1000));
      const appType = params.appType;

      const overview = {
        total: await this.statService.countDisputes(dFrom, dTo, appType, 'all'),
        paypal: {
          total: await this.statService.countDisputes(dFrom, dTo, appType, PAYMENT_PAYPAL),
          current: await this.statService.countDisputes(dFrom, dTo, appType, PAYMENT_PAYPAL, DISPUTE_TYPE.IN_SAME_MONTH),
          before: await this.statService.countDisputes(dFrom, dTo, appType, PAYMENT_PAYPAL, DISPUTE_TYPE.FROM_PREV_MONTH),
        },
        stripe: {
          total: await this.statService.countDisputes(dFrom, dTo, appType, PAYMENT_STRIPE),
          current: await this.statService.countDisputes(dFrom, dTo, appType, PAYMENT_STRIPE, DISPUTE_TYPE.IN_SAME_MONTH),
          before: await this.statService.countDisputes(dFrom, dTo, appType, PAYMENT_STRIPE, DISPUTE_TYPE.FROM_PREV_MONTH),
        },
      };
      return res.json({
        status: true,
        message: 'success',
        data: overview,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  transferReseller = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER && !admin.isSupport) throw new Error('Permission denied!');
      const params = req.body;
      const validator = new Validator(params, {
        reseller: 'required|string',
        master: 'required|string',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');
      if (admin.role !== ADMIN_SUPER && params.master.toLowerCase() !== admin.username.toLowerCase()) throw new Error("You can move resellers to you only!");

      const reseller = await this.adminService.getByUsername(params.reseller);
      if (!reseller) throw new Error('Not found the target reseller!');
      const master = await this.adminService.getByUsername(params.master);
      if (!master) throw new Error('Not found the master reseller!');
      // if already belongs to the master, then skip.
      if (reseller.master === master.id) {
        return res.json({
          status: true,
          message: 'success',
        })
      }

      if (!reseller.masters || !Array.isArray(reseller.masters) || reseller.masters.length === 0) {
        if (!!reseller.master) {
          reseller.masters = [reseller.master];
        }
      }
      const masterId = master.id;
      reseller.master = masterId;
      reseller.masters.push(masterId);
      await reseller.save();

      return res.json({
        status: true,
        message: 'success',
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  paginateSort = (sort: any, admin?: IAdminDoc) => {
    const sortFields = ['user_id', 'app_type', 'amount', 'created_at', 'verified', 'payer', '', 'updated_at'];
    const sortColumn = sort.col;
    const sortDesc = sort.desc;
    const availableTypes = {
      DESC: -1,
      ASC: 1,
    };
    const sortDir = sortColumn >= 0 && sortDesc ? 'DESC' : 'ASC';
    const sortField = sortColumn < 0 ? 'created_at' : sortFields[sortColumn];
    return { [sortField]: availableTypes[sortDir] };
  };
}

export const adminSupportController = new AdminSupportController();
