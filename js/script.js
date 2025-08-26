const feeds = [
    { url: 'https://www.embedded.com/feed/', source: 'embedded' },
    { url: 'https://techcrunch.com/tag/artificial-intelligence/feed/', source: 'ai' },
    { url: 'https://spectrum.ieee.org/feeds/feed.rss', source: 'ieee' }
];

let allArticles = [];

async function fetchRSS(feed) {
    try {
        let proxyUrl = `https://cors-anywhere.herokuapp.com/${feed.url}`;
        let response = await fetch(proxyUrl, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        if (!response.ok) {
            console.warn(`Primary proxy failed for ${feed.source}: ${response.status}. Trying fallback.`);
            proxyUrl = `https://corsproxy.io/?${encodeURIComponent(feed.url)}`;
            response = await fetch(proxyUrl);
        }
        const contentType = response.headers.get('content-type');
        console.log(`Response content-type for ${feed.source}: ${contentType}`);
        
        let xmlText = await response.text();
        console.log(`Raw response length for ${feed.source}: ${xmlText.length}`);
        console.log(`Raw response preview for ${feed.source}: ${xmlText.substring(0, 100)}...`);

        if (!xmlText.includes('<rss') && !xmlText.includes('<?xml')) {
            console.error(`Invalid XML for ${feed.source}: Response is not RSS.`);
            return [];
        }

        const parser = new DOMParser();
        const xml = parser.parseFromString(xmlText, 'text/xml');
        const parseError = xml.querySelector('parsererror');
        if (parseError) {
            console.error(`XML parse error for ${feed.source}:`, parseError.textContent);
            return [];
        }

        const items = xml.getElementsByTagName('item');
        console.log(`Found ${items.length} items for ${feed.source}`);
        const articles = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const titleElem = item.getElementsByTagName('title')[0];
            const title = titleElem ? titleElem.textContent.trim() : 'No title';

            const linkElem = item.getElementsByTagName('link')[0];
            const link = linkElem ? linkElem.textContent.trim() : '#';

            let description = '';
            const descElem = item.getElementsByTagName('description')[0];
            if (descElem) description = descElem.textContent.trim();
            const contentElem = item.getElementsByTagNameNS('http://purl.org/rss/1.0/modules/content/', 'encoded')[0] ||
                                item.getElementsByTagName('encoded')[0];
            if (contentElem) description = contentElem.textContent.trim();

            const pubDateElem = item.getElementsByTagName('pubDate')[0];
            const pubDate = pubDateElem ? pubDateElem.textContent.trim() : 'No date';

            let image = '';
            const enclosure = item.getElementsByTagName('enclosure')[0];
            if (enclosure) image = enclosure.getAttribute('url');
            const mediaTags = item.getElementsByTagNameNS('http://search.yahoo.com/mrss/', 'content')[0] ||
                              item.getElementsByTagName('content')[0] ||
                              item.getElementsByTagNameNS('http://search.yahoo.com/mrss/', 'thumbnail')[0] ||
                              item.getElementsByTagName('thumbnail')[0];
            if (mediaTags) image = mediaTags.getAttribute('url');
            if (!image && description) {
                const imgMatch = description.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
                if (imgMatch) image = imgMatch[1];
            }

            let summary = 'No summary available.';
            if (description) {
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = description;
                const text = tempDiv.textContent || tempDiv.innerText || '';
                summary = text.substring(0, 150) + (text.length > 150 ? '...' : '');
            }

            articles.push({ title, link, description, pubDate, image, source: feed.source, summary });
        }
        console.log(`Parsed ${articles.length} articles for ${feed.source}`);
        return articles;
    } catch (error) {
        console.error(`Error fetching/parsing RSS for ${feed.source}:`, error.message);
        return [];
    }
}

async function fetchAllNews() {
    console.log('Fetching all news...');
    allArticles = [];
    for (const feed of feeds) {
        const articles = await fetchRSS(feed);
        allArticles.push(...articles);
    }
    allArticles.sort((a, b) => {
        const dateA = new Date(a.pubDate);
        const dateB = new Date(b.pubDate);
        return isNaN(dateB) ? 1 : isNaN(dateA) ? -1 : dateB - dateA;
    });
    console.log(`Total articles fetched: ${allArticles.length}`);
    const selectedFilter = localStorage.getItem('selectedFilter') || 'all';
    localStorage.removeItem('selectedFilter');
    displayArticles(selectedFilter);
}

function displayArticles(filter) {
    const container = document.getElementById('articles');
    container.innerHTML = allArticles.length === 0 ? '<p>No articles available. Retrying in a moment... <button onclick="fetchAllNews()">Retry Now</button></p>' : '';
    const filteredArticles = filter === 'all' ? allArticles : allArticles.filter(a => a.source === filter);
    filteredArticles.forEach((article, index) => {
        const card = document.createElement('div');
        card.classList.add('article-card');
        if (filter === 'all' && index === 0) {
            card.classList.add('main-article');
        }
        const imgHtml = article.image ? `<img src="${article.image}" alt="${article.title}" onerror="this.style.display='none'">` : '';
        card.innerHTML = `
            ${imgHtml}
            <h3>${article.title}</h3>
            <p class="date">${article.pubDate} | Source: ${article.source.toUpperCase()}</p>
            <p class="summary">${article.summary}</p>
        `;
        card.addEventListener('click', () => {
            localStorage.setItem('currentArticle', JSON.stringify(article));
            window.location.href = 'details.html';
        });
        container.appendChild(card);
    });
    document.querySelectorAll('nav a').forEach(a => a.style.fontWeight = 'normal');
    //document.querySelector(`nav a[data-filter="${filter}"]`)?.style.fontWeight = 'bold';
}

function setupChatbot() {
    const chatbot = document.getElementById('chatbot');
    const chatbotBody = document.getElementById('chatbot-body');
    const chatbotInput = document.getElementById('chatbot-input');
    const chatbotToggle = document.getElementById('chatbot-toggle');

    if (!chatbot || !chatbotBody || !chatbotInput || !chatbotToggle) {
        console.error('Chatbot elements not found in DOM');
        return;
    }

    chatbotToggle.style.display = 'block';
    chatbotToggle.addEventListener('click', () => {
        chatbot.style.display = chatbot.style.display === 'block' ? 'none' : 'block';
    });

    chatbotInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && chatbotInput.value.trim()) {
            const userInput = chatbotInput.value.trim();
            const userMessage = document.createElement('div');
            userMessage.classList.add('user-message');
            userMessage.textContent = userInput;
            chatbotBody.appendChild(userMessage);

            const response = document.createElement('div');
            response.classList.add('bot-message');

            const inputLower = userInput.toLowerCase();

            //const userInput = chatbotInput.value.trim().toLowerCase();
            //const response = document.createElement('div');
            response.style.marginBottom = '10px';

            if (inputLower.includes('who made you') || inputLower.includes('creator')) {
                response.innerHTML = `Hamza made me! He's the lead developer of Tihami Tech News. <a href="contact.html">Contact him</a>.`;
            } else if (userInput.includes('iot') || userInput.includes('internet of things')) {
                const today = new Date().toDateString();
                const iotArticles = allArticles
                    .filter((a, index) => (a.title.toLowerCase().includes('iot') || a.summary.toLowerCase().includes('iot')) && new Date(a.pubDate).toDateString() === today)
                    .map((a, index) => ({ ...a, originalIndex: index }))
                    .slice(0, 3);
                if (iotArticles.length > 0) {
                    response.innerHTML = `Here are the top ${iotArticles.length} IoT articles for today:<ul>` + 
                        iotArticles.map(a => `<li><a href="#" onclick="localStorage.setItem('currentArticle', JSON.stringify(allArticles[${a.originalIndex}])); window.location.href='details.html';">${a.title}</a></li>`).join('') + 
                        `</ul>`;
                } else {
                    response.textContent = 'No IoT articles found for today. Try another topic!';
                }
            } else {
                response.textContent = 'I can help with IoT news! Try asking "tell me about IoT for today" or "who made you?".';
            }

            response.classList.add('bot-message');
            chatbotBody.appendChild(response);
            chatbotBody.scrollTop = chatbotBody.scrollHeight;
            chatbotInput.value = '';
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('nav a').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            if (link.href.includes('about.html') || link.href.includes('contact.html')) {
                window.location.href = link.href;
            } else {
                const filter = e.target.dataset.filter;
                localStorage.setItem('selectedFilter', filter);
                window.location.href = 'index.html';
            }
        });
    });
    setupChatbot();
    fetchAllNews();
});

setInterval(fetchAllNews, 900000);