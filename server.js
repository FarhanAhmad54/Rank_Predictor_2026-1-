const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { body, query, validationResult } = require('express-validator');
const path = require('path');

const rankPredictor = require('./utils/rankPredictor');
const scheduler = require('./utils/scheduler');
const dataUpdater = require('./utils/dataUpdater');

const app = express();
const PORT = process.env.PORT || 8650;

// ===========================================
// SECURITY MIDDLEWARE
// ===========================================

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "https:", "http:"],
        },
    },
    crossOriginEmbedderPolicy: false,
}));

app.use(cors({
    origin: process.env.NODE_ENV === 'production'
        ? ['https://yourdomain.com']
        : ['http://localhost:8650', 'http://127.0.0.1:8650'],
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
    credentials: true
}));

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
        error: 'Too many requests, please try again after 15 minutes',
        retryAfter: '15 minutes'
    },
    standardHeaders: true,
    legacyHeaders: false,
});
app.use('/api/', limiter);

app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

app.use(express.static(path.join(__dirname, 'public')));

// ===========================================
// INPUT VALIDATION
// ===========================================

const validateNEETInput = [
    body('score').isInt({ min: 0, max: 720 }).withMessage('Score must be between 0 and 720'),
    body('category').optional().isIn(['general', 'obc', 'sc', 'st', 'ews', 'pwdGeneral', 'pwdReserved']),
    body('state').optional().isString().isLength({ min: 2, max: 3 }),
    body('year').optional().isIn(['2025', '2024', '2023'])
];

const validateJEEMainInput = [
    body('percentile').isFloat({ min: 0, max: 100 }).withMessage('Percentile must be between 0 and 100'),
    body('category').optional().isIn(['general', 'obc', 'sc', 'st', 'ews', 'pwdGeneral']),
    body('session').optional().isIn(['january', 'april', 'best']),
    body('year').optional().isIn(['2025', '2024', '2023'])
];

const validateJEEAdvancedInput = [
    body('marks').isInt({ min: 0, max: 360 }).withMessage('Marks must be between 0 and 360'),
    body('category').optional().isIn(['general', 'obc', 'sc', 'st', 'ews', 'pwd']),
    body('year').optional().isIn(['2025', '2024'])
];

const validateCUETInput = [
    body('marks').isInt({ min: 0, max: 800 }).withMessage('Marks must be between 0 and 800'),
    body('category').optional().isIn(['general', 'obc', 'sc', 'st', 'ews']),
    body('year').optional().isIn(['2025', '2024'])
];

const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array().map(err => ({ field: err.path, message: err.msg }))
        });
    }
    next();
};

// ===========================================
// API ROUTES
// ===========================================

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: '2.0.0',
        exams: ['NEET UG', 'JEE Main', 'JEE Advanced', 'CUET UG'],
        predictionYear: '2026'
    });
});

// NEET Rank Prediction
app.post('/api/predict/neet', validateNEETInput, handleValidationErrors, (req, res) => {
    try {
        const { score, category = 'general', state = null, year = '2025' } = req.body;
        const result = rankPredictor.predictNEETRank(score, category, state, year);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('NEET prediction error:', error.message);
        res.status(500).json({ success: false, error: error.message || 'Prediction failed' });
    }
});

// JEE Main Rank Prediction
app.post('/api/predict/jee-main', validateJEEMainInput, handleValidationErrors, (req, res) => {
    try {
        const { percentile, category = 'general', session = 'best', year = '2025' } = req.body;
        const result = rankPredictor.predictJEEMainRank(percentile, category, session, year);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('JEE Main prediction error:', error.message);
        res.status(500).json({ success: false, error: error.message || 'Prediction failed' });
    }
});

// JEE Advanced Rank Prediction
app.post('/api/predict/jee-advanced', validateJEEAdvancedInput, handleValidationErrors, (req, res) => {
    try {
        const { marks, category = 'general', year = '2025' } = req.body;
        const result = rankPredictor.predictJEEAdvancedRank(marks, category, year);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('JEE Advanced prediction error:', error.message);
        res.status(500).json({ success: false, error: error.message || 'Prediction failed' });
    }
});

// CUET UG Rank Prediction
app.post('/api/predict/cuet', validateCUETInput, handleValidationErrors, (req, res) => {
    try {
        const { marks, category = 'general', year = '2025' } = req.body;
        const result = rankPredictor.predictCUETRank(marks, category, year);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('CUET prediction error:', error.message);
        res.status(500).json({ success: false, error: error.message || 'Prediction failed' });
    }
});

// Get States List
app.get('/api/states', (req, res) => {
    try {
        const states = rankPredictor.getStates();
        res.json({ success: true, data: states });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to fetch states' });
    }
});

// Get Historical Trends
app.get('/api/trends/:exam', (req, res) => {
    try {
        const exam = req.params.exam;
        const trends = rankPredictor.getHistoricalTrends(exam);
        res.json({ success: true, data: trends });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to fetch trends' });
    }
});

// Get Exam Info
app.get('/api/exam-info/:exam', (req, res) => {
    try {
        const examType = req.params.exam;
        const validExams = ['neet', 'jeeMain', 'jeeAdvanced', 'cuet'];
        if (!validExams.includes(examType)) {
            return res.status(400).json({ success: false, error: 'Invalid exam type' });
        }
        const info = rankPredictor.getExamInfo(examType);
        res.json({ success: true, data: info });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to fetch exam info' });
    }
});

// ===========================================
// ADMIN API ROUTES (Data Updates)
// ===========================================

// Get update status
app.get('/api/admin/update-status', (req, res) => {
    try {
        const status = scheduler.getSchedulerStatus();
        res.json({ success: true, data: status });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to get update status' });
    }
});

// Trigger manual update
app.post('/api/admin/trigger-update', async (req, res) => {
    try {
        // Simple admin key check (in production, use proper auth)
        const adminKey = req.headers['x-admin-key'] || req.body.adminKey;
        if (adminKey !== process.env.ADMIN_KEY && adminKey !== 'rank-predictor-admin-2024') {
            return res.status(403).json({ success: false, error: 'Unauthorized' });
        }

        console.log('[Server] Manual update triggered via API');
        const result = await scheduler.triggerManualUpdate();
        res.json({ success: true, data: result });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message || 'Update failed' });
    }
});

// Get data version info
app.get('/api/data-version', (req, res) => {
    try {
        const updateLog = dataUpdater.loadUpdateLog();
        res.json({
            success: true,
            data: {
                lastUpdate: updateLog.lastUpdate,
                lastSuccess: updateLog.lastSuccess,
                totalUpdates: updateLog.totalUpdates,
                serverTime: new Date().toISOString()
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to get data version' });
    }
});


// Get Statistics
app.get('/api/stats/:exam/:year', (req, res) => {
    try {
        const { exam, year } = req.params;
        let stats;

        if (exam === 'neet') {
            const neetData = require('./data/neet-data.json');
            stats = neetData.years[year];
        } else if (exam === 'jee-main') {
            const jeeData = require('./data/jee-data.json');
            stats = jeeData.jeeMain.years[year];
        } else if (exam === 'jee-advanced') {
            const jeeData = require('./data/jee-data.json');
            stats = jeeData.jeeAdvanced.years[year];
        } else if (exam === 'cuet') {
            const cuetData = require('./data/cuet-data.json');
            stats = cuetData.years[year];
        } else {
            return res.status(400).json({ success: false, error: 'Invalid exam type' });
        }

        if (!stats) {
            return res.status(404).json({ success: false, error: `No data for ${exam} ${year}` });
        }

        res.json({ success: true, data: stats });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to fetch statistics' });
    }
});

// Serve main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ success: false, error: 'Route not found' });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
});

// ===========================================
// START SERVER
// ===========================================

app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🎯 RANK PREDICTOR 2026 - Enhanced Edition               ║
║                                                           ║
║   Server: http://localhost:${PORT}                          ║
║   Admin:  http://localhost:${PORT}/admin.html               ║
║                                                           ║
║   Supported Exams:                                        ║
║   • NEET UG (Medical)                                     ║
║   • JEE Main (Engineering)                                ║
║   • JEE Advanced (IITs)                                   ║
║   • CUET UG (Universities)                                ║
║                                                           ║
║   Features:                                               ║
║   ✓ 2025-2026 Predictions                                 ║
║   ✓ State Quota Support                                   ║
║   ✓ Session Selection (JEE)                               ║
║   ✓ Auto-Update from NTA/JoSAA/MCC (NEW!)                 ║
║   ✓ Category-wise Cutoffs                                 ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
    `);

    // Initialize the auto-update scheduler (only in non-serverless environments)
    // Vercel/serverless doesn't support long-running cron jobs
    if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
        try {
            scheduler.initScheduler();
            console.log('[Server] ✅ Auto-update scheduler initialized');
        } catch (error) {
            console.error('[Server] ❌ Failed to initialize scheduler:', error.message);
        }
    } else {
        console.log('[Server] ℹ️ Running in serverless mode - scheduler disabled');
    }
});

module.exports = app;
