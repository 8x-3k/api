import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import mongoose from 'mongoose';
import { ADMIN_RESELLER, ADMIN_SUBRESELLER, ADMIN_SUPER, CREDIT_CHANGE_REASON } from '../../config';
import { BaseController } from '../base.controller';
import { AdminService, CreditService, UserService } from '../../services';
import { IAdminDoc, ICreditChangeDoc } from '../../types';
import { CommonUtils } from '../../utils/common.utils';

export class AdminCreditController extends BaseController {
  adminService = new AdminService();
  creditService = new CreditService();
  userService = new UserService();
  commonUtils = new CommonUtils();

  paginate = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      // if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied!');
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

      const query = await this.paginateFilter(params.filter, admin);
      const sort = this.paginateSort(params.sort);
      const rows = (await this.creditService.model?.find(query, null, { sort, skip, limit })) || [];
      const total = await this.creditService.model?.countDocuments(query);

      return res.json({
        status: true,
        message: 'success',
        data: await Promise.all(rows.map((row) => this.toReturnAdmin(row, admin))),
        pager: {
          page,
          total,
          limit,
        },
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  toReturnAdmin = async (row: ICreditChangeDoc, admin: IAdminDoc) => {
    const data: any = row.toJSON();
    if (admin.role === ADMIN_SUPER && mongoose.isValidObjectId(row.reseller)) {
      const reseller = await this.adminService.findById(row.reseller);
      if (reseller) {
        data.reseller_data = {
          id: reseller._id.toString(),
          username: reseller.username,
        };
      }
    }

    if (
      (admin.role === ADMIN_SUPER || admin.role === ADMIN_RESELLER) &&
      !!row.subreseller &&
      mongoose.isValidObjectId(row.subreseller)
    ) {
      const subreseller = await this.adminService.findById(row.subreseller);
      if (subreseller) {
        data.subreseller_data = {
          id: subreseller._id.toString(),
          username: subreseller.username,
        };
      }
    }

    if (row.reason === CREDIT_CHANGE_REASON.ACTIVATION && mongoose.isValidObjectId(row.to_user_id)) {
      const user = await this.userService.findById(row.to_user_id);
      if (user) {
        data.user_data = {
          id: user._id.toString(),
          mac_address: user.mac_address,
        };
      }
    }
    if (
      (row.reason === CREDIT_CHANGE_REASON.TRANSFER || row.reason === CREDIT_CHANGE_REASON.CHANGE) &&
      mongoose.isValidObjectId(row.to_user_id)
    ) {
      const reseller = await this.adminService.findById(row.to_user_id);
      if (reseller) {
        data.to_reseller = {
          id: reseller._id.toString(),
          username: reseller.username,
        };
      }
    }
    return data;
  };

  paginateFilter = async (filter: any, admin: IAdminDoc) => {
    const query: any = {
      $and: [],
    };

    if (admin.role === ADMIN_RESELLER) {
      query.$and.push({ reseller: admin._id.toString() });
    } else if (admin.role === ADMIN_SUBRESELLER) {
      query.$and.push({ subreseller: admin._id.toString() });
    }

    if (filter.email) {
      const adminQuery: any = {
        $and: [{ username: { $regex: new RegExp(filter.email), $options: 'i' } }],
      };
      if (filter.subject_type) {
        adminQuery.$and.push({ role: filter.subject_type });
      } else {
        adminQuery.$and.push({ role: { $ne: ADMIN_SUPER } });
      }
      const admins = (await this.adminService.findAll(adminQuery)) || [];
      const adminIds = admins.map((it) => it._id.toString());
      if (admin.role === ADMIN_SUPER) {
        query.$and.push({
          $or: [{ reseller: { $in: adminIds } }, { subreseller: { $in: adminIds } }],
        });
      } else if (admin.role === ADMIN_RESELLER) {
        query.$and.push({ to_user_id: { $in: adminIds } });
      }
    }
    if (filter.subject_type) {
      if (filter.subject_type === ADMIN_SUPER) {
        query.$and.push({
          $and: [{ reseller: '' }, { subreseller: '' }],
        });
      } else if (filter.subject_type === ADMIN_RESELLER) {
        query.$and.push({
          $and: [{ reseller: { $ne: '' } }, { subreseller: '' }],
        });
      } else if (filter.subject_type === ADMIN_SUBRESELLER) {
        query.$and.push({
          $and: [{ reseller: { $ne: '' } }, { subreseller: { $ne: '' } }],
        });
      }
    }

    return query.$and.length ? query : {};
  };

  paginateSort = (sort: any) => {
    const sortFields = ['subject_type', 'credit_change', 'current_credits', 'reason', 'object', 'created_at', 'updated_at'];

    const sortColumn = sort.col;
    const sortDesc = sort.desc;
    const availableTypes = {
      DESC: -1,
      ASC: 1,
    };
    let sortDir: 'DESC' | 'ASC' = 'DESC';
    if (sortColumn >= 0 && !sortDesc) {
      sortDir = 'ASC';
    }
    const sortField = sortColumn < 0 ? 'created_at' : sortFields[sortColumn];

    return { [sortField]: availableTypes[sortDir] };
  };
}

export const adminCreditController = new AdminCreditController();
