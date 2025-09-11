const express = require('express');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const dotenv = require('dotenv');
const path = require('path');
const cookieParser = require('cookie-parser');
const sqlite3 = require('sqlite3').verbose();

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize SQLite database
const dbPath = path.join(__dirname, 'admin', 'claims.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        db.run(`CREATE TABLE IF NOT EXISTS claims (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            device_id TEXT UNIQUE NOT NULL
        )`, (err) => {
            if (err) {
                console.error('Error creating table:', err.message);
            }
        });
    }
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true
}));
app.use(passport.initialize());
app.use(passport.session());
app.use(express.static(path.join(__dirname, 'public')));

// Passport configuration
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: 'https://qr-athleta-gnb1.vercel.app/auth/google/callback'
}, (accessToken, refreshToken, profile, done) => {
    const email = profile.emails[0].value;
    const deviceId = profile.id; // Use Google profile ID as device ID

    db.get('SELECT * FROM claims WHERE email = ? OR device_id = ?', [email, deviceId], (err, row) => {
        if (err) {
            return done(err);
        }
        if (row) {
            return done(null, false, { message: 'Already claimed.' });
        }
        db.run('INSERT INTO claims (email, device_id) VALUES (?, ?)', [email, deviceId], (err) => {
            if (err) {
                return done(err);
            }
            return done(null, profile);
        });
    });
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
app.get('/admin/claims', (req, res) => {
    const adminSecret = req.query.secret;
    if (adminSecret !== process.env.ADMIN_SECRET) {
        return res.status(403).send('Forbidden');
    }

    db.all('SELECT email, device_id FROM claims', [], (err, rows) => {
        if (err) {
            return res.status(500).send('Error retrieving claims');
        }
        res.json(rows);
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on https://qr-athleta-gnb1.vercel.app`);
});
