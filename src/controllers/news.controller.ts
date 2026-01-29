import { Request, Response } from 'express';
import { _AllowStringsForIds, FilterQuery, LeanDocument } from 'mongoose';
import { Validator } from 'node-input-validator';
import { config } from '../config';
import { BaseController } from './base.controller';
import { NewsService } from '../services';
import { CommonUtils } from '../utils/common.utils';
import { DeviceUtils } from '../utils/device.utils';
import { INewsDoc } from '../types';

// const reservedTags = ["release", "publish", "important", "latest", "android", "apple", "roku", "samsung", "lg", "windows", "zeasn", "amazon"]

export class NewsController extends BaseController {
  newsService = new NewsService();
  commonUtils = new CommonUtils();
  deviceUtils = new DeviceUtils();

  paginate = async (req: Request, res: Response) => {
    try {
      const params = req.body;
      const validator = new Validator(params, {
        page: 'required',
        limit: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const page = params.page;
      const limit = params.limit || 10;
      const skip = page * limit;

      const query = { published: true, site: config.siteType };
      const baseQueries: FilterQuery<_AllowStringsForIds<LeanDocument<INewsDoc>>>[] = [
        { published: true },
        { site: config.siteType },
      ];
      // filter by tags
      const tags: string[] = params.tags || [];
      const appTypes: string[] = tags.filter(tag => ["android", "apple", "roku", "samsung", "lg", "windows", "zeasn", "amazon"].includes(tag));
      const newsTypes: string[] = tags.filter(tag => ["release", "publish", "important", "latest"].includes(tag));

      if (newsTypes.length > 0) {
        baseQueries.push({ tags: { $in: newsTypes } })
      }
      if (appTypes.length > 0) {
        baseQueries.push({ tags: { $in: appTypes } });
      }

      const rows = await this.newsService.model?.find({ $and: baseQueries }, null, { skip, limit, sort: { created_at: -1 } });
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
}

export const newsController = new NewsController();
