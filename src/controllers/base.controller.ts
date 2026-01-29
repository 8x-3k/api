import { Request, Response } from 'express';
import { SecurityUtils } from '../utils/security.utils';

export class BaseController {
  securityUtils = new SecurityUtils();

  decryptPayload = (req: Request) => {
    const data = req.body.data;
    return this.securityUtils.decode(data);
  };
}
