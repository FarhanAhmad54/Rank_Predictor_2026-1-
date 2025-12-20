// NEET Rank Prediction Serverless Function
const path = require('path');

// Load rank predictor
const rankPredictor = require('../utils/rankPredictor');

module.exports = async (req, res) => {
    // Only allow POST
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const { score, category = 'general', state = null, year = '2025' } = req.body;

        // Validate input
        if (score === undefined || score < 0 || score > 720) {
            return res.status(400).json({
                success: false,
                error: 'Score must be between 0 and 720'
            });
        }

        const result = rankPredictor.predictNEETRank(parseInt(score), category, state, year);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('NEET prediction error:', error.message);
        res.status(500).json({ success: false, error: error.message || 'Prediction failed' });
    }
};
