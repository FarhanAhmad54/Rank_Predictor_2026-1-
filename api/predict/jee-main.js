// JEE Main Rank Prediction Serverless Function
const rankPredictor = require('../../utils/rankPredictor');

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const { percentile, category = 'general', session = 'best', year = '2025' } = req.body;

        if (percentile === undefined || percentile < 0 || percentile > 100) {
            return res.status(400).json({
                success: false,
                error: 'Percentile must be between 0 and 100'
            });
        }

        const result = rankPredictor.predictJEEMainRank(parseFloat(percentile), category, session, year);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('JEE Main prediction error:', error.message);
        res.status(500).json({ success: false, error: error.message || 'Prediction failed' });
    }
};
