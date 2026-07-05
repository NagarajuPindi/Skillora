// navbar-loader.js

function loadNavbar() {
    // Check if navbar is already loaded
    if (document.getElementById('navbar-container')) {
        return;
    }

    // Create container for navbar
    const container = document.createElement('div');
    container.id = 'navbar-container';
    document.body.prepend(container);

    // Fetch server-rendered navbar (session-aware)
    fetch('/navbar')
        .then(async response => {
            const contentType = response.headers.get('content-type') || '';
            const text = await response.text();

            // If server returned JSON (e.g., our 404 JSON), fall back to static navbar.html
            if (contentType.includes('application/json')) {
                console.warn('/navbar returned JSON, falling back to /navbar.html');
                const fallback = await fetch('/navbar.html').then(r => r.text()).catch(() => null);
                container.innerHTML = fallback || text;
            } else {
                container.innerHTML = text;
            }
        })
        .then(() => {
            // Execute any scripts inside navbar.html
            const scripts = container.querySelectorAll('script');
            scripts.forEach(script => {
                const newScript = document.createElement('script');
                newScript.textContent = script.textContent;
                document.body.appendChild(newScript);
            });

            // Add body padding for fixed navbar
            document.body.style.paddingTop = '80px';

            // Trigger session check again after scripts are attached
            if (typeof checkSession === 'function') {
                checkSession();
            }
        })
        .catch(error => {
            console.error('Error loading navbar:', error);
            // Fallback: Simple navbar
            container.innerHTML = `
                <nav style="position:fixed;top:0;left:0;width:100%;padding:20px;background:#050816;color:white;z-index:999;border-bottom:1px solid rgba(255,255,255,.1);">
                    <div style="max-width:1200px;margin:0 auto;display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:24px;font-weight:700;background:linear-gradient(90deg,#7c3aed,#00e5ff);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">skillora</span>
                        <span>⚠️ Navbar failed to load</span>
                    </div>
                </nav>
            `;
            document.body.style.paddingTop = '80px';
        });
}

// Auto-load navbar when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadNavbar);
} else {
    loadNavbar();
}