import { Request, Response } from 'express';
import axios from 'axios';
import { AdminService, DiscordService, EmailService, OrderService, UserService } from '../services';
import { SecurityUtils } from '../utils/security.utils';

class DevController {
  adminService = new AdminService();
  discordService = new DiscordService();
  emailService = new EmailService();
  orderService = new OrderService();
  userService = new UserService();
  security = new SecurityUtils();

  encode = (req: Request, res: Response) => {
    const payload = req.body;
    if (payload.hasOwnProperty('app_device_id')) {
      payload.app_device_id = this.security.base64Encode(payload.app_device_id);
    }
    if (payload.hasOwnProperty('app_device_mac')) {
      payload.app_device_mac = this.security.base64Encode(payload.app_device_mac);
    }
    try {
      const encoded = this.security.encode(payload);
      res.status(200).send(encoded);
    } catch (err) {
      let message = 'Unknown Error';
      if (err instanceof Error) message = err.message;
      res.status(400).json({
        status: false,
        message,
      });
    }
  };

  decode = (req: Request, res: Response) => {
    const encoded = req.body.data;
    const decoded = this.security.decode(encoded);
    if (decoded.hasOwnProperty('app_device_id')) {
      decoded.app_device_id = this.security.base64Decode(decoded['app_device_id']);
    }
    if (decoded.hasOwnProperty('app_device_mac')) {
      decoded.app_device_mac = this.security.base64Decode(decoded['app_device_mac']);
    }
    res.status(200).json({ data: decoded });
  };

  encryptPassword = async (req: Request, res: Response) => {
    const password = req.body.password || '';
    console.log('[Password/Encrypt]', password);
    const encrypted = await this.security.encryptPassword(password);
    res.send(encrypted);
  };

  verifyPassword = async (req: Request, res: Response) => {
    const password = req.body.password || '';
    const encrypt = req.body.encrypt || '';

    const verified = await this.security.verifyPassword(encrypt, password);
    res.json({ verified });
  };

  testDiscoardWebhook = (req: Request, res: Response) => {
    const payload = {
      orderId: '6547e1b61d49b62f84821e5f',
      macAddress: '6d:43:46:fa:9e:dc',
      expireDate: '2100-12-31 23:59:59',
      paymentId: '56884937S81663926',
      netAmount: '7.32',
      fee: '0.67',
      prefix: 'NORMAL',
    };

    return this.discordService
      .capturedPayPalOrder(payload)
      .then((rs) => {
        console.log(rs);
        return res.json({ status: true, data: rs });
      })
      .catch((error) => {
        return res.status(400).json({
          status: false,
          message: this.security.getErrorMessage(error),
        });
      });
  };

  encryptDeviceKey = (req: Request, res: Response) => {
    const dk = req.body.device_key;
    res.json({
      encrypted: this.security.encryptDeviceKey(dk),
    });
  };

  decryptDeviceKey = (req: Request, res: Response) => {
    try {
      const enc = req.body.encrypted;
      res.json({
        status: true,
        dk: this.security.decryptDeviceKey(enc),
      });
    } catch (e: any) {
      res.json({
        status: true,
        message: e.message,
      });
    }
  };

  /**
   * @used_for getting cast info from TMDB API.
   */
  getProxy = async (req: Request, res: Response) => {
    // Xtream API Proxy
    const originalUrl = req.originalUrl;
    const index = originalUrl.indexOf('?');
    const url = originalUrl.substring(index + 1 + 4);
    const ua = req.get('User-Agent');
    // console.log(req.originalUrl);
    // const url = req.query.uri as string;
    // console.log('proxy,  url', url, ua);
    return axios({
      url,
      method: 'GET',
      headers: {
        "User-Agent": ua,
      }
    })
      .then((rs) => rs.data)
      .then((rs) => res.json(rs))
      .catch((error) => {
        console.log('status code', error.statusCode);
        return res.status(error.statusCode);
      })
  };

  getIpAddress = async (req: Request, res: Response) => {
    return res.json({
      status: true,
      data: this.security.getIpAddress(req),
    });
  }

  userAgent = async (req: Request, res: Response) => {
    const ua = req.get('User-Agent');
    return res.send({ ua });
  };

  findDuplicatedAdmin = async (req: Request, res: Response) => {
    const admins = await this.adminService.findAll({})!;
    console.log(`[DEBUG] loaded ${admins.length} `);
    const duplicated = {} as any;
    for (let i = 0; i < admins.length; i++) {
      const a = admins[i];
      const usernameA = a.username.toLowerCase();
      for (let j = i + 1; j < admins.length; j++) {
        const b = admins[j];
        if (b.username.toLowerCase() === usernameA) {
          if (!duplicated.hasOwnProperty(usernameA)) {
            duplicated[usernameA] = [a.username];
          }
          duplicated[usernameA].push(b.username);
          // delete process
          console.log('[DEBUG] found a duplicate!', duplicated[usernameA], a.credits, b.credits);
          if (a.credits === 0 && b.credits !== 0) {
            console.log('[Delete] will delete, ', a.username);
            await this.adminService.deleteById(a._id);
          } else if (a.credits !== 0 && b.credits === 0) {
            console.log('[Delete] will delete, ', b.username);
            await this.adminService.deleteById(b._id);
          } else if (a.credits === 0 && b.credits === 0) {
            if (
              a.username.charAt(0).toUpperCase() === a.username.charAt(0) &&
              b.username.charAt(0).toUpperCase() !== b.username.charAt(0)
            ) {
              console.log('A must be deleted!');
              await this.adminService.deleteById(a._id);
            } else if (
              b.username.charAt(0).toUpperCase() === b.username.charAt(0) &&
              a.username.charAt(0).toUpperCase() !== a.username.charAt(0)
            ) {
              console.log('B must be deleted!');
              await this.adminService.deleteById(b._id);
            } else {
              console.log('[Delete] skipped');
            }
          } else {
            console.log('BOTH have credits!');
          }

        }
      }
    }
    return res.json(duplicated);
  }

  testEmail = async (req: Request, res: Response) => {
    const userId = "67b9d998e9d4ec2dd47ed339";
    const orderId = "67b9ddafe9d4ec2dd47ed341";
    const user = await this.userService.findById(userId);
    const order = await this.orderService.findById(orderId);
    const sent = await this.emailService.thanksToPurchase(user, order);
    // if (!sent) return res.json({ status: false });
    // return res.json(sent);
    return res.send(sent);
  }
}

export const devController = new DevController();
