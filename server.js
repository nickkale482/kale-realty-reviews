const express = require('express');
const path    = require('path');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;

const PLACE_ID = 'ChIJxYcypO0sDogR3HgPtrIRwZ0';
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

let reviewsCache = null;
let cacheAt      = 0;

app.use(express.static(path.join(__dirname, 'public')));

app.get('/sitemap.xml', (req, res) => {
  res.setHeader('Content-Type', 'application/xml');
  res.sendFile(path.join(__dirname, 'public', 'sitemap.xml'));
});

app.get('/api/reviews', async (req, res) => {
  try {
    if (reviewsCache && Date.now() - cacheAt < CACHE_TTL) {
      return res.json(reviewsCache);
    }

    const key = process.env.GOOGLE_API_KEY;
    if (!key) return res.status(500).json({ error: 'GOOGLE_API_KEY not set' });

    const url = `https://maps.googleapis.com/maps/api/place/details/json` +
      `?place_id=${PLACE_ID}&fields=name,rating,user_ratings_total,reviews&key=${key}`;

    const r    = await fetch(url);
    const data = await r.json();

    if (data.status !== 'OK') {
      console.error('[reviews] Google API status:', data.status, data.error_message || '');
      const msg = data.error_message
        ? `${data.status}: ${data.error_message}`
        : data.status;
      return res.status(502).json({ error: msg });
    }

    const result = data.result;
    const payload = {
      name:         result.name,
      rating:       result.rating,
      totalRatings: result.user_ratings_total,
      reviews: (result.reviews || []).map(rv => ({
        author:      rv.author_name,
        authorPhoto: rv.profile_photo_url,
        rating:      rv.rating,
        text:        rv.text,
        timeAgo:     rv.relative_time_description,
        timestamp:   rv.time,
      })),
    };

    reviewsCache = payload;
    cacheAt      = Date.now();

    console.log(`[reviews] fetched ${payload.reviews.length} reviews, rating ${payload.rating} (${payload.totalRatings} total)`);
    res.json(payload);
  } catch (err) {
    console.error('[reviews] error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`Kale Realty Reviews running on port ${PORT}`));
