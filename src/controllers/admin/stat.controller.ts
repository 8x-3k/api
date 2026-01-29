import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { BaseController } from '../base.controller';
import { CreditModel, UserModel } from '../../models';
import { AnalyticsService, OrderService, StatService } from '../../services';
import { CommonUtils } from '../../utils/common.utils';
import { ADMIN_MANAGER, ADMIN_SUPER, CREDIT_CHANGE_REASON, NOT_FOUND_USER, PAYMENT_PAYPAL, PAYMENT_STRIPE } from '../../config';

export class AdminStatController extends BaseController {
  analyticsService = new AnalyticsService();
  orderService = new OrderService();
  statService = new StatService();
  commonUtils = new CommonUtils();

  dashboardStat = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const params = req.body;
      const tz = params.tzoffset || 0;
      const site = params.site || 'all';
      const data = await this.statService.getDashboardData(admin, tz, site);
      data.dates = this.statService.getLast7Days(tz);
      return res.json(data);
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  getAnalytics = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const params = req.body;
      const tz = params.tzoffset || 0;
      const site = params.site || 'all';
      const dates = this.analyticsService.getLast7Days(tz);

      const analytics = await this.analyticsService.getAnalytics(admin, { tz, site });
      const sum = await this.analyticsService.getAnalyticsSum(admin, { tz, site });

      return res.json({
        dates,
        analytics,
        sum,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  }

  getWorldDistribution = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const params = req.body;
      const tz = params.tzoffset || 0;
      const site = params.site || 'all';
      if (admin.role !== ADMIN_SUPER && admin.role !== ADMIN_MANAGER) throw new Error("Permission denied!");
      const data = await this.analyticsService.analyzeDistribution(admin, { tz, site });
      return res.json({ data });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  }

  getOverview = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denifed!');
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

      const payments = await Promise.all([
        this.statService.getTotalPayments(dFrom, dTo, appType),
        this.statService.getTotalPayments(dFrom, dTo, appType, PAYMENT_PAYPAL),
        this.statService.getTotalPayments(dFrom, dTo, appType, PAYMENT_STRIPE),
      ]).then(([total, paypal, stripe]) => ({ total, paypal, stripe }));

      return res.json({
        status: true,
        message: 'success',
        data: {
          ...payments,
          credits: await this.getCreditAmountV2(dFrom, dTo, appType),
        },
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  getCreditAmount = async (dFrom: string, dTo: string, appType: string) => {
    const creditChanges = await CreditModel.find({
      $and: [{ created_at: { $gte: dFrom } }, { created_at: { $lte: dTo } }, { reason: CREDIT_CHANGE_REASON.ACTIVATION }],
    });
    if (appType === 'all') return creditChanges.reduce((prev, item) => prev - item.credit_change, 0);

    const userIds = creditChanges.map((cc) => cc.to_user_id).filter((id) => !!id && !id.includes(NOT_FOUND_USER));
    const users = await UserModel.find({ _id: { $in: userIds } });
    const userMap: any = {};
    if (users) {
      users.forEach((user) => {
        userMap[user._id.toString()] = user;
      });
    }
    let sum = 0;
    creditChanges.forEach((cc, i) => {
      if (userMap[cc.to_user_id] && userMap[cc.to_user_id].app_type === appType) sum -= cc.credit_change;
    });
    return sum;
  };

  getCreditAmountV2 = async (dFrom: string, dTo: string, appType: string) => {
    const match: any = {
      $and: [{ created_at: { $gte: dFrom, $lte: dTo } }, { reason: { $eq: CREDIT_CHANGE_REASON.ACTIVATION } }],
    };
    if (appType !== 'all') {
      match.$and.push({ app_type: { $eq: appType } });
    }
    const aggre = await CreditModel.aggregate([
      {
        $match: match,
      },
      {
        $group: { _id: null, sum: { $sum: { $multiply: [-1, '$credit_change'] } } },
      },
    ]);

    return aggre.length ? aggre[0].sum : 0;
  };
}

export const adminStatController = new AdminStatController();
