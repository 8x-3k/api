import { Request, Response } from 'express';
import { DemoModel } from '../models';
import services, { StatService } from '../services';

export class DemoController {
  statService = new StatService();

  create = async (req: Request, res: Response) => {
    const name = Date.now().toString();
    const newDemo = new DemoModel({ name, id: 7 });
    const demo = await newDemo.save();
    return res.status(201).json(demo);
  };

  getById = async (req: Request, res: Response) => {
    return services.demo.findById(req.params.id)?.then((demo) => res.json(demo));
  };

  timeZoneTest = (req: Request, res: Response) => {
    const tz = req.body.tz !== undefined ? req.body.tz : -480;
    const days = this.statService.getLast7Days(tz);
    res.json(days);
  };
}

export const demoController = new DemoController();
