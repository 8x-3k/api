import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { ADMIN_RESELLER, PLAYLIST_TYPE_URL, PLAYLIST_TYPE_XC } from '../../config';
import { BaseController } from '../base.controller';
import { PlaylistModel, UserModel } from '../../models';
import { AdminService, PlaylistService } from '../../services';
import { CommonUtils } from '../../utils/common.utils';

export class AdminPlaylistController extends BaseController {
  adminService = new AdminService();
  playlistService = new PlaylistService();
  commonUtils = new CommonUtils();

  massChangeHostname = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error('Permission denied!');

      const validator = new Validator(req.body, {
        new: 'required',
        old: 'required',
      });
      const hostnames = {
        old: req.body.old.host,
        new: req.body.new.host,
      };
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const users = (await UserModel.find({ admin: admin._id.toString() })) || [];
      console.log('[users]', users.length)
      const userIds = users.map((user) => user._id.toString());
      const playlists = (await PlaylistModel.find({ user_id: { $in: userIds } })) || [];
      const batch = 200;
      const nBatch = Math.floor(playlists.length / batch) + 1;
      let totalUpdated = 0;
      // const oldHostnameWithSlash = hostnames.old[hostnames.old.length - 1] === '/' ? hostnames.old : hostnames.old + '/';
      const oldHostnameWithSlash = hostnames.old[hostnames.old.length - 1] === '/' ? hostnames.old : hostnames.old.substring(0, hostnames.old.length - 1);
      const old = hostnames.old.toLowerCase();
      for (let i = 0; i < nBatch; i++) {
        const items = playlists.splice(0, batch);
        await Promise.all(
          items.map((pl, j) => {
            if (pl.type === PLAYLIST_TYPE_XC && (pl.host || "").toLowerCase().includes(old)) {
              pl.host = hostnames.new;
              pl.url = this.playlistService.getXCUrl(pl);
              return pl.save();
            } else if (pl.type === PLAYLIST_TYPE_URL && (pl.url || "").toLowerCase().includes(oldHostnameWithSlash)) {
              // const segs = pl.url.split('?');
              // segs[0] = segs[0].replace(hostnames.old, hostnames.new);
              // pl.url = segs.join('?');
              pl.url = pl.url.replace(hostnames.old, hostnames.new);
              return pl.save();
            }
            return null;
          })
        )
          .then((updatedItems) => updatedItems.filter((it) => !!it).length)
          .then((nUpdated) => {
            totalUpdated += nUpdated;
          });
      }

      return res.json({
        status: true,
        message: 'success',
        totalUpdated,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  massChangePort = async (req: Request, res: Response) => {
    try {
      const admin = res.locals.admin;
      if (admin.role !== ADMIN_RESELLER) throw new Error('Permission denied!');
      const hostnames = req.body;
      const validator = new Validator(hostnames, {
        new: 'required',
        old: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const users = (await UserModel.find({ admin: admin._id.toString() })) || [];
      const userIds = users.map((user) => user._id.toString());
      const playlists = (await PlaylistModel.find({ user_id: { $in: userIds } })) || [];
      const batch = 200;
      const nBatch = Math.floor(playlists.length / batch) + 1;
      let totalUpdated = 0;
      for (let i = 0; i < nBatch; i++) {
        const items = playlists.splice(0, batch);
        await Promise.all(
          items.map((pl, j) => {
            if (pl.type === PLAYLIST_TYPE_XC && pl.host.includes(hostnames.old)) {
              pl.host = pl.host.replace(hostnames.old, hostnames.new);
              pl.url = this.playlistService.getXCUrl(pl);
              return pl.save();
            } else if (pl.type === PLAYLIST_TYPE_URL && pl.url.includes(hostnames.old)) {
              const segs = pl.url.split('?');
              segs[0] = segs[0].replace(hostnames.old, hostnames.new);
              pl.url = segs.join('?');
              return pl.save();
            }
            return null;
          })
        )
          .then((updatedItems) => updatedItems.filter((it) => !!it).length)
          .then((nUpdated) => {
            totalUpdated += nUpdated;
          });
      }

      return res.json({
        status: true,
        message: 'success',
        totalUpdated,
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };
}

export const adminPlaylistController = new AdminPlaylistController();
