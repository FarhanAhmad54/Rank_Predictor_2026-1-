/**
 * Rank Predictor 2026 - Enhanced Edition
 * Handles UI interactions, API calls, and animations for NEET, JEE, CUET
 */

// ===========================================
// DOM ELEMENTS
// ===========================================

const elements = {
    navbar: document.querySelector('.navbar'),
    mobileMenuBtn: document.querySelector('.mobile-menu-btn'),
    navLinks: document.querySelector('.nav-links'),
    navLinkItems: document.querySelectorAll('.nav-link'),

    modal: document.getElementById('predictionModal'),
    modalClose: document.querySelector('.modal-close'),
    modalOverlay: document.querySelector('.modal-overlay'),
    modalIcon: document.getElementById('modalIcon'),
    modalTitle: document.getElementById('modalTitle'),
    modalSubtitle: document.getElementById('modalSubtitle'),

    predictionForm: document.getElementById('predictionForm'),
    scoreInput: document.getElementById('scoreInput'),
    scoreSlider: document.getElementById('scoreSlider'),
    categorySelect: document.getElementById('categorySelect'),
    stateSelect: document.getElementById('stateSelect'),
    sessionSelect: document.getElementById('sessionSelect'),
    stateGroup: document.getElementById('stateGroup'),
    sessionGroup: document.getElementById('sessionGroup'),
    inputLabel: document.getElementById('inputLabel'),
    inputHint: document.getElementById('inputHint'),
    sliderMax: document.getElementById('sliderMax'),

    resultsSection: document.getElementById('resultsSection'),
    predictedRank: document.getElementById('predictedRank'),
    rankRange: document.getElementById('rankRange'),
    percentileValue: document.getElementById('percentileValue'),
    scoreValue: document.getElementById('scoreValue'),
    totalCandidates: document.getElementById('totalCandidates'),
    qualificationStatus: document.getElementById('qualificationStatus'),
    statusTitle: document.getElementById('statusTitle'),
    statusMessage: document.getElementById('statusMessage'),
    resultIcon: document.getElementById('resultIcon'),

    tryAgainBtn: document.getElementById('tryAgainBtn'),

    statsTabs: document.querySelectorAll('.stats-tab'),
    statsPanels: document.querySelectorAll('.stats-panel'),
    examCards: document.querySelectorAll('.select-exam-btn'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    heroStatNumbers: document.querySelectorAll('.stat-number[data-count]'),


};

// ===========================================
// STATE
// ===========================================

let state = {
    currentExam: null,
    isLoading: false,
    cuetData: null,
    examConfigs: {
        'neet': {
            icon: '🏥',
            title: 'NEET UG 2026 Predictor',
            subtitle: 'Enter your expected score for rank prediction',
            inputLabel: 'Expected Score',
            inputHint: '(0-720)',
            maxScore: 720,
            placeholder: 'Enter your score',
            endpoint: '/api/predict/neet',
            inputType: 'score',
            showState: true,
            showSession: false
        },
        'jee-main': {
            icon: '⚙️',
            title: 'JEE Main 2026 Predictor',
            subtitle: 'Enter your expected percentile for rank prediction',
            inputLabel: 'Expected Percentile',
            inputHint: '(0-100)',
            maxScore: 100,
            placeholder: 'Enter your percentile',
            endpoint: '/api/predict/jee-main',
            inputType: 'percentile',
            showState: false,
            showSession: true
        },
        'jee-advanced': {
            icon: '🚀',
            title: 'JEE Advanced 2026 Predictor',
            subtitle: 'Enter your expected marks for rank prediction',
            inputLabel: 'Expected Marks',
            inputHint: '(0-360)',
            maxScore: 360,
            placeholder: 'Enter your marks',
            endpoint: '/api/predict/jee-advanced',
            inputType: 'marks',
            showState: false,
            showSession: false
        },
        'cuet': {
            icon: '📚',
            title: 'CUET UG 2026 Predictor',
            subtitle: 'Enter your expected marks for rank prediction',
            inputLabel: 'Expected Marks',
            inputHint: '(0-800)',
            maxScore: 800,
            placeholder: 'Enter your marks',
            endpoint: '/api/predict/cuet',
            inputType: 'marks',
            showState: false,
            showSession: false
        }
    }
};

// ===========================================
// UTILITY FUNCTIONS
// ===========================================

function formatNumber(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function animateNumber(element, target, duration = 2000) {
    const start = 0;
    const startTime = performance.now();

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const current = Math.floor(start + (target - start) * easeOut);
        element.textContent = formatNumber(current);

        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            element.textContent = formatNumber(target);
        }
    }

    requestAnimationFrame(update);
}

function showLoading() {
    state.isLoading = true;
    elements.loadingOverlay.classList.remove('hidden');
}

function hideLoading() {
    state.isLoading = false;
    elements.loadingOverlay.classList.add('hidden');
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${type === 'error' ? '❌' : type === 'success' ? '✅' : 'ℹ️'}</span>
        <span class="toast-message">${message}</span>
    `;

    if (!document.getElementById('toast-styles')) {
        const styles = document.createElement('style');
        styles.id = 'toast-styles';
        styles.textContent = `
            .toast { position: fixed; bottom: 30px; right: 30px; padding: 16px 24px; background: rgba(30, 30, 50, 0.95); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; display: flex; align-items: center; gap: 12px; color: white; font-weight: 500; z-index: 4000; animation: slideInRight 0.3s ease-out, fadeOut 0.3s ease-out 3s forwards; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3); }
            .toast-error { border-color: rgba(239, 68, 68, 0.5); }
            .toast-success { border-color: rgba(16, 185, 129, 0.5); }
            @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
            @keyframes fadeOut { to { opacity: 0; transform: translateX(100%); } }
        `;
        document.head.appendChild(styles);
    }

    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

// ===========================================
// NAVIGATION
// ===========================================

function handleScroll() {
    if (window.scrollY > 50) {
        elements.navbar.classList.add('scrolled');
    } else {
        elements.navbar.classList.remove('scrolled');
    }
}

function toggleMobileMenu() {
    elements.navLinks.classList.toggle('active');
    elements.mobileMenuBtn.classList.toggle('active');
}

// ===========================================
// MODAL
// ===========================================

function openModal(exam) {
    state.currentExam = exam;
    const config = state.examConfigs[exam];

    elements.modalIcon.textContent = config.icon;
    elements.modalTitle.textContent = config.title;
    elements.modalSubtitle.textContent = config.subtitle;
    elements.inputLabel.textContent = config.inputLabel;
    elements.inputHint.textContent = config.inputHint;
    elements.scoreInput.max = config.maxScore;
    elements.scoreInput.placeholder = config.placeholder;
    elements.scoreSlider.max = config.maxScore;
    elements.sliderMax.textContent = config.maxScore;

    // Show/hide state and session selectors based on exam
    if (elements.stateGroup) {
        elements.stateGroup.classList.toggle('hidden', !config.showState);
    }
    if (elements.sessionGroup) {
        elements.sessionGroup.classList.toggle('hidden', !config.showSession);
    }

    // Reset form
    elements.scoreInput.value = '';
    elements.scoreSlider.value = Math.floor(config.maxScore * 0.7);
    elements.categorySelect.value = 'general';
    if (elements.stateSelect) elements.stateSelect.value = '';
    if (elements.sessionSelect) elements.sessionSelect.value = 'best';

    // Hide results
    elements.resultsSection.classList.add('hidden');
    elements.predictionForm.style.display = 'flex';

    elements.modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    setTimeout(() => elements.scoreInput.focus(), 300);
}

function closeModal() {
    elements.modal.classList.remove('active');
    document.body.style.overflow = '';
    state.currentExam = null;
}

// ===========================================
// FORM HANDLING
// ===========================================

function syncSliderWithInput() {
    elements.scoreInput.value = elements.scoreSlider.value;
}

function syncInputWithSlider() {
    const value = parseInt(elements.scoreInput.value) || 0;
    const max = parseInt(elements.scoreInput.max);
    elements.scoreSlider.value = Math.min(value, max);
}

async function handleFormSubmit(e) {
    e.preventDefault();

    const config = state.examConfigs[state.currentExam];
    const value = parseFloat(elements.scoreInput.value);
    const category = elements.categorySelect.value;
    const stateVal = elements.stateSelect ? elements.stateSelect.value : null;
    const session = elements.sessionSelect ? elements.sessionSelect.value : 'best';

    if (isNaN(value) || value < 0 || value > config.maxScore) {
        showToast(`Please enter a valid ${config.inputType} between 0 and ${config.maxScore}`, 'error');
        return;
    }

    const submitBtn = elements.predictionForm.querySelector('button[type="submit"]');
    submitBtn.classList.add('loading');

    try {
        let body = { category };

        if (config.inputType === 'score') {
            body.score = Math.round(value);
        } else if (config.inputType === 'percentile') {
            body.percentile = value;
        } else {
            body.marks = Math.round(value);
        }

        if (config.showState && stateVal) {
            body.state = stateVal;
        }

        if (config.showSession) {
            body.session = session;
        }

        const response = await fetch(config.endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        const result = await response.json();

        if (result.success) {
            displayResults(result.data);
        } else {
            throw new Error(result.error || 'Prediction failed');
        }
    } catch (error) {
        console.error('Prediction error:', error);
        showToast(error.message || 'Something went wrong. Please try again.', 'error');
    } finally {
        submitBtn.classList.remove('loading');
    }
}

function displayResults(data) {
    elements.predictionForm.style.display = 'none';
    elements.resultsSection.classList.remove('hidden');

    elements.predictedRank.textContent = formatNumber(data.predictedRank);
    elements.rankRange.textContent = `Range: ${formatNumber(data.rankRange.lower)} to ${formatNumber(data.rankRange.upper)}`;

    // Handle different exam types
    if (data.exam === 'NEET UG') {
        elements.percentileValue.textContent = data.percentile.toFixed(2) + '%';
        elements.scoreValue.textContent = `${data.score}/${data.maxScore}`;
    } else if (data.exam === 'JEE Main') {
        elements.percentileValue.textContent = data.percentile + '%';
        elements.scoreValue.textContent = `~${data.estimatedScore}/${data.maxScore}`;
    } else if (data.exam === 'JEE Advanced') {
        elements.percentileValue.textContent = '-';
        elements.scoreValue.textContent = `${data.marks}/${data.maxMarks}`;
    } else if (data.exam === 'CUET UG') {
        elements.percentileValue.textContent = data.percentile.toFixed(2) + '%';
        elements.scoreValue.textContent = `${data.marks}/${data.maxMarks}`;
    }

    elements.totalCandidates.textContent = formatNumber(data.totalCandidates);

    // Qualification status
    const isQualified = data.isQualified || data.isEligibleForAdvanced;
    elements.qualificationStatus.className = `qualification-status ${isQualified ? '' : 'not-qualified'}`;
    elements.qualificationStatus.querySelector('.status-icon').textContent = isQualified ? '✅' : '⚠️';
    elements.statusTitle.textContent = isQualified ? 'Qualified!' : 'Below Cutoff';
    elements.statusMessage.textContent = data.message;
    elements.resultIcon.textContent = isQualified ? '🎉' : '📊';


}



function tryAgain() {
    elements.resultsSection.classList.add('hidden');
    elements.predictionForm.style.display = 'flex';
    elements.scoreInput.value = '';
    elements.scoreInput.focus();
}

// ===========================================
// STATISTICS TABS
// ===========================================

function switchStatsTab(tabId) {
    elements.statsTabs.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabId);
    });
    elements.statsPanels.forEach(panel => {
        panel.classList.toggle('active', panel.id === tabId);
    });
}

// ===========================================
// ANIMATIONS
// ===========================================

function initHeroStats() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const element = entry.target;
                const target = parseInt(element.dataset.count);
                animateNumber(element, target);
                observer.unobserve(element);
            }
        });
    }, { threshold: 0.5 });

    elements.heroStatNumbers.forEach(stat => observer.observe(stat));
}

function initScrollAnimations() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('animate-in');
            }
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.exam-card, .stat-card, .feature-item').forEach(el => observer.observe(el));
}

// ===========================================
// EVENT LISTENERS
// ===========================================

function initEventListeners() {
    window.addEventListener('scroll', handleScroll);
    elements.mobileMenuBtn?.addEventListener('click', toggleMobileMenu);

    elements.navLinkItems.forEach(link => {
        link.addEventListener('click', () => elements.navLinks.classList.remove('active'));
    });

    elements.examCards.forEach(card => {
        card.addEventListener('click', () => openModal(card.dataset.exam));
    });

    elements.modalClose?.addEventListener('click', closeModal);
    elements.modalOverlay?.addEventListener('click', closeModal);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && elements.modal.classList.contains('active')) closeModal();
    });

    elements.scoreSlider?.addEventListener('input', syncSliderWithInput);
    elements.scoreInput?.addEventListener('input', syncInputWithSlider);
    elements.predictionForm?.addEventListener('submit', handleFormSubmit);
    elements.tryAgainBtn?.addEventListener('click', tryAgain);

    elements.statsTabs.forEach(tab => {
        tab.addEventListener('click', () => switchStatsTab(tab.dataset.tab));
    });

    document.querySelectorAll('.footer-column a[data-exam]').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            openModal(link.dataset.exam);
        });
    });

    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', (e) => {
            const href = anchor.getAttribute('href');
            if (href && href !== '#') {
                e.preventDefault();
                const target = document.querySelector(href);
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    });
}

// ===========================================
// INITIALIZATION
// ===========================================



// ===========================================
// INITIALIZATION
// ===========================================

function init() {
    window.addEventListener('load', () => elements.loadingOverlay?.classList.add('hidden'));

    initEventListeners();
    initHeroStats();
    initScrollAnimations();
    handleScroll();

    const style = document.createElement('style');
    style.textContent = `
        .exam-card, .stat-card, .feature-item { opacity: 0; transform: translateY(20px); transition: opacity 0.6s ease, transform 0.6s ease; }
        .exam-card.animate-in, .stat-card.animate-in, .feature-item.animate-in { opacity: 1; transform: translateY(0); }
        .exam-card:nth-child(1) { transition-delay: 0.1s; }
        .exam-card:nth-child(2) { transition-delay: 0.2s; }
        .exam-card:nth-child(3) { transition-delay: 0.3s; }
        .exam-card:nth-child(4) { transition-delay: 0.4s; }
        .college-card { animation: fadeInUp 0.5s ease forwards; }
        @keyframes fadeInUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
    `;
    document.head.appendChild(style);

    console.log('🎯 Rank Predictor 2026 initialized successfully!');
}

document.addEventListener('DOMContentLoaded', init);
