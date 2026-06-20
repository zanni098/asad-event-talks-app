# BigQuery Release Pulse ⚡

A premium, modern web application built using **Python Flask** and **plain vanilla HTML, CSS, and JavaScript** that tracks Google Cloud's BigQuery release notes and provides instant sharing capabilities to Twitter (X).

## Features 🚀

- **Dynamic Fetch & Parse**: Connects to the official Google Cloud BigQuery RSS feed, dynamically parsing and dividing updates by date and category badges (Features, Announcements, Issues, Changes, Deprecated).
- **Intelligent Caching**: Caches feed results for 10 minutes to minimize network latency and ensure high performance, while supporting a **Force Refresh** bypass button.
- **Rich Dark Aesthetics**: Designed with a premium grid overlay, floating glow backdrops, glassmorphism cards, and customized animations.
- **Search & Filter Systems**: Live text search matching categories, descriptions, or dates, paired with category-specific toggle filters.
- **Integrated Twitter Composer**:
  - Live character counter supporting Twitter's URL wrapping limits.
  - **Auto-Shortener**: Intelligent text trimmer to fit release notes under the 280-character limit.
  - **Hashtag Generator**: Appends common tags (`#BigQuery #GoogleCloud #DataAnalytics`).
  - **Emoji Highlighter**: Prepends category-specific visual emojis to make your tweets stand out.
  - Quick share shortcuts directly on individual timeline cards.

## Setup & Running 💻

We have already created a Python virtual environment and installed all required dependencies (`Flask`, `requests`, and `beautifulsoup4`).

To run the application locally:

1. Open a PowerShell/Terminal window in the project folder.
2. Activate the virtual environment and start the Flask server:
   ```powershell
   .\venv\Scripts\python app.py
   ```
3. Open your browser and navigate to:
   ```
   http://127.0.0.1:5000
   ```

## Folder Structure 📂

- `app.py`: Flask backend, caches feed content, uses BeautifulSoup to parse HTML tags and split by heading types.
- `requirements.txt`: Python dependencies.
- `templates/`:
  - `index.html`: Main HTML shell.
- `static/`:
  - `css/style.css`: Glassmorphism styles, glowing grids, badge classes, and keyframe animations.
  - `js/main.js`: Fetch orchestration, state filters, composer helpers, and Twitter intent generation.
