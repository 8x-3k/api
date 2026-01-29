import { Request, Response } from 'express';
import { AdminService } from '../services/admin.service';

export class AdminController {
  adminService = new AdminService();

  deleteAll = (req: Request, res: Response) => {
    return this.adminService.deleteAll()?.then((deleted) => res.json(deleted));
  };
}

export const adminController = new AdminController();
