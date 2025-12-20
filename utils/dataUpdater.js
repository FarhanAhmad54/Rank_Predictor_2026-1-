/**
 * Data Updater Module
 * Handles data validation, backup, and update operations
 */

const fs = require('fs');
const path = require('path');
const scraper = require('./scraper');

const DATA_DIR = path.join(__dirname, '..', 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const LOG_FILE = path.join(DATA_DIR, 'update-log.json');

// Ensure directories exist
if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

/**
 * Load update log
 */
function loadUpdateLog() {
    try {
        if (fs.existsSync(LOG_FILE)) {
            return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
        }
    } catch (error) {
        console.error('[Updater] Error loading update log:', error.message);
    }
    return {
        lastUpdate: null,
        lastSuccess: null,
        totalUpdates: 0,
        updates: []
    };
}

/**
 * Save update log
 */
function saveUpdateLog(log) {
    try {
        // Keep only last 100 updates
        if (log.updates.length > 100) {
            log.updates = log.updates.slice(-100);
        }
        fs.writeFileSync(LOG_FILE, JSON.stringify(log, null, 2));
    } catch (error) {
        console.error('[Updater] Error saving update log:', error.message);
    }
}

/**
 * Add entry to update log
 */
function logUpdate(source, status, message, data = null) {
    const log = loadUpdateLog();
    const entry = {
        timestamp: new Date().toISOString(),
        source,
        status,
        message,
        dataKeys: data ? Object.keys(data) : null
    };

    log.updates.push(entry);
    log.lastUpdate = entry.timestamp;
    log.totalUpdates++;

    if (status === 'success') {
        log.lastSuccess = entry.timestamp;
    }

    saveUpdateLog(log);
    return entry;
}

/**
 * Create backup of a data file
 */
function backupDataFile(filename) {
    try {
        const sourcePath = path.join(DATA_DIR, filename);
        if (!fs.existsSync(sourcePath)) {
            console.log(`[Updater] No file to backup: ${filename}`);
            return null;
        }

        const timestamp = new Date().toISOString().split('T')[0];
        const backupName = `${path.basename(filename, '.json')}-${timestamp}.json`;
        const backupPath = path.join(BACKUP_DIR, backupName);

        // Don't create duplicate backups for same day
        if (fs.existsSync(backupPath)) {
            console.log(`[Updater] Backup already exists for today: ${backupName}`);
            return backupPath;
        }

        fs.copyFileSync(sourcePath, backupPath);
        console.log(`[Updater] Backup created: ${backupName}`);

        // Clean up old backups (keep last 30 days)
        cleanOldBackups(filename);

        return backupPath;
    } catch (error) {
        console.error(`[Updater] Backup failed for ${filename}:`, error.message);
        return null;
    }
}

/**
 * Clean up old backup files
 */
function cleanOldBackups(baseFilename, keepDays = 30) {
    try {
        const baseName = path.basename(baseFilename, '.json');
        const files = fs.readdirSync(BACKUP_DIR);
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - keepDays);

        files.forEach(file => {
            if (file.startsWith(baseName)) {
                const dateMatch = file.match(/(\d{4}-\d{2}-\d{2})/);
                if (dateMatch) {
                    const fileDate = new Date(dateMatch[1]);
                    if (fileDate < cutoffDate) {
                        const filePath = path.join(BACKUP_DIR, file);
                        fs.unlinkSync(filePath);
                        console.log(`[Updater] Deleted old backup: ${file}`);
                    }
                }
            }
        });
    } catch (error) {
        console.error('[Updater] Error cleaning old backups:', error.message);
    }
}

/**
 * Load existing data file
 */
function loadDataFile(filename) {
    try {
        const filepath = path.join(DATA_DIR, filename);
        if (fs.existsSync(filepath)) {
            return JSON.parse(fs.readFileSync(filepath, 'utf8'));
        }
    } catch (error) {
        console.error(`[Updater] Error loading ${filename}:`, error.message);
    }
    return null;
}

/**
 * Save data file
 */
function saveDataFile(filename, data) {
    try {
        const filepath = path.join(DATA_DIR, filename);
        fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
        console.log(`[Updater] Data saved: ${filename}`);
        return true;
    } catch (error) {
        console.error(`[Updater] Error saving ${filename}:`, error.message);
        return false;
    }
}

/**
 * Validate NEET data structure
 */
function validateNEETData(data) {
    if (!data || typeof data !== 'object') return false;
    if (!data.years || typeof data.years !== 'object') return false;

    // Check for required fields in years
    for (const year of Object.keys(data.years)) {
        const yearData = data.years[year];
        if (!yearData.totalCandidates || !yearData.cutoffs) {
            console.warn(`[Validator] Missing required fields in NEET ${year}`);
        }
    }

    return true;
}

/**
 * Validate JEE data structure
 */
function validateJEEData(data) {
    if (!data || typeof data !== 'object') return false;
    if (!data.jeeMain && !data.jeeAdvanced) return false;

    return true;
}

/**
 * Merge new data with existing data
 */
function mergeData(existingData, newData, source) {
    if (!existingData) return newData;
    if (!newData) return existingData;

    const merged = JSON.parse(JSON.stringify(existingData)); // Deep clone

    // Add metadata about the update
    merged._lastUpdated = new Date().toISOString();
    merged._source = source;

    // Merge new year data if present
    if (newData.year && typeof newData.year === 'string') {
        if (!merged.years) merged.years = {};
        merged.years[newData.year] = {
            ...merged.years[newData.year],
            ...newData.data,
            _updatedAt: new Date().toISOString()
        };
    }

    // Merge announcements/notices
    if (newData.notices || newData.announcements) {
        merged._latestNotices = newData.notices || newData.announcements;
    }

    return merged;
}

/**
 * Process scraped data and update files
 */
async function processScrapedData(scrapedResults) {
    const results = {
        timestamp: new Date().toISOString(),
        updates: [],
        errors: []
    };

    try {
        const { sources } = scrapedResults;

        // Process NEET stats
        if (sources?.neetStats?.status === 'fulfilled' && sources.neetStats.data) {
            console.log('[Updater] Processing NEET stats...');
            backupDataFile('neet-data.json');

            const existingData = loadDataFile('neet-data.json');
            const mergedData = mergeData(existingData, sources.neetStats.data, 'NTA_NEET');

            if (validateNEETData(mergedData)) {
                if (saveDataFile('neet-data.json', mergedData)) {
                    results.updates.push({ source: 'NEET', status: 'success' });
                    logUpdate('NEET', 'success', 'NEET data updated from NTA');
                }
            } else {
                results.errors.push({ source: 'NEET', error: 'Validation failed' });
                logUpdate('NEET', 'failed', 'NEET data validation failed');
            }
        }

        // Process JEE Main stats
        if (sources?.jeeMainStats?.status === 'fulfilled' && sources.jeeMainStats.data) {
            console.log('[Updater] Processing JEE Main stats...');
            backupDataFile('jee-data.json');

            const existingData = loadDataFile('jee-data.json');
            const mergedData = mergeData(existingData, sources.jeeMainStats.data, 'NTA_JEE');

            if (validateJEEData(mergedData)) {
                if (saveDataFile('jee-data.json', mergedData)) {
                    results.updates.push({ source: 'JEE_MAIN', status: 'success' });
                    logUpdate('JEE_MAIN', 'success', 'JEE Main data updated from NTA');
                }
            } else {
                results.errors.push({ source: 'JEE_MAIN', error: 'Validation failed' });
                logUpdate('JEE_MAIN', 'failed', 'JEE Main data validation failed');
            }
        }

        // Process JoSAA cutoffs  
        if (sources?.josaaCutoffs?.status === 'fulfilled' && sources.josaaCutoffs.data) {
            console.log('[Updater] Processing JoSAA cutoffs...');

            // Store JoSAA data in separate file
            const josaData = {
                _lastUpdated: new Date().toISOString(),
                cutoffs: sources.josaaCutoffs.data
            };

            if (saveDataFile('josaa-cutoffs.json', josaData)) {
                results.updates.push({ source: 'JOSAA', status: 'success' });
                logUpdate('JOSAA', 'success', 'JoSAA cutoffs data updated');
            }
        }

        // Process MCC data
        if (sources?.mccData?.status === 'fulfilled' && sources.mccData.data) {
            console.log('[Updater] Processing MCC data...');

            const mccDataFile = {
                _lastUpdated: new Date().toISOString(),
                counseling: sources.mccData.data
            };

            if (saveDataFile('mcc-data.json', mccDataFile)) {
                results.updates.push({ source: 'MCC', status: 'success' });
                logUpdate('MCC', 'success', 'MCC counseling data updated');
            }
        }

        // Store announcements
        if (sources?.ntaAnnouncements?.status === 'fulfilled' && sources.ntaAnnouncements.data?.length > 0) {
            console.log('[Updater] Processing NTA announcements...');

            const announcementsFile = {
                _lastUpdated: new Date().toISOString(),
                announcements: sources.ntaAnnouncements.data
            };

            if (saveDataFile('nta-announcements.json', announcementsFile)) {
                results.updates.push({ source: 'NTA_ANNOUNCEMENTS', status: 'success' });
                logUpdate('NTA_ANNOUNCEMENTS', 'success', `${sources.ntaAnnouncements.data.length} announcements fetched`);
            }
        }

    } catch (error) {
        console.error('[Updater] Error processing scraped data:', error.message);
        results.errors.push({ source: 'GENERAL', error: error.message });
        logUpdate('GENERAL', 'error', error.message);
    }

    return results;
}

/**
 * Main update function - run full update cycle
 */
async function runFullUpdate() {
    console.log('\n[Updater] ========================================');
    console.log('[Updater] Starting full data update cycle...');
    console.log('[Updater] Timestamp:', new Date().toISOString());
    console.log('[Updater] ========================================\n');

    const startTime = Date.now();

    // Log update start
    logUpdate('SYSTEM', 'started', 'Full update cycle started');

    try {
        // Step 1: Scrape all sources
        console.log('[Updater] Step 1: Scraping data sources...');
        const scrapedData = await scraper.runAllScrapers();

        // Step 2: Process and update data files
        console.log('[Updater] Step 2: Processing scraped data...');
        const results = await processScrapedData(scrapedData);

        // Step 3: Log completion
        const duration = Date.now() - startTime;
        console.log('\n[Updater] ========================================');
        console.log('[Updater] Update cycle completed');
        console.log('[Updater] Duration:', duration, 'ms');
        console.log('[Updater] Updates:', results.updates.length);
        console.log('[Updater] Errors:', results.errors.length);
        console.log('[Updater] ========================================\n');

        logUpdate('SYSTEM', 'completed', `Update completed in ${duration}ms`, {
            updates: results.updates.length,
            errors: results.errors.length
        });

        return {
            success: true,
            duration,
            ...results
        };

    } catch (error) {
        console.error('[Updater] Critical error during update:', error.message);
        logUpdate('SYSTEM', 'failed', error.message);

        return {
            success: false,
            error: error.message,
            duration: Date.now() - startTime
        };
    }
}

/**
 * Get current update status
 */
function getUpdateStatus() {
    const log = loadUpdateLog();

    // Get list of backup files
    let backups = [];
    try {
        backups = fs.readdirSync(BACKUP_DIR).slice(-10); // Last 10 backups
    } catch (e) {
        console.error('[Updater] Error reading backups:', e.message);
    }

    return {
        lastUpdate: log.lastUpdate,
        lastSuccess: log.lastSuccess,
        totalUpdates: log.totalUpdates,
        recentUpdates: log.updates.slice(-10),
        backups
    };
}

module.exports = {
    runFullUpdate,
    getUpdateStatus,
    loadUpdateLog,
    backupDataFile,
    loadDataFile,
    saveDataFile,
    logUpdate
};
