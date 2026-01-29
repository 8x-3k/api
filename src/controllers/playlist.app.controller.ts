import { Request, Response } from 'express';
import { Validator } from 'node-input-validator';
import { BaseController } from './base.controller';
import { PlaylistService } from '../services/playlist.service';
import { UserService } from '../services/user.service';
import { DeviceUtils } from '../utils/device.utils';
import { PlaylistModel } from '../models';

export class PlaylistAppController extends BaseController {
  playlistService = new PlaylistService();
  userService = new UserService();
  deviceUtils = new DeviceUtils();

  addUpdate = async (req: Request, res: Response, skipEncrypt: boolean = false) => {
    try {
      let decoded;
      if (!skipEncrypt) {
        decoded = this.securityUtils.decode(req.body.data);
        if (!decoded) throw new Error('Invalid payload');
      } else
        decoded = req.body;
      const validator = new Validator(decoded, {
        mac_address: 'required|string',
        playlist_name: 'required',
        playlist_url: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const user = await this.userService.getByMacAddress(decoded.mac_address);
      if (!user) throw new Error('Unable to identify user!');

      const playlistData: any = {
        user_id: user._id,
        name: decoded.playlist_name,
        url: decoded.playlist_url,
      };
      let playlist: any;
      const currentTime = this.securityUtils.formatTime();
      if (decoded.hasOwnProperty('playlist_id') && !!decoded.playlist_id) {
        // then update it.
        playlist = await this.playlistService.findById(decoded.playlist_id);
        if (!playlist || playlist.user_id !== user._id.toString()) throw new Error('Not able to update playlist');
        Object.keys(playlistData).forEach((key: string) => {
          playlist[key] = playlistData[key];
        });
        playlist.updated_at = currentTime
        await playlist.save();
      } else {
        playlist = new PlaylistModel(playlistData);
        playlist.updated_at = currentTime;
        playlist.created_at = currentTime;
        await playlist.save();
      }

      return res.json(this.playlistService.toReturn(playlist));
    } catch (error) {
      return res.json({
        status: false,
        message: this.securityUtils.getErrorMessage(error),
      });
    }
  };

  addUpdateWithEncrypt = async (req: Request, res: Response) => {
    return this.addUpdate(req, res, false);
  }

  addUpdateWithoutEncrypt = async (req: Request, res: Response) => {
    const user = await this.userService.getByMacAddress(req.body.mac_address);
    if (!user) throw new Error('Wrong mac address submitted');
    if (!this.deviceUtils.isAppleApp(user.app_type))
      return res.json({
        status: false,
        message: 'Permission denied!',
      });
    return this.addUpdate(req, res, true);
  }

  delete = async (req: Request, res: Response, skipEncrypt: boolean = false) => {
    try {
      let decoded;
      if (!skipEncrypt) {
        decoded = this.securityUtils.decode(req.body.data);
        if (!decoded) throw new Error('Invalid payload!');
      } else
        decoded = req.body;

      const validator = new Validator(decoded, {
        mac_address: 'required',
        playlist_id: 'required',
      });
      const isValid = await validator.check();
      if (!isValid) throw new Error('Invalid payload submitted!');

      const user = await this.userService.getByMacAddress(decoded.mac_address);
      if (!user) throw new Error('Unable to identify user!');
      const playlist = await this.playlistService.findById(decoded.playlist_id);
      if (!playlist) throw new Error('Playlist does not exist!');
      // console.log('is the right owner?', playlist.user_id, user._id, typeof playlist.user_id, typeof user._id);
      if (playlist.user_id !== user._id.toString()) throw new Error('Not allowed to delete the playlist!');

      await this.playlistService.deleteById(playlist._id);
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

  deleteWithEncrypt = async (req: Request, res: Response) => {
    return this.delete(req, res, false);
  }

  deleteWithoutEncrypt = async (req: Request, res: Response) => {
    const user = await this.userService.getByMacAddress(req.body.mac_address);
    if (!user) throw new Error('Wrong mac address submitted');
    if (!this.deviceUtils.isAppleApp(user.app_type))
      return res.json({
        status: false,
        message: 'Permission denied!',
      });
    return this.delete(req, res, true);
  }
}

export const playlistAppController = new PlaylistAppController();
