/**
 * Web Scraper Utility
 * Fetches data from official NTA, JoSAA, and MCC websites
 */

const axios = require('axios');
const cheerio = require('cheerio');

// Configure axios with proper headers to avoid blocking
const httpClient = axios.create({
    timeout: 30000,
    headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
    }
});

// Data source URLs
const DATA_SOURCES = {
    NTA: {
        base: 'https://nta.ac.in',
        neet: 'https://neet.nta.nic.in',
        jeeMain: 'https://jeemain.nta.nic.in',
        cuet: 'https://cuet.nta.nic.in'
    },
    JOSAA: {
        base: 'https://josaa.nic.in',
        cutoffs: 'https://josaa.nic.in/webinfo/page/cutoff-data'
    },
    MCC: {
        base: 'https://mcc.nic.in',
        counseling: 'https://mcc.nic.in/UGCounselling'
    }
};

/**
 * Fetch HTML content from URL with retry logic
 */
async function fetchHTML(url, retries = 3) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            console.log(`[Scraper] Fetching: ${url} (attempt ${attempt}/${retries})`);
            const response = await httpClient.get(url);
            return response.data;
        } catch (error) {
            console.error(`[Scraper] Error fetching ${url}:`, error.message);
            if (attempt === retries) {
                throw new Error(`Failed to fetch ${url} after ${retries} attempts: ${error.message}`);
            }
            // Wait before retry (exponential backoff)
            await new Promise(resolve => setTimeout(resolve, attempt * 2000));
        }
    }
}

/**
 * Parse NTA announcement page for latest exam data
 */
async function scrapeNTAAnnouncements() {
    try {
        const html = await fetchHTML(DATA_SOURCES.NTA.base);
        const $ = cheerio.load(html);

        const announcements = [];

        // Look for announcement items (structure may vary)
        $('a[href*="notice"], a[href*="circular"], .announcement, .news-item').each((i, elem) => {
            const title = $(elem).text().trim();
            const link = $(elem).attr('href');
            const date = $(elem).find('.date').text() || new Date().toISOString().split('T')[0];

            if (title && (
                title.toLowerCase().includes('neet') ||
                title.toLowerCase().includes('jee') ||
                title.toLowerCase().includes('cuet') ||
                title.toLowerCase().includes('result') ||
                title.toLowerCase().includes('cutoff')
            )) {
                announcements.push({
                    title,
                    link: link?.startsWith('http') ? link : `${DATA_SOURCES.NTA.base}${link}`,
                    date,
                    source: 'NTA'
                });
            }
        });

        return announcements.slice(0, 20); // Limit to 20 latest
    } catch (error) {
        console.error('[Scraper] Error scraping NTA:', error.message);
        return [];
    }
}

/**
 * Scrape NEET result statistics from NTA
 */
async function scrapeNEETStats(year = new Date().getFullYear()) {
    try {
        // Try to get NEET result page
        const urls = [
            `${DATA_SOURCES.NTA.neet}/WebInfo/Page/`,
            `${DATA_SOURCES.NTA.neet}/`,
        ];

        for (const url of urls) {
            try {
                const html = await fetchHTML(url);
                const $ = cheerio.load(html);

                // Extract statistics from tables or text
                const stats = {
                    year,
                    source: 'NTA_NEET',
                    extractedAt: new Date().toISOString(),
                    data: {}
                };

                // Look for statistics in tables
                $('table').each((i, table) => {
                    const tableText = $(table).text().toLowerCase();
                    if (tableText.includes('registered') || tableText.includes('appeared') || tableText.includes('qualified')) {
                        $(table).find('tr').each((j, row) => {
                            const cells = $(row).find('td, th');
                            if (cells.length >= 2) {
                                const key = $(cells[0]).text().trim().toLowerCase().replace(/\s+/g, '_');
                                const value = $(cells[1]).text().trim();
                                if (key && value) {
                                    stats.data[key] = value;
                                }
                            }
                        });
                    }
                });

                // Look for specific statistics in text
                const bodyText = $('body').text();
                const patterns = {
                    totalRegistered: /(\d[\d,]+)\s*(?:candidates?\s*)?registered/i,
                    totalAppeared: /(\d[\d,]+)\s*(?:candidates?\s*)?appeared/i,
                    totalQualified: /(\d[\d,]+)\s*(?:candidates?\s*)?qualified/i,
                    topperMarks: /(?:topper|highest)\s*(?:marks?|score)\s*[:is]*\s*(\d+)/i
                };

                for (const [key, pattern] of Object.entries(patterns)) {
                    const match = bodyText.match(pattern);
                    if (match) {
                        stats.data[key] = match[1].replace(/,/g, '');
                    }
                }

                if (Object.keys(stats.data).length > 0) {
                    return stats;
                }
            } catch (e) {
                console.log(`[Scraper] Could not fetch from ${url}:`, e.message);
            }
        }

        return null;
    } catch (error) {
        console.error('[Scraper] Error scraping NEET stats:', error.message);
        return null;
    }
}

/**
 * Scrape JEE Main statistics from NTA
 */
async function scrapeJEEMainStats(year = new Date().getFullYear()) {
    try {
        const urls = [
            `${DATA_SOURCES.NTA.jeeMain}/WebInfo/Page/`,
            `${DATA_SOURCES.NTA.jeeMain}/`
        ];

        for (const url of urls) {
            try {
                const html = await fetchHTML(url);
                const $ = cheerio.load(html);

                const stats = {
                    year,
                    source: 'NTA_JEE_MAIN',
                    extractedAt: new Date().toISOString(),
                    data: {}
                };

                // Extract data from tables
                $('table').each((i, table) => {
                    $(table).find('tr').each((j, row) => {
                        const cells = $(row).find('td, th');
                        if (cells.length >= 2) {
                            const key = $(cells[0]).text().trim().toLowerCase().replace(/\s+/g, '_');
                            const value = $(cells[1]).text().trim();
                            if (key && value && !isNaN(value.replace(/,/g, ''))) {
                                stats.data[key] = parseInt(value.replace(/,/g, ''));
                            }
                        }
                    });
                });

                if (Object.keys(stats.data).length > 0) {
                    return stats;
                }
            } catch (e) {
                console.log(`[Scraper] Could not fetch from ${url}:`, e.message);
            }
        }

        return null;
    } catch (error) {
        console.error('[Scraper] Error scraping JEE Main stats:', error.message);
        return null;
    }
}

/**
 * Scrape JoSAA cutoff data
 */
async function scrapeJoSAACutoffs(year = new Date().getFullYear()) {
    try {
        const html = await fetchHTML(DATA_SOURCES.JOSAA.base);
        const $ = cheerio.load(html);

        const cutoffs = {
            year,
            source: 'JOSAA',
            extractedAt: new Date().toISOString(),
            institutes: [],
            lastRound: null
        };

        // Look for cutoff links
        $('a').each((i, elem) => {
            const href = $(elem).attr('href') || '';
            const text = $(elem).text().toLowerCase();

            if (text.includes('cutoff') || text.includes('opening') || text.includes('closing')) {
                cutoffs.institutes.push({
                    title: $(elem).text().trim(),
                    link: href.startsWith('http') ? href : `${DATA_SOURCES.JOSAA.base}${href}`
                });
            }
        });

        return cutoffs;
    } catch (error) {
        console.error('[Scraper] Error scraping JoSAA:', error.message);
        return null;
    }
}

/**
 * Scrape MCC medical counseling data
 */
async function scrapeMCCData(year = new Date().getFullYear()) {
    try {
        const html = await fetchHTML(DATA_SOURCES.MCC.base);
        const $ = cheerio.load(html);

        const mccData = {
            year,
            source: 'MCC',
            extractedAt: new Date().toISOString(),
            notices: [],
            cutoffs: []
        };

        // Look for notices and cutoff links
        $('a').each((i, elem) => {
            const text = $(elem).text().trim();
            const href = $(elem).attr('href') || '';

            if (text && (text.toLowerCase().includes('cutoff') || text.toLowerCase().includes('seat') || text.toLowerCase().includes('allotment'))) {
                mccData.notices.push({
                    title: text,
                    link: href.startsWith('http') ? href : `${DATA_SOURCES.MCC.base}${href}`
                });
            }
        });

        return mccData;
    } catch (error) {
        console.error('[Scraper] Error scraping MCC:', error.message);
        return null;
    }
}

/**
 * Main scraper function - runs all scrapers
 */
async function runAllScrapers() {
    console.log('[Scraper] Starting data scraping from all sources...');
    const startTime = Date.now();

    const results = {
        timestamp: new Date().toISOString(),
        duration: 0,
        sources: {}
    };

    try {
        // Run scrapers in parallel
        const [ntaAnnouncements, neetStats, jeeMainStats, josaaCutoffs, mccData] = await Promise.allSettled([
            scrapeNTAAnnouncements(),
            scrapeNEETStats(),
            scrapeJEEMainStats(),
            scrapeJoSAACutoffs(),
            scrapeMCCData()
        ]);

        results.sources.ntaAnnouncements = {
            status: ntaAnnouncements.status,
            data: ntaAnnouncements.status === 'fulfilled' ? ntaAnnouncements.value : null,
            error: ntaAnnouncements.status === 'rejected' ? ntaAnnouncements.reason.message : null
        };

        results.sources.neetStats = {
            status: neetStats.status,
            data: neetStats.status === 'fulfilled' ? neetStats.value : null,
            error: neetStats.status === 'rejected' ? neetStats.reason.message : null
        };

        results.sources.jeeMainStats = {
            status: jeeMainStats.status,
            data: jeeMainStats.status === 'fulfilled' ? jeeMainStats.value : null,
            error: jeeMainStats.status === 'rejected' ? jeeMainStats.reason.message : null
        };

        results.sources.josaaCutoffs = {
            status: josaaCutoffs.status,
            data: josaaCutoffs.status === 'fulfilled' ? josaaCutoffs.value : null,
            error: josaaCutoffs.status === 'rejected' ? josaaCutoffs.reason.message : null
        };

        results.sources.mccData = {
            status: mccData.status,
            data: mccData.status === 'fulfilled' ? mccData.value : null,
            error: mccData.status === 'rejected' ? mccData.reason.message : null
        };
    } catch (error) {
        console.error('[Scraper] Error running scrapers:', error.message);
        results.error = error.message;
    }

    results.duration = Date.now() - startTime;
    console.log(`[Scraper] Scraping completed in ${results.duration}ms`);

    return results;
}

module.exports = {
    fetchHTML,
    scrapeNTAAnnouncements,
    scrapeNEETStats,
    scrapeJEEMainStats,
    scrapeJoSAACutoffs,
    scrapeMCCData,
    runAllScrapers,
    DATA_SOURCES
};
