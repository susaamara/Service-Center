const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const AWS = require('aws-sdk');
const archiver = require('archiver');
const moment = require('moment');

class BackupManager {
    constructor(configPath) {
        this.config = JSON.parse(fs.readFileSync(configPath, 'utf8')).backup;
        this.setupAWS();
    }

    setupAWS() {
        AWS.config.update({
            accessKeyId: this.config.cloud.access_key_id,
            secretAccessKey: this.config.cloud.secret_access_key,
            region: this.config.cloud.region
        });
        this.s3 = new AWS.S3();
    }

    async createBackup() {
        const timestamp = moment().format('YYYYMMDD_HHmmss');
        const backupDir = this.config.local_backup_dir;
        
        // Create backup directory if it doesn't exist
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }

        try {
            // 1. Backup database
            await this.backupDatabase(timestamp);
            
            // 2. Backup application files
            await this.backupApplication(timestamp);
            
            // 3. Create backup info file
            this.createBackupInfo(timestamp);
            
            // 4. Upload to cloud if configured
            if (this.config.cloud && this.config.cloud.bucket_name) {
                await this.uploadToCloud(timestamp);
            }
            
            // 5. Cleanup old backups (both local and cloud)
            await this.cleanupOldBackups();
            
            console.log(`Backup completed successfully: ${timestamp}`);
        } catch (error) {
            console.error('Backup failed:', error);
            throw error;
        }
    }

    async backupDatabase(timestamp) {
        const dbConfig = this.config.database;
        const backupFile = path.join(this.config.local_backup_dir, `database_backup_${timestamp}.sql`);
        
        const pgDumpCommand = `pg_dump -U ${dbConfig.username} -h ${dbConfig.host} -p ${dbConfig.port} ${dbConfig.name} > "${backupFile}"`;
        
        return new Promise((resolve, reject) => {
            const child = exec(pgDumpCommand, { env: { ...process.env, PGPASSWORD: dbConfig.password } }, (error, stdout, stderr) => {
                if (error) {
                    reject(error);
                } else {
                    console.log(`Database backup created: ${backupFile}`);
                    resolve();
                }
            });
        });
    }

    async backupApplication(timestamp) {
        const backupFile = path.join(this.config.local_backup_dir, `application_backup_${timestamp}.zip`);
        const projectDir = path.resolve(__dirname, '..'); // Go up one level to project root
        
        return new Promise((resolve, reject) => {
            const output = fs.createWriteStream(backupFile);
            const archive = archiver('zip', {
                zlib: { level: 9 }
            });

            output.on('close', () => {
                console.log(`Application backup created: ${backupFile} (${archive.pointer()} bytes)`);
                resolve();
            });

            archive.on('error', (err) => {
                reject(err);
            });

            archive.pipe(output);

            // Add project files (excluding node_modules, backups, and uploads)
            archive.glob('**/*', {
                cwd: projectDir,
                ignore: [
                    'node_modules/**',
                    'backups/**',
                    'uploads/**',
                    '*.log',
                    '.git/**',
                    'backup_*.sql',
                    'application_backup_*.zip',
                    'backup_info_*.txt'
                ]
            });

            archive.finalize();
        });
    }

    createBackupInfo(timestamp) {
        const infoFile = path.join(this.config.local_backup_dir, `backup_info_${timestamp}.txt`);
        const info = {
            timestamp: timestamp,
            created_at: new Date().toISOString(),
            database_backup: `database_backup_${timestamp}.sql`,
            application_backup: `application_backup_${timestamp}.zip`,
            retention_days: this.config.retention_days
        };
        
        fs.writeFileSync(infoFile, JSON.stringify(info, null, 2));
        console.log(`Backup info created: ${infoFile}`);
    }

    async uploadToCloud(timestamp) {
        const files = [
            `database_backup_${timestamp}.sql`,
            `application_backup_${timestamp}.zip`,
            `backup_info_${timestamp}.txt`
        ];

        for (const file of files) {
            const filePath = path.join(this.config.local_backup_dir, file);
            if (fs.existsSync(filePath)) {
                await this.uploadFileToS3(filePath, file);
            }
        }
    }

    async uploadFileToS3(localPath, fileName) {
        const fileContent = fs.readFileSync(localPath);
        const params = {
            Bucket: this.config.cloud.bucket_name,
            Key: `backups/${fileName}`,
            Body: fileContent
        };

        return new Promise((resolve, reject) => {
            this.s3.upload(params, (err, data) => {
                if (err) {
                    console.error(`Failed to upload to cloud: ${err.message}`);
                    // Don't reject here, as local backup is still valid
                    resolve();
                } else {
                    console.log(`Uploaded to cloud: ${data.Location}`);
                    resolve();
                }
            });
        });
    }

    async cleanupOldBackups() {
        const cutoffDate = moment().subtract(this.config.retention_days, 'days');
        const backupDir = this.config.local_backup_dir;

        if (!fs.existsSync(backupDir)) return;

        const files = fs.readdirSync(backupDir);
        
        for (const file of files) {
            const filePath = path.join(backupDir, file);
            const stats = fs.statSync(filePath);
            const fileDate = moment(stats.mtime);
            
            if (fileDate.isBefore(cutoffDate)) {
                fs.unlinkSync(filePath);
                console.log(`Deleted old local backup: ${file}`);
            }
        }

        // Cleanup cloud backups if cloud storage is configured
        if (this.config.cloud && this.config.cloud.bucket_name) {
            await this.cleanupCloudBackups();
        }
    }

    async cleanupCloudBackups() {
        const cutoffDate = moment().subtract(this.config.retention_days, 'days');
        
        const params = {
            Bucket: this.config.cloud.bucket_name,
            Prefix: 'backups/'
        };

        try {
            const data = await this.s3.listObjectsV2(params).promise();
            
            for (const obj of data.Contents) {
                const objDate = moment(obj.LastModified);
                if (objDate.isBefore(cutoffDate)) {
                    await this.s3.deleteObject({
                        Bucket: this.config.cloud.bucket_name,
                        Key: obj.Key
                    }).promise();
                    console.log(`Deleted old cloud backup: ${obj.Key}`);
                }
            }
        } catch (error) {
            console.error(`Failed to cleanup cloud backups: ${error.message}`);
        }
    }

    async listBackups() {
        const params = {
            Bucket: this.config.cloud.bucket_name,
            Prefix: 'backups/'
        };

        try {
            const data = await this.s3.listObjectsV2(params).promise();
            console.log('Available cloud backups:');
            data.Contents.forEach(obj => {
                console.log(`- ${obj.Key} (${moment(obj.LastModified).format('YYYY-MM-DD HH:mm:ss')})`);
            });
        } catch (error) {
            console.error(`Failed to list cloud backups: ${error.message}`);
        }
    }

    // Method to list local backups
    listLocalBackups() {
        const backupDir = this.config.local_backup_dir;
        
        if (!fs.existsSync(backupDir)) {
            console.log('No local backup directory found.');
            return [];
        }

        const files = fs.readdirSync(backupDir);
        const backupFiles = files.filter(file => 
            file.includes('_backup_') || file.includes('backup_info_')
        );

        console.log('Available local backups:');
        backupFiles.forEach(file => {
            const filePath = path.join(backupDir, file);
            const stats = fs.statSync(filePath);
            console.log(`- ${file} (${moment(stats.mtime).format('YYYY-MM-DD HH:mm:ss')})`);
        });

        return backupFiles;
    }

    // Method to backup only to local storage
    async createLocalBackupOnly() {
        const timestamp = moment().format('YYYYMMDD_HHmmss');
        const backupDir = this.config.local_backup_dir;
        
        // Create backup directory if it doesn't exist
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }

        try {
            // 1. Backup database
            await this.backupDatabase(timestamp);
            
            // 2. Backup application files
            await this.backupApplication(timestamp);
            
            // 3. Create backup info file
            this.createBackupInfo(timestamp);
            
            // 4. Cleanup old local backups
            await this.cleanupOldLocalBackups();
            
            console.log(`Local backup completed successfully: ${timestamp}`);
        } catch (error) {
            console.error('Local backup failed:', error);
            throw error;
        }
    }

    async cleanupOldLocalBackups() {
        const cutoffDate = moment().subtract(this.config.retention_days, 'days');
        const backupDir = this.config.local_backup_dir;

        if (!fs.existsSync(backupDir)) return;

        const files = fs.readdirSync(backupDir);
        
        for (const file of files) {
            const filePath = path.join(backupDir, file);
            const stats = fs.statSync(filePath);
            const fileDate = moment(stats.mtime);
            
            if (fileDate.isBefore(cutoffDate)) {
                fs.unlinkSync(filePath);
                console.log(`Deleted old local backup: ${file}`);
            }
        }
    }
}

module.exports = BackupManager;