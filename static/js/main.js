// Global State
let allReleases = [];
let filteredReleases = [];
let activeCategory = 'all';
let searchQuery = '';
let selectedUpdateId = null;

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const timelineContainer = document.getElementById('timeline-container');
const feedLoading = document.getElementById('feed-loading');
const feedError = document.getElementById('feed-error');
const feedEmpty = document.getElementById('feed-empty');
const errorMessage = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const lastUpdatedText = document.getElementById('last-updated-text');
const cacheBadge = document.getElementById('cache-badge');
const categoryFilters = document.getElementById('category-filters');
const clearFiltersBtn = document.getElementById('clear-filters-btn');

// Composer DOM Elements
const tweetComposerWidget = document.getElementById('tweet-composer-widget');
const composerPlaceholder = document.getElementById('composer-placeholder');
const composerActive = document.getElementById('composer-active');
const composerBadge = document.getElementById('composer-badge');
const composerDate = document.getElementById('composer-date');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCountSpan = document.getElementById('char-count');
const tweetSubmitBtn = document.getElementById('tweet-submit-btn');

// Quick Helpers Buttons
const helperShorten = document.getElementById('helper-shorten');
const helperTags = document.getElementById('helper-tags');
const helperEmoji = document.getElementById('helper-emoji');

// Constants
const GOOGLE_LINK_LENGTH = 23; // Twitter counts any url as 23 characters

/* ==========================================================================
   Initialization and Event Listeners
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases();

    // Refresh button
    refreshBtn.addEventListener('click', () => {
        fetchReleases(true);
    });

    // Retry button (on error)
    retryBtn.addEventListener('click', () => {
        fetchReleases();
    });

    // Clear filters button (on empty search)
    clearFiltersBtn.addEventListener('click', resetFilters);

    // Search events
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        toggleClearSearchButton();
        applyFilters();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        toggleClearSearchButton();
        applyFilters();
        searchInput.focus();
    });

    // Category filter clicks
    categoryFilters.addEventListener('click', (e) => {
        const chip = e.target.closest('.filter-chip');
        if (!chip) return;

        // Toggle active class
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        activeCategory = chip.dataset.category;
        applyFilters();
    });

    // Textarea character count
    tweetTextarea.addEventListener('input', updateCharCount);

    // Helper buttons
    helperShorten.addEventListener('click', handleShorten);
    helperTags.addEventListener('click', handleAddHashtags);
    helperEmoji.addEventListener('click', handleAddEmoji);

    // Tweet Submit button
    tweetSubmitBtn.addEventListener('click', executeTweet);
});

/* ==========================================================================
   Feed Fetching
   ========================================================================== */
async function fetchReleases(force = false) {
    showLoading(true);
    
    // Animate refresh icon
    refreshBtn.classList.add('loading');
    refreshBtn.disabled = true;

    try {
        const url = `/api/releases${force ? '?force=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.status === 'error') {
            throw new Error(data.message || 'Failed to fetch release notes.');
        }

        allReleases = data.releases || [];
        
        // Update last updated text
        if (data.last_updated) {
            const date = new Date(data.last_updated);
            lastUpdatedText.textContent = `Updated: ${date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
        } else {
            lastUpdatedText.textContent = 'Updated recently';
        }

        // Show cache badge
        if (data.cached) {
            cacheBadge.style.display = 'inline-block';
        } else {
            cacheBadge.style.display = 'none';
        }

        // Calculate and update category counts
        updateCategoryCounts();

        // Apply any active filters
        applyFilters();
        
    } catch (error) {
        console.error('Error fetching release notes:', error);
        errorMessage.textContent = error.message || 'Failed to parse RSS feed from Google Cloud.';
        showError(true);
    } finally {
        showLoading(false);
        refreshBtn.classList.remove('loading');
        refreshBtn.disabled = false;
    }
}

/* ==========================================================================
   Filtering & UI Update
   ========================================================================== */
function applyFilters() {
    filteredReleases = [];

    allReleases.forEach(dayGroup => {
        // Filter updates inside the day
        const matchingUpdates = dayGroup.updates.filter(update => {
            // Category check
            const categoryMatch = (activeCategory === 'all' || update.category === activeCategory);
            
            // Search query check
            const searchMatch = !searchQuery || 
                update.text.toLowerCase().includes(searchQuery) ||
                update.category.toLowerCase().includes(searchQuery) ||
                dayGroup.date.toLowerCase().includes(searchQuery);
                
            return categoryMatch && searchMatch;
        });

        if (matchingUpdates.length > 0) {
            // Create a copy of the dayGroup with only matching updates
            filteredReleases.push({
                ...dayGroup,
                updates: matchingUpdates
            });
        }
    });

    renderTimeline();
}

function renderTimeline() {
    // Hide all states first
    timelineContainer.style.display = 'none';
    feedEmpty.style.display = 'none';
    feedError.style.display = 'none';

    if (filteredReleases.length === 0) {
        feedEmpty.style.display = 'block';
        return;
    }

    timelineContainer.innerHTML = '';
    timelineContainer.style.display = 'flex';

    filteredReleases.forEach(day => {
        const dayGroupDiv = document.createElement('div');
        dayGroupDiv.className = 'day-group';

        const dayHeader = document.createElement('div');
        dayHeader.className = 'day-header';
        dayHeader.innerHTML = `
            <div class="day-circle"></div>
            <div class="day-date">${day.date}</div>
        `;
        dayGroupDiv.appendChild(dayHeader);

        day.updates.forEach(update => {
            const card = document.createElement('div');
            card.className = 'release-card';
            card.dataset.id = update.id;
            
            // Mark selected if active
            if (selectedUpdateId === update.id) {
                card.classList.add('selected');
            }

            const badgeClass = `badge-${update.category.toLowerCase().replace(/\s+/g, '-')}`;

            // We generate the HTML inside the card securely
            card.innerHTML = `
                <div class="card-header">
                    <span class="category-badge ${badgeClass}">${update.category}</span>
                    <div class="card-actions-quick">
                        <button class="action-dot-btn select-btn" title="Select for Composer" aria-label="Select update">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width:16px;height:16px;">
                                <polyline points="20 6 9 17 4 12"></polyline>
                            </svg>
                        </button>
                        <button class="action-dot-btn tweet-btn-direct" title="Direct Tweet" aria-label="Tweet this directly">
                            <svg viewBox="0 0 24 24" fill="currentColor" style="width:14px;height:14px;">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                            </svg>
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    ${update.html}
                </div>
                <div class="card-footer">
                    <a href="${day.link}" target="_blank" rel="noopener noreferrer" class="official-link">
                        <span>Official Docs</span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                            <polyline points="15 3 21 3 21 9"></polyline>
                            <line x1="10" y1="14" x2="21" y2="3"></line>
                        </svg>
                    </a>
                </div>
            `;

            // Event handler to select the card
            card.addEventListener('click', (e) => {
                // If they click a link inside the card body, don't trigger selection
                if (e.target.tagName === 'A' || e.target.closest('a')) {
                    return;
                }
                
                // Check if direct tweet clicked
                const directBtn = e.target.closest('.tweet-btn-direct');
                if (directBtn) {
                    e.stopPropagation();
                    selectUpdate(update, day);
                    executeDirectTweet(update, day);
                    return;
                }

                // Default behavior: Select update
                selectUpdate(update, day);
            });

            dayGroupDiv.appendChild(card);
        });

        timelineContainer.appendChild(dayGroupDiv);
    });
}

function updateCategoryCounts() {
    let counts = {
        all: 0,
        Feature: 0,
        Announcement: 0,
        Issue: 0,
        Changed: 0,
        Deprecated: 0
    };

    allReleases.forEach(day => {
        day.updates.forEach(update => {
            counts.all++;
            if (counts.hasOwnProperty(update.category)) {
                counts[update.category]++;
            }
        });
    });

    // Update count labels
    document.getElementById('count-all').textContent = counts.all;
    document.getElementById('count-feature').textContent = counts.Feature;
    document.getElementById('count-announcement').textContent = counts.Announcement;
    document.getElementById('count-issue').textContent = counts.Issue;
    document.getElementById('count-changed').textContent = counts.Changed;
    document.getElementById('count-deprecated').textContent = counts.Deprecated;
}

function resetFilters() {
    searchInput.value = '';
    searchQuery = '';
    activeCategory = 'all';
    
    // Reset filters active classes
    document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
    document.querySelector('.filter-chip[data-category="all"]').classList.add('active');
    
    toggleClearSearchButton();
    applyFilters();
}

function toggleClearSearchButton() {
    if (searchQuery) {
        clearSearchBtn.style.display = 'block';
    } else {
        clearSearchBtn.style.display = 'none';
    }
}

/* ==========================================================================
   State Toggles
   ========================================================================== */
function showLoading(show) {
    feedLoading.style.display = show ? 'flex' : 'none';
}

function showError(show) {
    feedError.style.display = show ? 'block' : 'none';
    if (show) {
        timelineContainer.style.display = 'none';
        feedEmpty.style.display = 'none';
    }
}

/* ==========================================================================
   Twitter Sharing Integration & Composer
   ========================================================================== */
let currentSelectedUpdate = null;
let currentSelectedDay = null;

function selectUpdate(update, day) {
    selectedUpdateId = update.id;
    currentSelectedUpdate = update;
    currentSelectedDay = day;

    // Visual selection change on timeline
    document.querySelectorAll('.release-card').forEach(card => {
        if (card.dataset.id === update.id) {
            card.classList.add('selected');
            const selectBtn = card.querySelector('.select-btn');
            if (selectBtn) selectBtn.classList.add('selected');
        } else {
            card.classList.remove('selected');
            const selectBtn = card.querySelector('.select-btn');
            if (selectBtn) selectBtn.classList.remove('selected');
        }
    });

    // Activate Composer Widget
    composerPlaceholder.style.display = 'none';
    composerActive.style.display = 'block';
    tweetComposerWidget.classList.add('active');

    // Update Composer details
    composerBadge.textContent = update.category;
    composerBadge.className = `selected-badge badge-${update.category.toLowerCase().replace(/\s+/g, '-')}`;
    composerDate.textContent = day.date;

    // Set draft text
    const emojiMap = {
        'Feature': '⚡',
        'Announcement': '📢',
        'Issue': '⚠️',
        'Changed': '🔄',
        'Deprecated': '🛑',
        'General': '📌'
    };
    const emoji = emojiMap[update.category] || '📢';
    const draftText = `${emoji} BigQuery Update (${day.date}): [${update.category}]\n\n${update.text}\n\nRead more: ${day.link}`;
    
    tweetTextarea.value = draftText;
    updateCharCount();
    
    // Smooth scroll composer into view on mobile
    if (window.innerWidth <= 1024) {
        tweetComposerWidget.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

function updateCharCount() {
    const text = tweetTextarea.value;
    
    // Calculate character count accounting for Twitter wrapping URL link to 23 characters
    const textLength = text.length;
    let urlLengthCorrection = 0;
    
    // Regex to find URLs in text
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const urls = text.match(urlRegex) || [];
    
    let charsWithoutUrls = textLength;
    urls.forEach(url => {
        charsWithoutUrls -= url.length;
    });
    
    const virtualLength = charsWithoutUrls + (urls.length * GOOGLE_LINK_LENGTH);
    
    charCountSpan.textContent = virtualLength;

    // Manage color warnings
    charCountSpan.className = '';
    if (virtualLength > 280) {
        charCountSpan.classList.add('danger');
        tweetSubmitBtn.disabled = true;
    } else {
        tweetSubmitBtn.disabled = false;
        if (virtualLength >= 240) {
            charCountSpan.classList.add('warning');
        }
    }
}

/* Helper Action: Shorten Content */
function handleShorten() {
    if (!currentSelectedUpdate) return;
    
    const dateStr = currentSelectedDay.date;
    const category = currentSelectedUpdate.category;
    const descText = currentSelectedUpdate.text;
    const link = currentSelectedDay.link;

    const emojiMap = {
        'Feature': '⚡',
        'Announcement': '📢',
        'Issue': '⚠️',
        'Changed': '🔄',
        'Deprecated': '🛑',
        'General': '📌'
    };
    const emoji = emojiMap[category] || '📢';

    // Calculate fixed formatting character budget
    const prefix = `${emoji} BigQuery (${dateStr}) [${category}]: `;
    const suffix = `\n\nDocs: ${link}`;
    
    // Total character limit is 280
    // Suffix uses a URL, which counts as 23 characters
    const prefixLength = prefix.length;
    const suffixLength = (suffix.length - link.length) + GOOGLE_LINK_LENGTH;
    const availableLength = 280 - prefixLength - suffixLength;

    let shortenedDesc = descText;
    if (descText.length > availableLength) {
        // Cut at available length minus length of ellipses
        shortenedDesc = descText.substring(0, availableLength - 3).trim() + "...";
    }

    tweetTextarea.value = `${prefix}${shortenedDesc}${suffix}`;
    updateCharCount();
}

/* Helper Action: Add Hashtags */
function handleAddHashtags() {
    let text = tweetTextarea.value;
    const tags = " #BigQuery #GoogleCloud #DataAnalytics";
    
    // Check if hashtags are already there
    if (text.includes("#BigQuery")) return;
    
    // Find if there's a link at the end, insert before the link, or append
    const urlRegex = /(https?:\/\/[^\s]+)$/;
    const matches = text.match(urlRegex);
    
    if (matches) {
        const link = matches[0];
        const beforeLink = text.substring(0, text.length - link.length).trim();
        tweetTextarea.value = `${beforeLink}${tags}\n\n${link}`;
    } else {
        tweetTextarea.value = `${text.trim()}${tags}`;
    }
    
    updateCharCount();
}

/* Helper Action: Add Emoji highlights */
function handleAddEmoji() {
    let text = tweetTextarea.value;
    
    // Add visual emoji bullets to the description if they are missing
    if (text.includes("✨") || text.includes("🚀") || text.includes("💡")) return;
    
    const emojiHighlights = " ✨🚀";
    // Place them after category heading, e.g. "]:" or "Update (Date):"
    let index = text.indexOf("]:");
    if (index !== -1) {
        text = text.substring(0, index + 2) + emojiHighlights + text.substring(index + 2);
    } else {
        text = "💡 " + text;
    }
    
    tweetTextarea.value = text;
    updateCharCount();
}

/* Direct Twitter share without composer drawer */
function executeDirectTweet(update, day) {
    const emojiMap = {
        'Feature': '⚡',
        'Announcement': '📢',
        'Issue': '⚠️',
        'Changed': '🔄',
        'Deprecated': '🛑',
        'General': '📌'
    };
    const emoji = emojiMap[update.category] || '📢';
    
    // Build a text that fits 280
    const prefix = `${emoji} BigQuery (${day.date}) [${update.category}]: `;
    const suffix = `\n\nDocs: ${day.link}`;
    
    const prefixLength = prefix.length;
    const suffixLength = (suffix.length - day.link.length) + GOOGLE_LINK_LENGTH;
    const availableLength = 280 - prefixLength - suffixLength;
    
    let desc = update.text;
    if (desc.length > availableLength) {
        desc = desc.substring(0, availableLength - 3).trim() + "...";
    }
    
    const tweetText = `${prefix}${desc}${suffix}`;
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
}

/* Launch share flow using the Composer state text */
function executeTweet() {
    const text = tweetTextarea.value;
    if (!text.trim()) return;
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
}
