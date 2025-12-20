// States list endpoint
const rankPredictor = require('../utils/rankPredictor');

module.exports = (req, res) => {
    try {
        const states = rankPredictor.getStates();
        res.json({ success: true, data: states });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to fetch states' });
    }
};
