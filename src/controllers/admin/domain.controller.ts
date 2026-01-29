import { Request, Response } from "express";
import { Validator } from "node-input-validator";
import { BaseController } from "../base.controller";
import { ADMIN_RESELLER } from "../../config";
import { DomainModel } from "../..//models";
import { DomainService } from '../../services';
import { PlaylistService } from '../../services';
import { IAdminDoc } from '../../types';
import { CommonUtils } from '../../utils/common.utils';

export class AdminDomainController extends BaseController {
  domainService = new DomainService();
  playlistService = new PlaylistService();
  commonUtils = new CommonUtils();

  add = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error("Permission denied!");
      const params = req.body;
      const validator = new Validator(params, {
        name: 'required',
        url: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');
      const active = params.hasOwnProperty("active") ? params.active : true;

      const currentTime = this.commonUtils.formatTime();
      const { name, url } = params;
      const domain = new DomainModel({
        name, url,
        active,
        created_at: currentTime,
        updated_at: currentTime,
        admin: admin._id.toString(),
      });
      await domain.save();
      return res.json({
        status: true,
        message: 'Added successfully!',
        data: domain,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  }

  update = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error("Permission denied!");
      const params = req.body;
      const validator = new Validator(params, {
        id: 'required',
        name: 'required',
        url: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');
      const { id, name, url } = params;
      const active = params.hasOwnProperty("active") ? params.active : true;
      // check existance.
      const domain = await this.domainService.findById(id)
      if (!domain) throw new Error("Domain not found!");
      if (domain.admin !== admin._id.toString()) throw new Error("Permission denied!!");
      const currentTime = this.commonUtils.formatTime();
      // if domain URL changes, update all related playlists.
      if (domain.url !== url) {
        await this.playlistService.model?.updateMany(
          { domain: domain._id.toString() },
          { host: domain.url },
        );
      }

      domain.name = name;
      domain.url = url;
      domain.active = active;
      domain.updated_at = currentTime;

      await domain.save();
      return res.json({
        status: true,
        message: 'Updated successfully!',
        data: domain,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  }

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

      const { page, limit } = params;
      const skip = page * limit;
      const sort = this.paginateSort(params.sort);
      const query = this.paginateFilter(params.filter, admin);

      const rows = await this.domainService.model?.find(query, null, { sort, skip, limit });
      const total = await this.domainService.model?.countDocuments(query);
      return res.json({
        status: true,
        message: 'success',
        data: rows,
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
  }

  delete = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error("Permission denied!");
      const validator = new Validator(req.body, {
        id: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error("Invalid payload submitted!");

      const { id } = req.body;
      const domain = await this.domainService.findById(id);
      if (!domain) throw new Error("Not found the domain!");
      if (domain.admin !== admin._id.toString()) throw new Error("Permission denied!!");
      await this.domainService.markAsDeleted(domain);
      return res.json({
        status: true,
        message: "Deleted successfuly!",
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  }

  getActiveDomains = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error('Permission denied!');
      const rows = await this.domainService.model?.find({ admin: admin._id.toString(), deleted_at: "" });
      return res.json({
        status: true,
        message: 'success',
        data: rows,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  }

  private paginateFilter = (filter: any, admin: IAdminDoc) => {
    return { admin: admin._id.toString(), deleted_at: '' };
  }

  private paginateSort = (sort: any) => {
    return { updated_at: -1 };
  }
}

export const adminDomainController = new AdminDomainController();