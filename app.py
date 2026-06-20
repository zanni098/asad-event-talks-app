import datetime
import hashlib
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

# Simple in-memory cache
FEED_CACHE = {
    "data": None,
    "last_fetched": None
}
CACHE_DURATION_SECS = 600  # 10 minutes

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_release_feed(xml_data):
    """
    Parses the Atom XML feed and structures the content using BeautifulSoup.
    """
    root = ET.fromstring(xml_data)
    # Define standard Atom namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = root.findall('atom:entry', ns)
    releases = []
    
    for entry in entries:
        title_node = entry.find('atom:title', ns)
        date_str = title_node.text.strip() if title_node is not None else "Unknown Date"
        
        updated_node = entry.find('atom:updated', ns)
        updated_str = updated_node.text.strip() if updated_node is not None else ""
        
        link_node = entry.find("atom:link[@rel='alternate']", ns)
        if link_node is None:
            link_node = entry.find("atom:link", ns)
        link_href = link_node.attrib.get('href', '').strip() if link_node is not None else ""
        
        content_node = entry.find('atom:content', ns)
        content_html = content_node.text if content_node is not None else ""
        
        # Parse the HTML content to split into individual updates by category
        updates = []
        if content_html:
            soup = BeautifulSoup(content_html, 'html.parser')
            
            current_category = "General"
            current_content_blocks = []
            
            # Helper to commit current block
            def commit_item(cat, blocks, index):
                html_content = "".join(str(b) for b in blocks).strip()
                if not html_content:
                    return
                # Extract clean text
                item_soup = BeautifulSoup(html_content, 'html.parser')
                text_content = item_soup.get_text().strip()
                
                # Generate stable ID
                id_str = f"{date_str}_{cat}_{index}"
                stable_id = hashlib.md5(id_str.encode('utf-8')).hexdigest()
                
                updates.append({
                    "id": stable_id,
                    "category": cat,
                    "html": html_content,
                    "text": text_content
                })

            item_index = 0
            for element in soup.contents:
                if element.name in ['h3', 'h4', 'h2']:
                    if current_content_blocks:
                        commit_item(current_category, current_content_blocks, item_index)
                        item_index += 1
                        current_content_blocks = []
                    current_category = element.get_text().strip()
                elif element.name is not None or (isinstance(element, str) and element.strip()):
                    current_content_blocks.append(element)
            
            if current_content_blocks or current_category != "General":
                commit_item(current_category, current_content_blocks, item_index)
                
        # If no updates were successfully parsed, put the entire content as General
        if not updates and content_html:
            item_soup = BeautifulSoup(content_html, 'html.parser')
            stable_id = hashlib.md5(f"{date_str}_General_0".encode('utf-8')).hexdigest()
            updates.append({
                "id": stable_id,
                "category": "General",
                "html": content_html,
                "text": item_soup.get_text().strip()
            })
            
        releases.append({
            "date": date_str,
            "timestamp": updated_str,
            "link": link_href,
            "updates": updates
        })
        
    return releases

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/releases")
def get_releases():
    force_refresh = request.args.get("force", "false").lower() == "true"
    now = datetime.datetime.now()
    
    # Check cache
    if not force_refresh and FEED_CACHE["data"] is not None and FEED_CACHE["last_fetched"] is not None:
        elapsed = (now - FEED_CACHE["last_fetched"]).total_seconds()
        if elapsed < CACHE_DURATION_SECS:
            return jsonify({
                "status": "success",
                "cached": True,
                "last_updated": FEED_CACHE["last_fetched"].isoformat(),
                "releases": FEED_CACHE["data"]
            })
            
    try:
        # Fetch fresh data
        headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        req = urllib.request.Request(FEED_URL, headers=headers)
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        releases = parse_release_feed(xml_data)
        
        # Update cache
        FEED_CACHE["data"] = releases
        FEED_CACHE["last_fetched"] = now
        
        return jsonify({
            "status": "success",
            "cached": False,
            "last_updated": now.isoformat(),
            "releases": releases
        })
    except Exception as e:
        # If fetch fails, try to return cached data anyway
        if FEED_CACHE["data"] is not None:
            return jsonify({
                "status": "partial_success",
                "error": str(e),
                "cached": True,
                "last_updated": FEED_CACHE["last_fetched"].isoformat() if FEED_CACHE["last_fetched"] else None,
                "releases": FEED_CACHE["data"]
            })
        return jsonify({
            "status": "error",
            "message": f"Failed to fetch and parse feed: {str(e)}"
        }), 500

if __name__ == "__main__":
    app.run(debug=True, port=5000)
