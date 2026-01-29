import { Request, Response } from 'express';
import formidable from 'formidable';
import path from 'path';
import fs from 'fs';
import { ADMIN_MANAGER, ADMIN_RESELLER, ADMIN_SUPER } from '../../config';
import { BaseController } from '../base.controller';
import { SettingService } from '../../services';
import { CommonUtils } from '../../utils/common.utils';

export class AdminConfigController extends BaseController {
  settingService = new SettingService();
  commonUtils = new CommonUtils();

  getConfig = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER && admin.role !== ADMIN_MANAGER) throw new Error('Permission denied');

      const settings = await this.settingService.getAllAsArray();
      return res.json({
        status: true,
        message: 'success',
        data: settings,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  updateConfig = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role === ADMIN_RESELLER) throw new Error('Permission denied!');
      const params = req.body;
      const settings = await this.settingService.getAllAsArray();

      await Promise.all(
        Object.keys(settings).map((key) => {
          if (params.hasOwnProperty(key)) {
            return this.settingService.update(key, params[key]);
          }
        })
      );
      return res.json({
        status: true,
        message: 'Updated successfully!',
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  uploadApk = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_SUPER) throw new Error('Permission denied!');
      const fileKey = 'apk';

      const form = formidable({});
      let fields;
      let files;
      try {
        [fields, files] = await form.parse(req);
      } catch (error) { }

      if (!files) throw new Error('No files found!');
      const currentTimestamp = Math.floor(Date.now() / 1000);
      const oldPath = files[fileKey]![0].filepath;
      const filename = `${currentTimestamp}.apk`;
      const newPath = path.join(path.resolve('public/apk'), filename);

      const file = fs.readFileSync(oldPath);
      fs.writeFileSync(newPath, file);
      fs.unlinkSync(oldPath);

      await this.settingService.update('app_file', `public/apk/${filename}`);

      return res.json({
        status: true,
        message: 'Uploaded successfully',
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  uploadWindows = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (!admin.platforms || !admin.platforms.includes('windows')) throw new Error('Permission denied!');
      const fileKey = 'windows';

      const form = formidable({});
      let fields;
      let files;
      try {
        [fields, files] = await form.parse(req);
      } catch (error) { }

      if (!files) throw new Error('No files found!');
      const currentTimestamp = Math.floor(Date.now() / 1000);
      const oldPath = files[fileKey]![0].filepath;
      const filename = `${currentTimestamp}.exe`;
      const newPath = path.join(path.resolve('public/windows'), filename);

      const file = fs.readFileSync(oldPath);
      fs.writeFileSync(newPath, file);
      fs.unlinkSync(oldPath);

      await this.settingService.update('windows_file', `public/windows/${filename}`);

      return res.json({
        status: true,
        message: 'Uploaded successfully',
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };
}

export const adminConfigController = new AdminConfigController();
