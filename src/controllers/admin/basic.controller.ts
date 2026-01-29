import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { BaseController } from '../base.controller';
import { AdminService } from '../../services';

export class AdminBasicController extends BaseController {
  adminService = new AdminService();

  login = async (req: Request, res: Response) => {
    try {
      // validate input params.
      const payload = req.body;
      const validator = new Validator(payload, {
        username: 'required|string',
        password: 'required|string',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      // validate admin account.
      const username = payload.username.trim();
      const password = payload.password.trim();
      const admin = await this.adminService.getByUsername(username);
      // const admin = await this.adminService.findOne({ username });
      if (!admin) throw new Error('Invalid username or password!');
      const passwordMatched = await this.securityUtils.verifyPassword(admin.password, password);
      if (!passwordMatched) throw new Error('Invalid username or password!');

      // generate JWT token.
      const accessToken = await this.securityUtils.getAdminJWT(admin);
      const refreshToken = this.securityUtils.getAdminRefreshToken(admin);
      return res.json({
        status: true,
        message: 'success',
        accessToken,
        refreshToken,
      });
    } catch (error) {
      return res.status(401).json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  getMyProfile = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      await this.adminService.saveLoginHistory(req, admin);
      return res.json({
        username: admin.username,
        role: admin.role,
        credits: admin.credits,
        active: admin.active,
        platforms: admin.platforms,
        isSupport: admin.isSupport,
        enableAPD: !!admin.enableAPD,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  updatePassword = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      const payload = req.body;
      const validator = new Validator(payload, {
        password: 'required|string',
        oldPassword: 'required|string',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const password = payload.password.trim();
      const oldPassword = payload.oldPassword.trim();
      const oldPassMatched = await this.securityUtils.verifyPassword(admin.password, oldPassword);
      if (!oldPassMatched) throw new Error('Old password does not match!');
      if (!password || password.length < 6) throw new Error('Invalid password! Please set a strong one!');
      admin.password = await this.securityUtils.encryptPassword(password);
      admin.updated_at = this.securityUtils.formatTime();
      await admin.save();
      res.json({
        status: true,
        message: 'Updated successfully',
      });
    } catch (error) {
      res.status(400).json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };
}

export const adminBasicController = new AdminBasicController();
