import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { ADMIN_RESELLER, ADMIN_SUBRESELLER, ADMIN_SUPER } from '../../config';
import { AdminModel } from '../../models';
import { AdminService, CreditService, UserService } from '../../services';
import { IAdminDoc } from '../../types';
import { SecurityUtils } from '../../utils/security.utils';
import { BaseController } from '../base.controller';

export class AdminResellerController extends BaseController {
  adminService = new AdminService();
  creditService = new CreditService();
  userService = new UserService();
  securityUtils = new SecurityUtils();

  create = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied!');
      const params = req.body;
      const validator = new Validator(params, {
        email: 'required',
        password: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const email = params.email.trim();
      const password = params.password.trim();
      const credits = params.credits || 0;
      const active = params.active;

      // check credit amount
      // if (credits < 0) throw new Error('Credits can not be negative!');

      // const email_exists = await this.adminService.findOne({ username: email });
      const email_exists = await this.adminService.getByUsername(email);
      if (email_exists) throw new Error('Email already exists with other member!');
      const enc_password = await this.securityUtils.encryptPassword(password);
      const resellerData = {
        username: email,
        password: enc_password,
        role: ADMIN_RESELLER,
        credits,
        active,
        name: params.name || '',
        note: params.note || '',
      };
      const reseller = new AdminModel(resellerData);
      await reseller.save();

      await this.creditService.adminToReseller(reseller, credits);
      return res.json({
        status: true,
        message: 'Created successfully',
        // data: reseller,
      });
    } catch (error) {
      return res.status(400).json({ status: false, message: this.securityUtils.getErrorMessage(error) });
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied');
      const params = req.body;
      const validator = new Validator(params, {
        id: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');
      if (params.credits < 0) throw new Error('Credits can not be negative!');

      const id = params.id;
      const credits = params.credits;
      const active = params.active;

      const reseller = await this.adminService.findOne({
        _id: id,
        role: ADMIN_RESELLER,
      });
      if (!reseller) throw new Error('Not found the user!');
      const credit_change = credits - reseller.credits;
      reseller.credits = credits;
      reseller.active = active;
      reseller.note = params.note || '';
      reseller.updated_at = this.securityUtils.formatTime();

      if (params.update_password && params.password) {
        reseller.password = await this.securityUtils.encryptPassword(params.password);
      }

      await reseller.save();
      if (credit_change !== 0) {
        await this.creditService.adminChangedResellerCredits(reseller, credit_change);
      }

      return res.json({
        status: true,
        message: 'Updated successfully',
        // data: reseller,
      });
    } catch (error) {
      return res.json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied!');
      const params = req.body;
      const validator = new Validator(params, {
        id: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const id = params.id;
      let reseller = await this.adminService.findOne({
        _id: id,
        role: ADMIN_RESELLER,
      });
      if (!reseller) throw new Error('Not found the user!');
      await this.creditService.adminDeletedReseller(reseller);

      if (reseller.credits > 0) {
        reseller.credits = 0;
        reseller.updated_at = this.securityUtils.formatTime();
      }
      await this.adminService.markAsDeleted(reseller);
      return res.json({
        status: true,
        message: 'Deleted successfully!',
      });
    } catch (error) {
      return res.json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  paginate = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied!');
      const params = req.body;
      const validator = new Validator(params, {
        page: 'required',
        limit: 'required',
        'sort.col': 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid paylaod submitted!');

      const page = params.page;
      const limit = params.limit;
      const skip = page * limit;

      const query = this.paginateFilter(params.filter, admin);
      const sort = this.paginateSort(params.sort);
      const rows = await this.adminService.model?.find(query, null, {
        sort,
        skip,
        limit,
      });
      const total = await this.adminService.model?.countDocuments(query);
      return res.json({
        status: true,
        message: 'success',
        data: rows?.map(this.adminService.asSQLFormat),
        pager: {
          total,
          limit,
          page,
        },
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  getDeviceProfile = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const validator = new Validator(req.params, {
        mac_address: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid parameters!');
      const mac_address = req.params.mac_address;
      const user = await this.userService.getByMacAddress(mac_address);
      if (!user) throw new Error('User not found!');
      else if (admin.role === ADMIN_SUPER) { }
      else if (user.admin !== admin._id.toString()) throw new Error('Permission denied!');

      return res.json({
        status: true,
        message: 'success',
        data: {
          mac_address,
          activated_at: user.activated_at,
          expire_date: user.expire_date,
          is_paid: user.is_paid,
          name: user.name,
        },
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  paginateFilter = (filter: any, admin: IAdminDoc) => {
    const query: any = {
      $and: [{ deleted_at: { $eq: '' } }],
    };
    if (filter.email) {
      query.$and.push({ username: { $regex: new RegExp(filter.email.trim()), $options: 'i' } });
    }
    return query;
  };

  paginateSort = (sort: any, admin?: IAdminDoc) => {
    const sortFields = ['username', 'credits', 'active', 'created_at', 'updated_at'];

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

export const adminResellerController = new AdminResellerController();
