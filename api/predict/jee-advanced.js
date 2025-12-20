// JEE Advanced Rank Prediction Serverless Function
const rankPredictor = require('../../utils/rankPredictor');

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const { marks, category = 'general', year = '2025' } = req.body;

        if (marks === undefined || marks < 0 || marks > 360) {
            return res.status(400).json({
                success: false,
                error: 'Marks must be between 0 and 360'
            });
        }

        const result = rankPredictor.predictJEEAdvancedRank(parseInt(marks), category, year);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('JEE Advanced prediction error:', error.message);
        res.status(500).json({ success: false, error: error.message || 'Prediction failed' });
    }
};
