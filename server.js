const express = require('express');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const dotenv = require('dotenv');
const path = require('path');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const Claim = require('./models/Claim');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Connect to MongoDB with fallback and clear logging
async function connectMongo() {
  const primary = process.env.MONGO_URI;
  const fallback = process.env.NON_SRV_MONGO_URI;
  const dbName = process.env.MONGO_DBNAME;

  if (!primary && !fallback) {
    console.error('No MongoDB URI found in environment (MONGO_URI or NON_SRV_MONGO_URI).');
    process.exit(1);
  }

  const tryConnect = async (uri, label) => {
    try {
      const options = dbName ? { dbName } : undefined;
      await mongoose.connect(uri, options);
      console.log(`Connected to MongoDB (${label})`);
      return true;
    } catch (err) {
      console.error(`MongoDB (${label}) connect error:`, err.message);
      return false;
    }
  };

  // Try primary (SRV) first
  if (primary) {
    const ok = await tryConnect(primary, 'primary');
    if (ok) return;
  }

  // Fallback to non-SRV if provided
  if (fallback) {
    const ok2 = await tryConnect(fallback, 'fallback-non-srv');
    if (ok2) return;
  }

  console.error('All MongoDB connection attempts failed. Exiting.');
  process.exit(1);
}

// Basic request logger for small projects
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${ms}ms`);
  });
  next();
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Harden session cookie settings
const sessionOptions = {
  secret: process.env.SESSION_SECRET || 'dev-secret',
  resave: false,
  saveUninitialized: true,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production', // true on Vercel (HTTPS)
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000 // 1 day
  }
};
app.use(session(sessionOptions));

app.use(passport.initialize());
app.use(passport.session());

// Content Security Policy: allow site assets, images, data URIs and trusted external endpoints (Google OAuth)
const CSP = "default-src 'self'; img-src 'self' data: https:; script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com; style-src 'self' 'unsafe-inline' https:; connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com; font-src 'self' data:";
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP);
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Passport configuration
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.REDIRECT_URI
}, async (accessToken, refreshToken, profile, done) => {
    const email = profile.emails[0].value;
    const deviceId = profile.id; // Use Google profile ID as device ID

    try {
        const existingClaim = await Claim.findOne({ $or: [{ email }, { device_id: deviceId }] });
        if (existingClaim) {
            return done(null, false, { message: 'Already claimed.' });
        }

        const newClaim = new Claim({ email, device_id: deviceId });
        await newClaim.save();
        return done(null, profile);
    } catch (err) {
        return done(err);
    }
}));

passport.serializeUser((user, done) => {
    done(null, user);
});

passport.deserializeUser((user, done) => {
    done(null, user);
});

// Routes
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

app.get('/auth/google/callback', passport.authenticate('google', {
    failureRedirect: '/fail'
}), (req, res) => {
    res.redirect('/success');
});

app.get('/success', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'success.html'));
});

app.get('/fail', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'fail.html'));
});

// Admin route to view claims
app.get('/admin/claims', async (req, res) => {
    const adminSecret = req.query.secret;
    if (adminSecret !== process.env.ADMIN_SECRET) {
        return res.status(403).send('Forbidden');
    }

    try {
        const claims = await Claim.find({}, 'email device_id');
        res.json(claims);
    } catch (err) {
        res.status(500).send('Error retrieving claims');
    }
});

// Start server after DB connection
connectMongo().then(() => {
  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Graceful shutdown
  const shutdown = () => {
    console.log('Shutting down...');
    server.close(() => {
      mongoose.disconnect().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}).catch(err => {
  console.error('Fatal error while connecting to MongoDB:', err && err.message ? err.message : err);
  process.exit(1);
});
