/* =====================================================================
   免费PDF文献搜索 - 聚合搜索引擎
   数据源: Semantic Scholar, arXiv, PubMed, OpenAlex, CrossRef
   所有 API 免费使用，无需注册
   ===================================================================== */

// ===== DOM References =====
const form = document.getElementById('searchForm');
const input = document.getElementById('searchInput');
const clearBtn = document.getElementById('clearBtn');
const searchBtn = document.getElementById('searchBtn');
const statusBar = document.getElementById('status');
const resultsSection = document.getElementById('results');
const resultsList = document.getElementById('resultsList');
const resultCountSpan = document.getElementById('resultCount');
const noResults = document.getElementById('noResults');
const pdfOnlyCheckbox = document.getElementById('pdfOnlyCheckbox');

// Progress bar elements
const progressBar = document.createElement('div');
progressBar.className = 'progress-bar hidden';
progressBar.innerHTML = `
    <div class="progress-track">
        <div class="progress-fill" id="progressFill"></div>
    </div>
    <div class="progress-info">
        <span class="progress-label" id="progressLabel">
            <span class="spinner-mini"></span>
            正在搜索...
        </span>
        <span class="progress-count" id="progressCount"></span>
    </div>
`;
// Insert after search section
const searchSection = document.querySelector('.search-section');
searchSection.parentNode.insertBefore(progressBar, searchSection.nextSibling);

const progressFill = document.getElementById('progressFill');
const progressLabel = document.getElementById('progressLabel');
const progressCount = document.getElementById('progressCount');

// ===== State =====
let lastResults = []; // Keep last search results for PDF-only re-filtering

// ===== Source Toggles =====
const sourceToggles = document.querySelectorAll('.source-toggle');
const hintBtns = document.querySelectorAll('.hint-btn');

let enabledSources = new Set(['semantic', 'arxiv', 'pubmed', 'openalex', 'crossref']);

sourceToggles.forEach(toggle => {
    toggle.addEventListener('click', function (e) {
        // Prevent triggering when clicking the label would toggle checkbox
        const checkbox = this.querySelector('input[type="checkbox"]');
        checkbox.checked = !checkbox.checked;
        this.classList.toggle('active');

        const source = this.dataset.source;
        if (checkbox.checked) {
            enabledSources.add(source);
        } else {
            enabledSources.delete(source);
        }
        // Don't re-search - user can search again manually
    });
});

// ===== Clear Input =====
input.addEventListener('input', () => {
    clearBtn.classList.toggle('visible', input.value.length > 0);
});

clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.remove('visible');
    input.focus();
});

// ===== PDF Only Filter =====
pdfOnlyCheckbox.addEventListener('change', () => {
    if (lastResults.length === 0) return;

    const pdfOnly = pdfOnlyCheckbox.checked;
    const filtered = pdfOnly
        ? lastResults.filter(item => !!item.pdfUrl)
        : lastResults;

    // Re-render while preserving sort order
    const sourceOrder = ['semantic', 'arxiv', 'pubmed', 'openalex', 'crossref'];
    filtered.sort((a, b) => {
        const yearA = a.year || 0;
        const yearB = b.year || 0;
        if (yearB !== yearA) return yearB - yearA;
        return sourceOrder.indexOf(a.source) - sourceOrder.indexOf(b.source);
    });

    renderResults(filtered);

    // Update the PDF toggle label visual
    if (pdfOnly) {
        pdfOnlyCheckbox.closest('.source-toggle').style.borderColor = '#4caf50';
        pdfOnlyCheckbox.closest('.source-toggle').style.background = '#e8f5e9';
        pdfOnlyCheckbox.closest('.source-toggle').style.color = '#2e7d32';
    } else {
        pdfOnlyCheckbox.closest('.source-toggle').style.borderColor = '#4caf50';
        pdfOnlyCheckbox.closest('.source-toggle').style.background = '';
        pdfOnlyCheckbox.closest('.source-toggle').style.color = '#4caf50';
    }
});

// ===== Hint Buttons =====
hintBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        input.value = btn.dataset.hint;
        clearBtn.classList.add('visible');
        form.dispatchEvent(new Event('submit'));
    });
});

// ===== Status Helpers =====
function showStatus(message, type = 'info') {
    statusBar.className = 'status';
    statusBar.classList.add(type);
    statusBar.textContent = message;
    statusBar.classList.remove('hidden');
}

function hideStatus() {
    statusBar.classList.add('hidden');
}

// ===== Progress Bar =====
function showProgress(totalSources) {
    progressBar.classList.remove('hidden');
    progressFill.style.width = '0%';
    searchBtn.disabled = true;
    updateProgress(0, totalSources, '正在搜索...');
}

function updateProgress(done, total, label) {
    const pct = total > 0 ? (done / total) * 100 : 0;
    progressFill.style.width = Math.min(pct, 100) + '%';
    progressCount.textContent = `${done} / ${total}`;
    if (label) {
        const spinner = progressLabel.querySelector('.spinner-mini');
        if (done >= total) {
            spinner.style.display = 'none';
            progressLabel.innerHTML = '✅ 搜索完成';
        } else {
            progressLabel.innerHTML = `<span class="spinner-mini"></span> ${label}`;
        }
    }
}

function markProgressDone() {
    updateProgress(1, 1, '');
    progressFill.style.width = '100%';
    progressCount.textContent = '✅';
}

function hideProgress() {
    progressBar.classList.add('hidden');
    searchBtn.disabled = false;
}

// ===== Render Helpers =====
function getSourceDisplay(source) {
    const map = {
        semantic: 'Semantic Scholar',
        arxiv: 'arXiv',
        pubmed: 'PubMed',
        openalex: 'OpenAlex',
        crossref: 'CrossRef'
    };
    return map[source] || source;
}

function getSourceCSS(source) {
    const map = {
        semantic: 'source-semantic',
        arxiv: 'source-arxiv',
        pubmed: 'source-pubmed',
        openalex: 'source-openalex',
        crossref: 'source-crossref'
    };
    return map[source] || '';
}

/**
 * Render a single result card.
 * Expects: { title, authors, year, abstract, pdfUrl, sourceUrl, source, doi }
 */
function renderCard(item) {
    const card = document.createElement('div');
    card.className = `result-card ${getSourceCSS(item.source)}`;

    const authors = item.authors || '作者未知';
    const year = item.year || '';
    const abstract = item.abstract || '';
    const hasAbstract = abstract.length > 0;
    const hasPdf = !!item.pdfUrl;

    // Left content
    const contentDiv = document.createElement('div');
    contentDiv.className = 'result-card-content';

    const sourceEl = document.createElement('span');
    sourceEl.className = 'result-card-source';
    sourceEl.textContent = getSourceDisplay(item.source);

    const titleEl = document.createElement('h3');
    titleEl.className = 'result-card-title';
    titleEl.textContent = item.title || '无标题';

    const authorsEl = document.createElement('div');
    authorsEl.className = 'result-card-authors';
    authorsEl.textContent = authors;

    const metaEl = document.createElement('div');
    metaEl.className = 'result-card-meta';
    if (year) {
        const yearSpan = document.createElement('span');
        yearSpan.className = 'result-card-year';
        yearSpan.textContent = year;
        metaEl.appendChild(yearSpan);
    }
    if (item.doi) {
        const doiSpan = document.createElement('span');
        doiSpan.textContent = `DOI: ${item.doi}`;
        metaEl.appendChild(doiSpan);
    }

    contentDiv.appendChild(sourceEl);
    contentDiv.appendChild(titleEl);
    contentDiv.appendChild(authorsEl);
    contentDiv.appendChild(metaEl);

    // Abstract
    if (hasAbstract) {
        const abstractEl = document.createElement('div');
        abstractEl.className = 'result-card-abstract';
        abstractEl.textContent = abstract;

        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'result-card-abstract-toggle';
        toggleBtn.textContent = '显示摘要';
        let expanded = false;
        toggleBtn.addEventListener('click', () => {
            expanded = !expanded;
            if (expanded) {
                abstractEl.style.webkitLineClamp = 'unset';
                abstractEl.style.display = 'block';
                toggleBtn.textContent = '收起摘要';
            } else {
                abstractEl.style.webkitLineClamp = '2';
                abstractEl.style.display = '-webkit-box';
                toggleBtn.textContent = '显示摘要';
            }
        });

        contentDiv.appendChild(abstractEl);
        contentDiv.appendChild(toggleBtn);
    }

    // Right actions
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'result-card-actions';

    const label = document.createElement('div');
    label.className = 'action-label';
    label.textContent = '下载 / 访问';
    actionsDiv.appendChild(label);

    // PDF button
    if (hasPdf) {
        const pdfBtn = document.createElement('a');
        pdfBtn.className = 'btn-pdf';
        pdfBtn.href = item.pdfUrl;
        pdfBtn.target = '_blank';
        pdfBtn.rel = 'noopener noreferrer';
        pdfBtn.textContent = '📄 PDF下载';
        actionsDiv.appendChild(pdfBtn);
    } else {
        const naBtn = document.createElement('div');
        naBtn.className = 'btn-na';
        naBtn.textContent = '❌ 无PDF';
        actionsDiv.appendChild(naBtn);
    }

    // Source link
    if (item.sourceUrl) {
        const sourceLink = document.createElement('a');
        sourceLink.className = 'btn-external';
        sourceLink.href = item.sourceUrl;
        sourceLink.target = '_blank';
        sourceLink.rel = 'noopener noreferrer';
        sourceLink.textContent = `🔗 查看原文`;
        actionsDiv.appendChild(sourceLink);
    }

    card.appendChild(contentDiv);
    card.appendChild(actionsDiv);

    return card;
}

// ===== Render Results =====
function renderResults(items) {
    resultsList.innerHTML = '';
    if (items.length === 0) {
        resultsSection.classList.add('hidden');
        noResults.classList.remove('hidden');
        return;
    }

    noResults.classList.add('hidden');
    resultsSection.classList.remove('hidden');
    resultCountSpan.textContent = items.length;

    // Deduplicate by normalized title (simple)
    const seen = new Set();
    const unique = [];
    for (const item of items) {
        const key = (item.title || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!seen.has(key)) {
            seen.add(key);
            unique.push(item);
        }
    }

    unique.forEach(item => {
        const card = renderCard(item);
        resultsList.appendChild(card);
    });

    // Scroll to results
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ===== Dedup helper (merge source metadata) =====
function mergeResult(r) {
    // Normalize year
    if (r.year && typeof r.year === 'string' && r.year.match(/^\d{4}$/)) {
        r.year = parseInt(r.year, 10);
    }
    if (r.year && typeof r.year === 'number' && r.year > 2028) {
        r.year = null;
    }
    // Normalize authors
    if (r.authors && Array.isArray(r.authors)) {
        r.authors = r.authors.map(a => {
            if (typeof a === 'string') return a;
            if (a.name) return a.name;
            if (a.author && a.author.name) return a.author.name;
            return '';
        }).filter(Boolean).join(', ');
    } else if (typeof r.authors !== 'string') {
        r.authors = '';
    }
    // Ensure title
    if (!r.title || r.title.trim() === '') r.title = '';
    // Ensure pdfUrl
    if (!r.pdfUrl) r.pdfUrl = null;
    // Ensure sourceUrl
    if (!r.sourceUrl) r.sourceUrl = null;
    return r;
}

// ================================================================
//  API SEARCH FUNCTIONS
// ================================================================

// ---------- Semantic Scholar ----------
async function searchSemantic(query) {
    const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=20&fields=title,authors,year,abstract,openAccessPdf,externalIds,url`;
    const res = await fetch(url);
    if (!res.ok) {
        if (res.status === 429) throw new Error('Semantic Scholar 请求频繁，稍后重试');
        throw new Error(`Semantic Scholar 返回 ${res.status}`);
    }
    const data = await res.json();
    if (!data.data || data.data.length === 0) return [];

    return data.data.map(p => {
        const pdf = p.openAccessPdf ? p.openAccessPdf.url : null;
        return mergeResult({
            source: 'semantic',
            title: p.title,
            authors: p.authors || [],
            year: p.year,
            abstract: p.abstract,
            pdfUrl: pdf,
            sourceUrl: p.url || null,
            doi: p.externalIds?.DOI || null
        });
    }).filter(r => r.title);
}

// ---------- arXiv ----------
async function searchArxiv(query) {
    // arXiv API uses URL-encoded query, returns XML
    const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=20&sortBy=relevance`;
    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`arXiv 返回 ${res.status}`);
    }
    const text = await res.text();
    const parser = new DOMParser();
    const xml = parser.parseFromString(text, 'text/xml');
    const entries = xml.querySelectorAll('entry');
    if (entries.length === 0) return [];

    return Array.from(entries).map(entry => {
        const getTag = (tag) => {
            const el = entry.querySelector(tag);
            return el ? el.textContent.trim() : '';
        };

        const links = entry.querySelectorAll('link');
        let pdfUrl = null;
        let sourceUrl = null;
        links.forEach(link => {
            const title = link.getAttribute('title');
            const href = link.getAttribute('href');
            if (title === 'pdf') {
                pdfUrl = href;
            }
            if (link.getAttribute('rel') === 'alternate') {
                sourceUrl = href;
            }
        });

        const authors = Array.from(entry.querySelectorAll('author name')).map(n => n.textContent.trim()).join(', ');
        const yearStr = getTag('published').slice(0, 4);
        const year = parseInt(yearStr, 10);

        return mergeResult({
            source: 'arxiv',
            title: getTag('title'),
            authors: authors,
            year: year,
            abstract: getTag('summary'),
            pdfUrl: pdfUrl,
            sourceUrl: sourceUrl,
            doi: getTag('arxiv:doi')
        });
    }).filter(r => r.title);
}

// ---------- PubMed (via NCBI E-utilities) ----------
async function searchPubMed(query) {
    // Step 1: Search for IDs
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=20&sort=relevance&retmode=json`;
    const searchRes = await fetch(searchUrl);
    if (!searchRes.ok) throw new Error(`PubMed 搜索返回 ${searchRes.status}`);
    const searchData = await searchRes.json();
    const ids = searchData.esearchresult?.idlist || [];
    if (ids.length === 0) return [];

    // Step 2: Fetch details
    const idsStr = ids.slice(0, 20).join(',');
    const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${idsStr}&retmode=json`;
    const fetchRes = await fetch(fetchUrl);
    if (!fetchRes.ok) throw new Error(`PubMed 摘要返回 ${fetchRes.status}`);
    const fetchData = await fetchRes.json();
    const resultMap = fetchData.result || {};

    const items = [];
    for (const id of ids) {
        const paper = resultMap[id];
        if (!paper) continue;

        const title = paper.title || '';
        const authors = (paper.authors || []).map(a => a.name).join(', ');
        const year = paper.pubdate ? parseInt(paper.pubdate.slice(0, 4), 10) : null;
        const doi = (paper.elocationid && paper.elocationid.startsWith('doi:')) ? paper.elocationid.slice(4) : null;
        const sourceUrl = `https://pubmed.ncbi.nlm.nih.gov/${id}/`;

        // Try to get free full text PDF via PubMed Central
        let pdfUrl = null;
        const pmc = paper.pmcid || (paper.articleids ? paper.articleids.find(a => a.idtype === 'pmc')?.value : null);
        if (pmc) {
            pdfUrl = `https://www.ncbi.nlm.nih.gov/pmc/articles/${pmc}/pdf/`;
        }

        items.push(mergeResult({
            source: 'pubmed',
            title: title,
            authors: authors,
            year: year,
            abstract: paper.abstract || '',
            pdfUrl: pdfUrl,
            sourceUrl: sourceUrl,
            doi: doi
        }));
    }

    return items;
}

// ---------- OpenAlex ----------
async function searchOpenAlex(query) {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per_page=20&sort=relevance`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OpenAlex 返回 ${res.status}`);
    const data = await res.json();
    if (!data.results || data.results.length === 0) return [];

    return data.results.map(work => {
        const authors = (work.authorships || []).map(a => a.author.display_name).join(', ');
        const year = work.publication_year;
        let pdfUrl = null;
        // OpenAlex has open_access.oa_url for PDF
        if (work.open_access && work.open_access.oa_url) {
            pdfUrl = work.open_access.oa_url;
        } else {
            // Try primary location
            const loc = work.primary_location || {};
            if (loc.pdf_url) pdfUrl = loc.pdf_url;
        }

        return mergeResult({
            source: 'openalex',
            title: work.title,
            authors: authors,
            year: year,
            abstract: work.abstract_inverted_index ? reconstructAbstract(work.abstract_inverted_index) : '',
            pdfUrl: pdfUrl,
            sourceUrl: work.id ? `https://openalex.org/${work.id.split('/').pop()}` : null,
            doi: work.doi || null
        });
    }).filter(r => r.title);
}

// Helper: OpenAlex stores abstract as inverted index
function reconstructAbstract(invertedIndex) {
    if (!invertedIndex) return '';
    const wordMap = {};
    for (const [word, positions] of Object.entries(invertedIndex)) {
        for (const pos of positions) {
            wordMap[pos] = word;
        }
    }
    const maxPos = Math.max(...Object.keys(wordMap).map(Number), -1);
    if (maxPos < 0) return '';
    const words = [];
    for (let i = 0; i <= maxPos; i++) {
        words.push(wordMap[i] || '');
    }
    return words.join(' ');
}

// ---------- CrossRef ----------
async function searchCrossRef(query) {
    const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=20&sort=relevance&order=desc`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`CrossRef 返回 ${res.status}`);
    const data = await res.json();
    const items = data.message?.items || [];
    if (items.length === 0) return [];

    return items.map(item => {
        const authors = (item.author || []).map(a => `${a.given || ''} ${a.family || ''}`.trim()).filter(Boolean).join(', ');
        const year = item.published?.date?.parts?.[0] || item.created?.date_parts?.[0] || null;

        let pdfUrl = null;
        const links = item.link || [];
        for (const link of links) {
            if (link.content_type && (link.content_type.includes('pdf') || link.content_type.includes('application/pdf'))) {
                pdfUrl = link.URL;
                break;
            }
            // Fallback: if URL ends in .pdf
            if (link.URL && link.URL.toLowerCase().endsWith('.pdf')) {
                pdfUrl = link.URL;
                break;
            }
        }

        return mergeResult({
            source: 'crossref',
            title: item.title?.[0] || '',
            authors: authors,
            year: year,
            abstract: (item.abstract || '').replace(/<[^>]*>/g, ''),
            pdfUrl: pdfUrl,
            sourceUrl: item.URL || null,
            doi: item.DOI || null
        });
    }).filter(r => r.title);
}

// ================================================================
//  MAIN SEARCH
// ================================================================

const SOURCE_MAP = {
    semantic: { name: 'Semantic Scholar', fn: searchSemantic },
    arxiv: { name: 'arXiv', fn: searchArxiv },
    pubmed: { name: 'PubMed', fn: searchPubMed },
    openalex: { name: 'OpenAlex', fn: searchOpenAlex },
    crossref: { name: 'CrossRef', fn: searchCrossRef }
};

async function performSearch(query) {
    const activeSources = Array.from(enabledSources);
    if (activeSources.length === 0) {
        showStatus('请至少选择一个数据源', 'error');
        return;
    }

    hideStatus();
    resultsSection.classList.add('hidden');
    noResults.classList.add('hidden');
    showProgress(activeSources.length);
    updateProgress(0, activeSources.length, '搜索中...');

    const total = activeSources.length;
    let done = 0;
    const allResults = [];
    const errors = [];

    // Run sequentially so progress updates are meaningful
    for (const sourceKey of activeSources) {
        const source = SOURCE_MAP[sourceKey];
        updateProgress(done, total, `${source.name}...`);
        try {
            const results = await source.fn(query);
            for (const r of results) {
                allResults.push(r);
            }
        } catch (err) {
            console.error(`${source.name} 搜索失败:`, err);
            errors.push(`${source.name}: ${err.message}`);
        }
        done++;
        updateProgress(done, total, done < total ? `已完成 ${done}/${total}` : '');
    }

    // Store for PDF-only re-filtering
    lastResults = allResults;

    markProgressDone();

    // Sort by year descending (newest first), then by source priority
    const sourceOrder = ['semantic', 'arxiv', 'pubmed', 'openalex', 'crossref'];
    allResults.sort((a, b) => {
        const yearA = a.year || 0;
        const yearB = b.year || 0;
        if (yearB !== yearA) return yearB - yearA;
        return sourceOrder.indexOf(a.source) - sourceOrder.indexOf(b.source);
    });

    renderResults(allResults);

    if (errors.length > 0) {
        const msg = `部分数据源搜索失败: ${errors.slice(0, 2).join('; ')}${errors.length > 2 ? ` 等${errors.length}个错误` : ''}`;
        showStatus(msg, 'error');
    } else if (allResults.length === 0) {
        showStatus('所有数据源均未返回结果，请尝试其他关键词', 'info');
    }

    // Hide progress after a brief delay to show completion
    setTimeout(hideProgress, 800);
}

// ===== Form Submit =====
form.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) {
        showStatus('请输入搜索关键词', 'error');
        input.focus();
        return;
    }
    performSearch(query);
});

// ===== Enter key from input =====
input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        form.dispatchEvent(new Event('submit'));
    }
});

// ===== Initial State =====
console.log('📚 免费PDF文献搜索已加载');
console.log('数据源: Semantic Scholar, arXiv, PubMed, OpenAlex, CrossRef');