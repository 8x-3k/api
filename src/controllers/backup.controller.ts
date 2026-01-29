import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import cron from 'node-cron';
import { Request, Response } from 'express';
import { config } from '../config';
import { CommonUtils } from '../utils/common.utils';

class BackupController {
  nKeep = 3;
  dirExp = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
  commonUtils = new CommonUtils();

  runMongoDBBackup = async (req: Request, res: Response) => {
    try {
      await this.mongodb();
      return res.json({
        status: true,
        message: 'backup successful!',
      });
    } catch (error) {
      return res.status(400).json({
        status: false,
        message: this.commonUtils.getErrorMessage(error),
      });
    }
  };

  getDbName = () => {
    const segs = config.mongoUri?.split('/') || [];
    if (segs.length < 1) {
      console.log('[ERROR] MongoDB URI looks invalid!!');
      return false;
    }
    return segs[segs.length - 1];
  };

  getTodayIdentifier = () => {
    const dt = new Date();
    const year = dt.getFullYear().toString();
    const month = (dt.getMonth() + 1).toString().padStart(2, '0');
    const date = dt.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${date}`;
  };

  getMongoDBBackupDir = () => {
    return path.join(__dirname, '../../../MONGO_BACKUP');
  };

  generateBackupPath = async () => {
    const dirname = this.getTodayIdentifier();
    const dir = path.join(this.getMongoDBBackupDir(), dirname);
    console.log('[__dirname]', dir);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir);
    }
    return dir;
  };

  deletePrevBackups = async () => {
    console.log('[INFO][DB_BACKUP] Deleting old backups...');
    try {
      const backupDir = this.getMongoDBBackupDir();
      const children = fs
        .readdirSync(backupDir)
        .filter((fn) => this.dirExp.test(fn))
        .sort()
        .reverse();
      console.log('[children]', children);
      for (let i = this.nKeep; i < children.length; i++) {
        if (i < 0) continue;
        const dir = path.join(backupDir, children[i]);
        console.log('deleting...', dir);
        fs.rmSync(dir, { recursive: true, force: true });
      }
    } catch (e) {
      console.log('[ERROR][DB_BACKUP] While deleting previous backup...');
    }
  };

  mongodb = async () => {
    try {
      return new Promise(async (resolve, reject) => {
        const DB_NAME = this.getDbName();
        if (!DB_NAME) throw new Error('[ERROR][DB_BACKUP] Unable to get database name!');
        const dir = await this.generateBackupPath();
        await this.deletePrevBackups();

        const child = spawn('mongodump', [`--uri=${config.mongoUri}`, `--db=${DB_NAME}`, `--out=${dir}`]);

        child.stdout.on('data', (data) => {
          console.log('stdoup', data);
        });
        child.stderr.on('data', (data) => {
          console.log('stdoup', Buffer.from(data).toString());
        });
        child.on('error', (err) => {
          reject(err);
        });
        child.on('exit', (code, signal) => {
          if (code) {
            reject(`process exit with code ${code}`);
          } else if (signal) {
            reject(`process killed with signal ${signal}`);
          } else {
            console.log('backup success');
            resolve(true);
          }
        });
      });
    } catch (e) {
      console.log('[ERROR][DB_BACKUP] While processing a daily batch...');
    }
  };

  scheduleMongoBackup = () => {
    if (config.dbBackup !== 'true') {
      console.log('[INFO][DB_BACKUP] skipped scheduling a cron job');
    } else {
      cron.schedule('0 14 * * *', this.mongodb, { scheduled: true, timezone: 'Asia/Shanghai' });
      console.log('[INFO][DB_BACKUP] Scheduled a cron job!');
    }
  };
}

export const backupController = new BackupController();
