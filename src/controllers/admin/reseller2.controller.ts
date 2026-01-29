import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { ADMIN_RESELLER } from '../../config';
import { AdminModel } from '../../models';
import { AdminService, CreditService } from '../../services';
import { IAdminDoc } from '../../types';
import { SecurityUtils } from '../../utils/security.utils';
import { BaseController } from '../base.controller';

export class AdminReseller2Controller extends BaseController {
  adminService = new AdminService();
  creditService = new CreditService();
  securityUtils = new SecurityUtils();

  create = async (req: Request, res: Response) => {
    try {
      let admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error('Permission denied!');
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

      // check the credit amount.
      if (credits < 0) throw new Error('Credits can not be negative!');
      if (admin.credits < credits) throw new Error("Operation failed as you don't have enough credits!");

      // const email_exists = await this.adminService.findOne({ username: email });
      const email_exists = await this.adminService.getByUsername(email);
      if (email_exists) throw new Error('Email already exists with other member!');

      admin = await AdminModel.findOneAndUpdate(
        { _id: admin._id.toString() },
        { $inc: { credits: -credits } as any },
        { new: true },
      );
      // ! validate updated credits is positive.
      if (admin.credits < 0) {
        await AdminModel.findOneAndUpdate(
          { _id: admin._id.toString() },
          { $inc: { credits } }
        );
        throw new Error('Unable to create reseller due to insufficient credits!');
      }

      const enc_password = await this.securityUtils.encryptPassword(password);
      const resellerData = {
        username: email,
        password: enc_password,
        role: ADMIN_RESELLER,
        credits,
        active,
        name: params.name || '',
        master: admin._id.toString(),
        reseller_note: params.reseller_note || '',
      };
      const reseller = new AdminModel(resellerData);
      await reseller.save();

      await this.creditService.resellerToReseller(admin, reseller, credits);
      return res.json({
        status: true,
        message: 'Created successfully',
        data: reseller,
      });
    } catch (error) {
      return res.status(400).json({ status: false, message: this.securityUtils.getErrorMessage(error) });
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      let admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error('Permission denied');
      const params = req.body;
      const validator = new Validator(params, {
        id: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');
      if (params.credits < 0) throw new Error('Credits can not be negative!');

      const id = params.id;
      const credits = params.credits;
      const name = params.name || '';
      const note = params.reseller_note || '';
      const update_password = params.update_password;

      let reseller = await this.adminService.findOne({
        _id: id,
        role: ADMIN_RESELLER,
      });
      if (!reseller) throw new Error('Not found the user!');
      if (reseller.master !== admin._id.toString()) throw new Error('You can update your employees only!');

      const credit_change = credits - reseller.credits;

      if (credit_change > admin.credits) throw new Error("You can't assign credits over yours!");
      if (!Number.isInteger(credit_change)) throw new Error("Credit change must be an integer!");

      const currentTime = this.securityUtils.formatTime();

      if (credit_change !== 0) {
        const updateD: any = { updated_at: currentTime };

        admin = await AdminModel.findOneAndUpdate(
          { _id: admin._id.toString() },
          { $inc: { credits: -credit_change }, ...updateD },
          { new: true },
        );
        // ! validate updated credits is positive
        if (admin.credits < 0) {
          await AdminModel.findOneAndUpdate(
            { _id: admin._id.toString() },
            { $inc: { credits: credit_change }, ...updateD },
            { new: true },
          );
          throw new Error("Insufficient credit!!");
        }

        await this.creditService.resellerChangedResellerCredits(admin, reseller, credit_change);
      }

      const updateData: any = {
        name,
        reseller_note: note,
        updated_at: currentTime,
      };
      if (update_password) {
        updateData.password = await this.securityUtils.encryptPassword(params.password);
      }
      reseller = await AdminModel.findOneAndUpdate(
        { _id: id },
        { $inc: { credits: credit_change }, ...updateData },
        { new: true },
      );

      return res.json({
        status: true,
        message: 'Updated successfully',
        data: reseller,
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
      if (admin.role !== ADMIN_RESELLER) throw new Error('Permission denied!');
      const params = req.body;
      const validator = new Validator(params, {
        page: 'required',
        limit: 'required',
        'sort.col': 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const page = params.page;
      const limit = params.limit;
      const skip = page * limit;

      const query = this.paginateFilter(params.filter, admin);
      const sort = this.paginateSort(params.sort, admin);
      const rows = await this.adminService.model?.find(query, null, { sort, limit, skip });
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

  paginateFilter = (filter: any, admin: IAdminDoc) => {
    const query: any = {
      $and: [{ role: ADMIN_RESELLER }, { master: admin._id.toString() }, { deleted_at: { $eq: '' } }],
    };
    if (filter.email) {
      query.$and.push({ username: { $regex: new RegExp(filter.email.trim()), $options: 'i' } });
    }
    if (filter.name) {
      const segs = filter.name.replace('+', '').trim().split(' '); // spilt by white space
      segs.forEach((seg: string) => {
        const tokens = seg.split(/[^\w\s]/gi);
        tokens
          .map((token) => token.trim())
          .filter((token) => !!token)
          .forEach((token) => {
            query.$and.push({ name: { $regex: new RegExp(token), $options: 'i' } });
          });
      });
    }
    return query;
  };

  paginateSort = (sort: any, admin?: IAdminDoc) => {
    const sortFields = ['username', 'name', 'credits', 'created_at', 'updated_at'];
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

export const adminReseller2Controller = new AdminReseller2Controller();
