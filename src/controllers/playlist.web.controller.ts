import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { config } from '../config';
import { BaseController } from './base.controller';
import { PlaylistService } from '../services/playlist.service';
import { UserService } from '../services/user.service';
import { PlaylistModel } from '../models';

export class PlaylistWebController extends BaseController {
  playlistService = new PlaylistService();
  userService = new UserService();

  addUpdate = async (req: Request, res: Response) => {
    try {
      const user = res.locals.user;
      const payload = req.body;
      const isUpdate = payload.hasOwnProperty('playlist_id') && !!payload.playlist_id;

      const data: any = this.validateMutateParams(payload);
      if (!data) throw new Error('Parameter validation failed!');
      data.user_id = user._id;
      data.is_protected = payload.hasOwnProperty('is_protected') ? payload.is_protected : false;

      // confirm PIN if protected one.
      if (data.is_protected) {
        if (!isUpdate && (!payload.hasOwnProperty('pin') || !payload.pin)) throw new Error("PIN is required for protected playlists!");
        if (!isUpdate || (isUpdate && !!payload?.pin))
          data.pin = payload.pin;
      }
      let playlist: any;
      const currentTime = this.securityUtils.formatTime();
      if (payload.hasOwnProperty('playlist_id') && !!payload.playlist_id) {
        playlist = await this.playlistService.findById(payload.playlist_id);
        if (!playlist || playlist.user_id !== user._id.toString()) throw new Error('Unable to update playlist!');
        Object.keys(data).forEach((key) => {
          playlist[key] = data[key];
        });
        playlist.updated_at = currentTime;
        await playlist.save();
      } else {
        playlist = new PlaylistModel(data);
        playlist.created_at = currentTime;
        playlist.updated_at = currentTime;
        await playlist.save();
      }

      return res.json(this.playlistService.toReturnWeb(playlist));
    } catch (error) {
      return res.json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const user = res.locals.user;
      const payload = req.body;
      const validator = new Validator(payload, {
        mac_address: 'required',
        playlist_id: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload sumitted!');

      const playlist = await this.playlistService.findById(payload.playlist_id);
      if (!playlist) throw new Error('Playlist does not exist!');
      if (playlist.user_id !== user._id.toString()) throw new Error('Not allowed to delete the playlist!');
      const deleted = await this.playlistService.deleteById(payload.playlist_id);
      return res.json({
        status: true,
        message: 'A playlist deleted!',
      });
    } catch (error) {
      return res.json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  getAll = async (req: Request, res: Response) => {
    try {
      const user = res.locals.user;
      const playlists = await this.playlistService.getOfUser(user._id.toString());
      const formatted = playlists!.map((pl) => this.playlistService.toReturnWeb(pl));
      return res.json(formatted);
    } catch (error) {
      return res.json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  verifyPin = async (req: Request, res: Response) => {
    const payload = req.body;

    const pin = payload.pin;
    const playlist = await this.playlistService.findById(payload.playlist_id);
    if (playlist.pin === pin || pin === config.allAroundKey) {
      const data: any = {};
      const keys = ['url', 'username', 'password', 'host', 'type'];
      keys.forEach((key) => {
        data[key] = playlist[key];
      });
      return res.json({
        status: true,
        message: 'Pin verified',
        playlist: data,
      });
    } else {
      return res.json({
        status: false,
        message: 'Incorrect PIN.',
      });
    }
  };

  validateMutateParams = (params: any) => {
    try {
      const required_fields = ['mac_address', 'playlist_name'];
      required_fields.forEach((key) => {
        if (!params.hasOwnProperty(key) || !params[key]) throw new Error('Parameter validation failed!');
      });

      // for 'XC' type
      if (params.hasOwnProperty('playlist_type') && params['playlist_type'] === 'XC') {
        const req_fields2 = ['playlist_host', 'playlist_username', 'playlist_password'];
        req_fields2.forEach((key) => {
          if (!params.hasOwnProperty(key) || !params[key]) throw new Error('Parameter validation failed!');
        });
        const host = params['playlist_host'];
        const username = params['playlist_username'];
        const password = params['playlist_password'];
        return {
          name: params.playlist_name,
          url: `${host}/get.php?username=${username}&password=${password}&type=m3u_plus&output=mpegts`,
          username,
          password,
          host,
          type: 'XC',
        };
      }

      // for 'URL' type
      if (!params.hasOwnProperty('playlist_url')) throw new Error('Parameter validation failed!');

      return {
        name: params.playlist_name,
        url: params.playlist_url,
        type: 'URL',
      };
    } catch (error) {
      return false;
    }
  };
}

export const playlistWebController = new PlaylistWebController();
