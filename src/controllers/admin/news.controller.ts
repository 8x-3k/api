import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { BaseController } from '../base.controller';
import { ADMIN_SUPER } from '../../config';
import { NewsModel } from '../../models';
import { NewsService } from '../../services';
import { IAdminDoc } from '../../types';
import { CommonUtils } from '../../utils/common.utils';

export class AdminNewsController extends BaseController {
  newsService = new NewsService();
  commonUtils = new CommonUtils();

  create = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied');
      const params = req.body;
      const validator = new Validator(params, {
        title: 'required',
        content: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');
      const published = params.hasOwnProperty('published') ? params.published : false;
      const featured = params.hasOwnProperty("featured") ? params.featured : false;
      const tags = params.hasOwnProperty("tags") ? params.tags : [];
      const site = params.hasOwnProperty('site') ? params.site : '9x4k';

      const currentTime = this.commonUtils.formatTime();

      const data = {
        title: params.title,
        content: params.content,
        published,
        featured,
        tags,
        site,
        author: admin._id.toString(),
        created_at: currentTime,
        updated_at: currentTime,
      };

      const news = new NewsModel(data);
      await news.save();
      return res.json({
        status: true,
        message: 'Created successfully!',
        data: news,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permssion denied!');
      const params = req.body;
      const validator = new Validator(params, {
        id: 'required',
        title: 'required',
        content: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const published = params.hasOwnProperty('published') ? params.published : false;
      const featured = params.hasOwnProperty("featured") ? params.featured : false;
      const tags = params.hasOwnProperty('tags') ? params.tags : [];
      const site = params.hasOwnProperty('site') ? params.site : '9x4k';
      const news = await this.newsService.findById(params.id);
      if (!news) throw new Error('News not found!');
      const currentTime = this.commonUtils.formatTime();
      news.title = params.title;
      news.content = params.content;
      news.published = published;
      news.featured = featured;
      news.tags = tags;
      news.site = site;
      news.updated_at = currentTime;
      await news.save();
      return res.json({
        status: true,
        message: 'Updated successfully!',
        data: news,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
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
      const news = await this.newsService.findById(id);
      if (!news) throw new Error('Not found the news!');
      await this.newsService.deleteById(id);

      return res.json({
        status: true,
        message: 'Deleted successfully',
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied!');
      const params = req.body;
      const validator = new Validator(params, {
        id: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const news = await this.newsService.findById(params.id);

      return res.json({
        status: true,
        message: 'success',
        data: news,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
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
      if (!isValid) throw new Error('Invalid payload submitted!');

      const page = params.page;
      const limit = params.limit;
      const skip = page * limit;
      const sort = this.paginateSort(params.sort);
      const query = this.paginateFilter(params.filter, admin);

      const rows = await this.newsService.model?.find(query, null, { sort, skip, limit });
      const total = await this.newsService.model?.countDocuments(query);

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
  };

  paginateFilter = (filter: any, admin: IAdminDoc) => {
    const query: any = {
      $and: [{ title: { $ne: '' } }],
    };
    if (filter.hasOwnProperty('title') && filter.title) {
      query.$and.push({ title: { $regex: `^.*${filter.title}.*`, $options: 'i' } });
    }
    if (filter.hasOwnProperty('site') && filter.site && filter.site !== 'all') {
      query.$and.push({ site: filter.site });
    }
    if (filter.hasOwnProperty('published') && filter.published) {
      query.$and.push({ published: true });
    }
    if (filter.hasOwnProperty('featured') && filter.featured) {
      query.$and.push({ featured: true });
    }
    if (filter.hasOwnProperty('tags') && filter.tags.length > 0) {
      filter.tags.forEach((tag: string) => {
        query.$and.push({ tags: tag })
      });
    }
    return query;
  };

  paginateSort = (sort: any) => {
    const sortFields = ['title', 'content', 'published', 'created_at', 'updated_at'];

    const sortColumn = sort.col;
    const sortDesc = sort.desc;
    const availableTypes = {
      DESC: -1,
      ASC: 1,
    };
    const sortDir = sortDesc ? 'DESC' : 'ASC';
    const sortField = sortColumn < 0 ? 'updated_at' : sortFields[sortColumn];

    return { [sortField]: availableTypes[sortDir] };
  };
}

export const adminNewsController = new AdminNewsController();
