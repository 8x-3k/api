import { Request, Response } from 'express';
import path from 'path';
import { BaseController } from './base.controller';
import { SettingService } from '../services/setting.service';

export class DownloadController extends BaseController {
  settingService = new SettingService();

  android = async (req: Request, res: Response) => {
    const setting = await this.settingService.getGeneral();
    const appFile = setting?.android.file!;
    return res.redirect(appFile);
  };

  windows = async (req: Request, res: Response) => {
    const setting = await this.settingService.getGeneral();
    const appFile = setting?.windows.file!;
    return res.redirect(appFile);
  };

  samsung = async (req: Request, res: Response) => {
    const setting = await this.settingService.getGeneral();
    const appFile = setting?.samsung.file!;
    return res.redirect(appFile);
  };

  normalAssets = async (req: Request, res: Response) => {
    const originalUrl = req.originalUrl
    const filePath = path.resolve(originalUrl.substring(1));
    if (originalUrl.includes(".html")) {
      res.sendFile(filePath)
    } else {
      res.download(filePath);
    }
  };
}

export const downloadController = new DownloadController();
