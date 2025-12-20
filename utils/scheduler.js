/**
 * Scheduler Module
 * Handles scheduled data updates using node-cron
 */

const cron = require('node-cron');
const NodeCache = require('node-cache');
const dataUpdater = require('./dataUpdater');

// Cache to prevent duplicate runs
const updateLock = new NodeCache({ stdTTL: 3600 }); // 1 hour lock

// Scheduler configuration
const SCHEDULES = {
    // Daily update at 6 AM IST (00:30 UTC)
    DAILY: '30 0 * * *',

    // Every 6 hours
    FREQUENT: '0 */6 * * *',

    // Weekly on Sunday at 6 AM IST
    WEEKLY: '30 0 * * 0',

    // Every minute (for testing only)
    TEST: '* * * * *'
};

let scheduledJobs = [];
let isRunning = false;

/**
 * Run update with lock to prevent concurrent executions
 */
async function runUpdateWithLock(source = 'SCHEDULED') {
    const lockKey = 'update-running';

    // Check if update is already running
    if (updateLock.get(lockKey)) {
        console.log('[Scheduler] Update already in progress, skipping...');
        return {
            success: false,
            reason: 'Update already in progress'
        };
    }

    try {
        // Acquire lock
        updateLock.set(lockKey, true, 1800); // 30 minute lock
        isRunning = true;

        console.log(`[Scheduler] Starting scheduled update (${source})...`);
        const result = await dataUpdater.runFullUpdate();

        return result;

    } catch (error) {
        console.error('[Scheduler] Scheduled update failed:', error.message);
        return {
            success: false,
            error: error.message
        };

    } finally {
        // Release lock
        updateLock.del(lockKey);
        isRunning = false;
    }
}

/**
 * Start scheduled updates
 */
function startScheduler(schedule = 'DAILY') {
    const cronExpression = SCHEDULES[schedule] || SCHEDULES.DAILY;

    console.log(`[Scheduler] Starting scheduler with ${schedule} schedule: ${cronExpression}`);

    // Validate cron expression
    if (!cron.validate(cronExpression)) {
        console.error('[Scheduler] Invalid cron expression:', cronExpression);
        return false;
    }

    // Create scheduled job
    const job = cron.schedule(cronExpression, async () => {
        console.log(`[Scheduler] Cron triggered at ${new Date().toISOString()}`);
        await runUpdateWithLock('CRON');
    }, {
        scheduled: true,
        timezone: 'Asia/Kolkata' // IST timezone
    });

    scheduledJobs.push({
        schedule,
        expression: cronExpression,
        job,
        startedAt: new Date().toISOString()
    });

    console.log(`[Scheduler] Scheduler started successfully`);
    return true;
}

/**
 * Stop all scheduled jobs
 */
function stopScheduler() {
    console.log('[Scheduler] Stopping all scheduled jobs...');

    scheduledJobs.forEach(({ job }) => {
        job.stop();
    });

    scheduledJobs = [];
    console.log('[Scheduler] All jobs stopped');
}

/**
 * Trigger manual update
 */
async function triggerManualUpdate() {
    console.log('[Scheduler] Manual update triggered');
    return await runUpdateWithLock('MANUAL');
}

/**
 * Get scheduler status
 */
function getSchedulerStatus() {
    return {
        isRunning,
        scheduledJobs: scheduledJobs.map(({ schedule, expression, startedAt }) => ({
            schedule,
            expression,
            startedAt
        })),
        nextRun: scheduledJobs.length > 0 ? 'Check cron expression' : 'No jobs scheduled',
        updateStatus: dataUpdater.getUpdateStatus()
    };
}

/**
 * Initialize scheduler with default settings
 */
function initScheduler() {
    console.log('[Scheduler] Initializing scheduler...');

    // Start with daily schedule by default
    startScheduler('DAILY');

    // Run initial update after 5 minutes of server start (to avoid blocking startup)
    setTimeout(async () => {
        console.log('[Scheduler] Running initial update check...');
        const status = dataUpdater.getUpdateStatus();

        // If no update in last 24 hours, run update
        if (!status.lastSuccess) {
            console.log('[Scheduler] No previous updates found, running initial update...');
            await runUpdateWithLock('INITIAL');
        } else {
            const lastUpdate = new Date(status.lastSuccess);
            const hoursSinceUpdate = (Date.now() - lastUpdate.getTime()) / (1000 * 60 * 60);

            if (hoursSinceUpdate > 24) {
                console.log(`[Scheduler] Last update was ${hoursSinceUpdate.toFixed(1)} hours ago, running update...`);
                await runUpdateWithLock('INITIAL');
            } else {
                console.log(`[Scheduler] Last update was ${hoursSinceUpdate.toFixed(1)} hours ago, skipping initial update`);
            }
        }
    }, 5 * 60 * 1000); // 5 minutes after start

    return true;
}

module.exports = {
    startScheduler,
    stopScheduler,
    triggerManualUpdate,
    getSchedulerStatus,
    initScheduler,
    SCHEDULES
};
