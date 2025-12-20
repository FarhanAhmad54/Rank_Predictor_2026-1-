const neetData = require('../data/neet-data.json');
const jeeData = require('../data/jee-data.json');
const cuetData = require('../data/cuet-data.json');
const collegesData = require('../data/colleges-data.json');

/**
 * Enhanced Rank Predictor for 2026
 * Predicts ranks for NEET UG, JEE Main, JEE Advanced, and CUET UG
 * with state quota, session support, and comprehensive college matching
 */

class RankPredictor {

    constructor() {
        this.defaultYear = '2025';
    }

    // ===========================================
    // NEET UG PREDICTION
    // ===========================================

    /**
     * Predict NEET rank based on score
     * @param {number} score - Expected score (0-720)
     * @param {string} category - Category (general, obc, sc, st, ews)
     * @param {string} state - State code for state quota
     * @param {string} year - Year for data (default 2025)
     * @returns {object} Prediction result
     */
    predictNEETRank(score, category = 'general', state = null, year = '2025') {
        const yearData = neetData.years[year];
        if (!yearData) {
            throw new Error(`Data not available for year ${year}`);
        }

        if (score < 0 || score > 720) {
            throw new Error('Score must be between 0 and 720');
        }

        const scoreToRank = yearData.scoreToRank;

        // Find interpolation bounds
        let lowerBound = null;
        let upperBound = null;

        for (let i = 0; i < scoreToRank.length; i++) {
            if (scoreToRank[i].score === score) {
                return this.formatNEETResult(score, scoreToRank[i].rank, scoreToRank[i].percentile, yearData, category, state);
            }
            if (scoreToRank[i].score > score) {
                upperBound = scoreToRank[i];
            } else {
                lowerBound = scoreToRank[i];
                break;
            }
        }

        // Linear interpolation
        let predictedRank, predictedPercentile;

        if (!lowerBound && upperBound) {
            predictedRank = 1;
            predictedPercentile = 99.99;
        } else if (lowerBound && !upperBound) {
            predictedRank = yearData.candidatesAppeared;
            predictedPercentile = 0;
        } else {
            const scoreDiff = upperBound.score - lowerBound.score;
            const rankDiff = lowerBound.rank - upperBound.rank;
            const percentileDiff = upperBound.percentile - lowerBound.percentile;

            const ratio = (score - lowerBound.score) / scoreDiff;
            predictedRank = Math.round(lowerBound.rank - (ratio * rankDiff));
            predictedPercentile = lowerBound.percentile + (ratio * percentileDiff);
        }

        return this.formatNEETResult(score, predictedRank, predictedPercentile, yearData, category, state);
    }

    /**
     * Format NEET result with state quota and college matching
     */
    formatNEETResult(score, rank, percentile, yearData, category, state) {
        const cutoff = yearData.cutoffs[category] || yearData.cutoffs.general;
        const isQualified = score >= cutoff.minMarks;

        // Get state quota info
        let stateQuotaInfo = null;
        if (state && yearData.stateQuota && yearData.stateQuota[state]) {
            const stateData = yearData.stateQuota[state];
            const categoryKey = category === 'general' ? 'generalCutoff' : `${category}Cutoff`;
            stateQuotaInfo = {
                state: state,
                stateName: this.getStateName(state),
                seats: stateData.seats,
                cutoff: stateData[categoryKey] || stateData.generalCutoff,
                eligible: score >= (stateData[categoryKey] || stateData.generalCutoff)
            };
        }

        // Get eligible colleges with images
        const eligibleColleges = this.getEligibleNEETColleges(rank, category, state);

        // Calculate confidence range
        const rankLower = Math.max(1, Math.round(rank * 0.94));
        const rankUpper = Math.round(rank * 1.06);

        return {
            exam: 'NEET UG',
            year: '2026 Prediction',
            score: score,
            maxScore: 720,
            predictedRank: rank,
            rankRange: { lower: rankLower, upper: rankUpper },
            percentile: Math.round(percentile * 100) / 100,
            category: category,
            isQualified: isQualified,
            cutoffMarks: cutoff.minMarks,
            totalCandidates: yearData.candidatesAppeared,
            totalRegistrations: yearData.totalRegistrations,
            quotaType: state ? 'State Quota' : 'All India Quota (AIQ)',
            stateQuota: stateQuotaInfo,
            eligibleColleges: eligibleColleges,
            message: isQualified
                ? `Congratulations! Expected rank ~${rank.toLocaleString()} based on 2025 trends`
                : `Score below cutoff (${cutoff.minMarks}) for ${category} category`
        };
    }

    /**
     * Get eligible NEET colleges with images
     */
    getEligibleNEETColleges(rank, category, state) {
        const colleges = collegesData.neetColleges || [];
        const eligible = [];

        for (const college of colleges) {
            const quotaType = state ? (college.cutoff2024[state.toLowerCase()] || college.cutoff2024.aiq) : college.cutoff2024.aiq;
            if (!quotaType) continue;

            const cutoffRank = quotaType[category] || quotaType.general;
            if (!cutoffRank) continue;

            // Check if rank is within 150% of cutoff (gives moderate/low chance)
            if (rank <= cutoffRank * 1.5) {
                let chances = 'Low';
                if (rank <= cutoffRank * 0.9) chances = 'High';
                else if (rank <= cutoffRank * 1.15) chances = 'Moderate';

                eligible.push({
                    id: college.id,
                    name: college.name,
                    location: college.location,
                    image: college.image,
                    type: college.type,
                    seats: college.seats,
                    cutoffRank: cutoffRank,
                    ranking: college.ranking,
                    courses: college.courses,
                    chances: chances
                });
            }
        }

        // Sort by chances and cutoff
        eligible.sort((a, b) => {
            const chanceOrder = { 'High': 0, 'Moderate': 1, 'Low': 2 };
            return chanceOrder[a.chances] - chanceOrder[b.chances] || a.cutoffRank - b.cutoffRank;
        });

        return eligible.slice(0, 8);
    }

    // ===========================================
    // JEE MAIN PREDICTION
    // ===========================================

    /**
     * Predict JEE Main rank based on percentile
     */
    predictJEEMainRank(percentile, category = 'general', session = 'best', year = '2025') {
        const yearData = jeeData.jeeMain.years[year];
        if (!yearData) {
            throw new Error(`Data not available for year ${year}`);
        }

        if (percentile < 0 || percentile > 100) {
            throw new Error('Percentile must be between 0 and 100');
        }

        const percentileToRank = yearData.percentileToRank;

        // Find interpolation bounds
        let lowerBound = null;
        let upperBound = null;

        for (let i = 0; i < percentileToRank.length; i++) {
            if (percentileToRank[i].percentile === percentile) {
                return this.formatJEEMainResult(percentile, percentileToRank[i].rank, percentileToRank[i].approxScore, yearData, category, session);
            }
            if (percentileToRank[i].percentile > percentile) {
                lowerBound = percentileToRank[i];
            } else {
                upperBound = percentileToRank[i];
                break;
            }
        }

        // Interpolate
        let predictedRank, estimatedScore;
        if (!upperBound) {
            const totalCandidates = yearData.candidatesAppeared;
            predictedRank = Math.round(totalCandidates * (100 - percentile) / 100);
            estimatedScore = Math.round(percentile * 2.5);
        } else if (!lowerBound) {
            predictedRank = 1;
            estimatedScore = 300;
        } else {
            const percentileDiff = lowerBound.percentile - upperBound.percentile;
            const rankDiff = upperBound.rank - lowerBound.rank;
            const scoreDiff = lowerBound.approxScore - upperBound.approxScore;
            const ratio = (lowerBound.percentile - percentile) / percentileDiff;
            predictedRank = Math.round(lowerBound.rank + (ratio * rankDiff));
            estimatedScore = Math.round(lowerBound.approxScore - (ratio * scoreDiff));
        }

        return this.formatJEEMainResult(percentile, predictedRank, estimatedScore, yearData, category, session);
    }

    /**
     * Format JEE Main result with NIT eligibility
     */
    formatJEEMainResult(percentile, rank, estimatedScore, yearData, category, session) {
        const cutoff = yearData.cutoffsForAdvanced[category] || yearData.cutoffsForAdvanced.general;
        const isEligibleForAdvanced = percentile >= cutoff.percentile;

        // Get session info
        const sessionInfo = yearData.sessions ? {
            january: yearData.sessions.january,
            april: yearData.sessions.april,
            selectedSession: session
        } : null;

        // Get eligible NITs with images
        const eligibleNITs = this.getEligibleNITs(rank, category);

        const rankLower = Math.max(1, Math.round(rank * 0.94));
        const rankUpper = Math.round(rank * 1.06);

        return {
            exam: 'JEE Main',
            year: '2026 Prediction',
            percentile: percentile,
            estimatedScore: estimatedScore,
            maxScore: 300,
            predictedRank: rank,
            rankRange: { lower: rankLower, upper: rankUpper },
            category: category,
            session: session,
            sessionInfo: sessionInfo,
            isEligibleForAdvanced: isEligibleForAdvanced,
            advancedCutoff: Math.round(cutoff.percentile * 100) / 100,
            totalCandidates: yearData.candidatesAppeared,
            totalRegistrations: yearData.totalRegistrations,
            qualifiedForAdvanced: yearData.qualifiedForAdvanced,
            eligibleColleges: eligibleNITs,
            message: isEligibleForAdvanced
                ? `Eligible for JEE Advanced! Expected rank: ~${rank.toLocaleString()}`
                : `Percentile below JEE Advanced cutoff (${cutoff.percentile.toFixed(2)}%)`
        };
    }

    /**
     * Get eligible NITs with images
     */
    getEligibleNITs(rank, category) {
        const nits = collegesData.nits || [];
        const eligible = [];

        for (const nit of nits) {
            const cseCutoff = nit.cutoff2024?.cse?.[category] || nit.cutoff2024?.cse?.general;
            const eceCutoff = nit.cutoff2024?.ece?.[category] || nit.cutoff2024?.ece?.general;

            if (!cseCutoff && !eceCutoff) continue;

            const bestCutoff = Math.min(cseCutoff || Infinity, eceCutoff || Infinity);

            if (rank <= bestCutoff * 2) {
                let chances = 'Low';
                if (rank <= bestCutoff * 0.85) chances = 'High';
                else if (rank <= bestCutoff * 1.2) chances = 'Moderate';

                eligible.push({
                    id: nit.id,
                    name: nit.name,
                    location: nit.location,
                    image: nit.image,
                    seats: nit.seats,
                    ranking: nit.ranking,
                    courses: nit.courses,
                    cutoffRank: bestCutoff,
                    chances: chances
                });
            }
        }

        eligible.sort((a, b) => {
            const chanceOrder = { 'High': 0, 'Moderate': 1, 'Low': 2 };
            return chanceOrder[a.chances] - chanceOrder[b.chances] || a.cutoffRank - b.cutoffRank;
        });

        return eligible.slice(0, 6);
    }

    // ===========================================
    // JEE ADVANCED PREDICTION
    // ===========================================

    /**
     * Predict JEE Advanced rank
     */
    predictJEEAdvancedRank(marks, category = 'general', year = '2025') {
        const yearData = jeeData.jeeAdvanced.years[year];
        if (!yearData) {
            throw new Error(`Data not available for year ${year}`);
        }

        if (marks < 0 || marks > 360) {
            throw new Error('Marks must be between 0 and 360');
        }

        const marksToRank = yearData.marksToRank;

        // Find interpolation bounds
        let lowerBound = null;
        let upperBound = null;

        for (let i = 0; i < marksToRank.length; i++) {
            if (marksToRank[i].marks === marks) {
                return this.formatJEEAdvancedResult(marks, marksToRank[i].rank, yearData, category);
            }
            if (marksToRank[i].marks > marks) {
                upperBound = marksToRank[i];
            } else {
                lowerBound = marksToRank[i];
                break;
            }
        }

        // Interpolate
        let predictedRank;
        if (!lowerBound && upperBound) {
            predictedRank = 1;
        } else if (lowerBound && !upperBound) {
            predictedRank = yearData.qualified;
        } else {
            const marksDiff = upperBound.marks - lowerBound.marks;
            const rankDiff = lowerBound.rank - upperBound.rank;
            const ratio = (marks - lowerBound.marks) / marksDiff;
            predictedRank = Math.round(lowerBound.rank - (ratio * rankDiff));
        }

        return this.formatJEEAdvancedResult(marks, predictedRank, yearData, category);
    }

    /**
     * Format JEE Advanced result with IIT eligibility
     */
    formatJEEAdvancedResult(marks, rank, yearData, category) {
        const cutoffKey = category === 'general' ? 'crl' : category;
        const cutoff = yearData.cutoffs[cutoffKey] || yearData.cutoffs.crl;
        const isQualified = marks >= cutoff.minAggregate;

        // Get eligible IITs with images
        const eligibleIITs = this.getEligibleIITs(rank, category);

        const rankLower = Math.max(1, Math.round(rank * 0.90));
        const rankUpper = Math.round(rank * 1.10);

        return {
            exam: 'JEE Advanced',
            year: '2026 Prediction',
            marks: marks,
            maxMarks: 360,
            predictedRank: rank,
            rankRange: { lower: rankLower, upper: rankUpper },
            category: category,
            isQualified: isQualified,
            cutoffMarks: cutoff.minAggregate,
            cutoffPercentage: cutoff.aggregatePercent,
            totalCandidates: yearData.candidatesAppeared,
            totalRegistrations: yearData.registrations,
            totalQualified: yearData.qualified,
            totalIITSeats: yearData.totalIITSeats,
            eligibleColleges: eligibleIITs,
            message: isQualified
                ? `Expected AIR: ~${rank.toLocaleString()}. IIT admission possible!`
                : `Marks below cutoff (${cutoff.minAggregate})`
        };
    }

    /**
     * Get eligible IITs with images
     */
    getEligibleIITs(rank, category) {
        const iits = collegesData.iits || [];
        const eligible = [];

        for (const iit of iits) {
            const cseCutoff = iit.cutoff2024?.cse?.[category] || iit.cutoff2024?.cse?.general;
            const eeCutoff = iit.cutoff2024?.ee?.[category] || iit.cutoff2024?.ee?.general;
            const meCutoff = iit.cutoff2024?.me?.[category] || iit.cutoff2024?.me?.general;

            const bestCutoff = Math.min(cseCutoff || Infinity, eeCutoff || Infinity, meCutoff || Infinity);

            if (rank <= bestCutoff * 1.8) {
                let chances = 'Low';
                if (rank <= bestCutoff * 0.8) chances = 'High';
                else if (rank <= bestCutoff * 1.15) chances = 'Moderate';

                // Determine best possible branch
                let possibleBranches = [];
                if (cseCutoff && rank <= cseCutoff * 1.3) possibleBranches.push('CSE');
                if (eeCutoff && rank <= eeCutoff * 1.3) possibleBranches.push('EE');
                if (meCutoff && rank <= meCutoff * 1.3) possibleBranches.push('ME');

                eligible.push({
                    id: iit.id,
                    name: iit.name,
                    location: iit.location,
                    image: iit.image,
                    seats: iit.seats,
                    ranking: iit.ranking,
                    courses: iit.courses,
                    possibleBranches: possibleBranches.length > 0 ? possibleBranches : ['Other branches'],
                    cutoffRank: bestCutoff,
                    chances: chances
                });
            }
        }

        eligible.sort((a, b) => {
            const chanceOrder = { 'High': 0, 'Moderate': 1, 'Low': 2 };
            return chanceOrder[a.chances] - chanceOrder[b.chances] || a.cutoffRank - b.cutoffRank;
        });

        return eligible.slice(0, 8);
    }

    // ===========================================
    // CUET UG PREDICTION
    // ===========================================

    /**
     * Predict CUET UG rank based on marks
     */
    predictCUETRank(marks, category = 'general', year = '2025') {
        const yearData = cuetData.years[year];
        if (!yearData) {
            throw new Error(`Data not available for year ${year}`);
        }

        if (marks < 0 || marks > 800) {
            throw new Error('Marks must be between 0 and 800');
        }

        const marksToRank = yearData.marksToRank;

        // Find interpolation bounds
        let lowerBound = null;
        let upperBound = null;

        for (let i = 0; i < marksToRank.length; i++) {
            if (marksToRank[i].marks === marks) {
                return this.formatCUETResult(marks, marksToRank[i].rank, yearData, category);
            }
            if (marksToRank[i].marks > marks) {
                upperBound = marksToRank[i];
            } else {
                lowerBound = marksToRank[i];
                break;
            }
        }

        // Interpolate
        let predictedRank;
        if (!lowerBound && upperBound) {
            predictedRank = 1;
        } else if (lowerBound && !upperBound) {
            predictedRank = yearData.candidatesAppeared;
        } else {
            const marksDiff = upperBound.marks - lowerBound.marks;
            const rankDiff = lowerBound.rank - upperBound.rank;
            const ratio = (marks - lowerBound.marks) / marksDiff;
            predictedRank = Math.round(lowerBound.rank - (ratio * rankDiff));
        }

        return this.formatCUETResult(marks, predictedRank, yearData, category);
    }

    /**
     * Format CUET result with university matching
     */
    formatCUETResult(marks, rank, yearData, category) {
        const cutoff = yearData.cutoffs[category] || yearData.cutoffs.general;
        const isQualified = marks >= cutoff.minMarks;

        // Get eligible universities with images
        const eligibleUniversities = this.getEligibleCUETUniversities(rank, marks, category);

        const rankLower = Math.max(1, Math.round(rank * 0.93));
        const rankUpper = Math.round(rank * 1.07);

        const percentile = 100 - (rank / yearData.candidatesAppeared * 100);

        return {
            exam: 'CUET UG',
            year: '2026 Prediction',
            marks: marks,
            maxMarks: 800,
            predictedRank: rank,
            rankRange: { lower: rankLower, upper: rankUpper },
            percentile: Math.round(percentile * 100) / 100,
            category: category,
            isQualified: isQualified,
            cutoffMarks: cutoff.minMarks,
            totalCandidates: yearData.candidatesAppeared,
            totalRegistrations: yearData.totalRegistrations,
            totalUniversities: yearData.totalUniversities,
            eligibleColleges: eligibleUniversities,
            message: isQualified
                ? `Expected rank: ~${rank.toLocaleString()}. Good chances at central universities!`
                : `Marks below expected cutoff (${cutoff.minMarks}) for ${category} category`
        };
    }

    /**
     * Get eligible CUET universities with images
     */
    getEligibleCUETUniversities(rank, marks, category) {
        const universities = cuetData.universities || [];
        const eligible = [];

        for (const uni of universities) {
            const cutoffRank = uni.cutoffRank?.[category] || uni.cutoffRank?.general;
            const cutoffMarks = uni.cutoffMarks?.[category] || uni.cutoffMarks?.general;

            if (!cutoffRank && !cutoffMarks) continue;

            const isEligibleByRank = cutoffRank && rank <= cutoffRank * 1.5;
            const isEligibleByMarks = cutoffMarks && marks >= cutoffMarks * 0.85;

            if (isEligibleByRank || isEligibleByMarks) {
                let chances = 'Low';
                if ((cutoffRank && rank <= cutoffRank * 0.8) || (cutoffMarks && marks >= cutoffMarks * 1.02)) {
                    chances = 'High';
                } else if ((cutoffRank && rank <= cutoffRank * 1.1) || (cutoffMarks && marks >= cutoffMarks * 0.95)) {
                    chances = 'Moderate';
                }

                eligible.push({
                    id: uni.id,
                    name: uni.name,
                    location: uni.location,
                    image: uni.image,
                    type: uni.type,
                    courses: uni.courses,
                    cutoffRank: cutoffRank,
                    cutoffMarks: cutoffMarks,
                    chances: chances
                });
            }
        }

        eligible.sort((a, b) => {
            const chanceOrder = { 'High': 0, 'Moderate': 1, 'Low': 2 };
            return chanceOrder[a.chances] - chanceOrder[b.chances] || (a.cutoffRank || 0) - (b.cutoffRank || 0);
        });

        return eligible.slice(0, 8);
    }

    // ===========================================
    // UTILITY METHODS
    // ===========================================

    /**
     * Get state name from code
     */
    getStateName(code) {
        const states = collegesData.states || [];
        const state = states.find(s => s.code === code);
        return state ? state.name : code;
    }

    /**
     * Get list of states
     */
    getStates() {
        return collegesData.states || [];
    }

    /**
     * Get historical trends
     */
    getHistoricalTrends(exam) {
        if (exam === 'neet') {
            return Object.entries(neetData.years).map(([year, data]) => ({
                year,
                registrations: data.totalRegistrations,
                appeared: data.candidatesAppeared,
                qualified: data.qualifiedCandidates,
                cutoff: data.cutoffs.general.minMarks
            }));
        } else if (exam === 'jee') {
            return Object.entries(jeeData.jeeMain.years).map(([year, data]) => ({
                year,
                registrations: data.totalRegistrations,
                appeared: data.candidatesAppeared,
                qualified: data.qualifiedForAdvanced,
                cutoff: data.cutoffsForAdvanced?.general?.percentile
            }));
        } else if (exam === 'cuet') {
            return Object.entries(cuetData.years).map(([year, data]) => ({
                year,
                registrations: data.totalRegistrations,
                appeared: data.candidatesAppeared,
                universities: data.totalUniversities,
                cutoff: data.cutoffs.general.minMarks
            }));
        }
        return [];
    }

    /**
     * Get exam information
     */
    getExamInfo(exam) {
        switch (exam) {
            case 'neet':
                return neetData.examInfo;
            case 'jeeMain':
                return jeeData.jeeMain.examInfo;
            case 'jeeAdvanced':
                return jeeData.jeeAdvanced.examInfo;
            case 'cuet':
                return cuetData.examInfo;
            default:
                throw new Error('Invalid exam type');
        }
    }

    /**
     * Get all colleges for an exam type
     */
    getAllColleges(examType) {
        switch (examType) {
            case 'neet':
                return collegesData.neetColleges || [];
            case 'iit':
                return collegesData.iits || [];
            case 'nit':
                return collegesData.nits || [];
            case 'cuet':
                return cuetData.universities || [];
            default:
                return [];
        }
    }
}

module.exports = new RankPredictor();
