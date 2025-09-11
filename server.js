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
const db = new sqlite3.Database(path.join(__dirname, 'data.db'));
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS claims (
        email TEXT PRIMARY KEY,
        deviceId TEXT
    )`);
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: process.env.NODE_ENV === 'production' }
}));
app.use(passport.initialize());
app.use(passport.session());

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Passport Google OAuth Strategy
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: 'https://qr-athleta-gnb1.vercel.app/auth/google/callback'
},
(accessToken, refreshToken, profile, done) => {
    return done(null, profile);
}));

passport.serializeUser((user, done) => {
    done(null, user);
});

passport.deserializeUser((user, done) => {
    done(null, user);
});

// Routes
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

app.get('/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/' }),
    (req, res) => {
        res.redirect('/claim-status');
    }
);

app.get('/claim-status', (req, res) => {
    if (!req.isAuthenticated()) {
        return res.redirect('/');
    }

    const userEmail = req.user.emails[0].value;
    const collegeDomain = '@rvu.edu.in';

    let deviceId = req.cookies.deviceId;
    if (!deviceId) {
        deviceId = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
        res.cookie('deviceId', deviceId, { maxAge: 900000, httpOnly: true, secure: process.env.NODE_ENV === 'production' });
    }

    let canClaim = false;
    let message = '';

    if (!userEmail.endsWith(collegeDomain)) {
        message = 'Only college email IDs (@rvu.edu.in) are allowed.';
    } else {
        db.get(`SELECT * FROM claims WHERE email = ? OR deviceId = ?`, [userEmail, deviceId], (err, row) => {
            if (err) {
                console.error(err);
                message = 'An error occurred. Please try again later.';
            } else if (row) {
                if (row.email === userEmail) {
                    message = 'You have already claimed a jersey with this email.';
                } else {
                    message = 'This device has already been used to claim a jersey with a different email.';
                }
            } else {
                db.run(`INSERT INTO claims (email, deviceId) VALUES (?, ?)`, [userEmail, deviceId], (err) => {
                    if (err) {
                        console.error(err);
                        message = 'An error occurred. Please try again later.';
                    } else {
                        canClaim = true;
                        message = 'Congratulations! You can now claim your jersey.';
                    }

                    res.send(`
                        <!DOCTYPE html>
                        <html lang="en">
                        <head>
                            <meta charset="UTF-8">
                            <meta name="viewport" content="width=device-width, initial-scale=1.0">
                            <title>Jersey Claim Status</title>
                            <link rel="stylesheet" href="/style.css">
                        </head>
                        <body>
                            <div class="container">
                                <h1>Jersey Claim Status</h1>
                                <div id="result-icon" class="${canClaim ? 'tick' : 'cross'}"></div>
                                <p>${message}</p>
                                <p>Email: ${userEmail}</p>
                                <p>Device ID: ${deviceId}</p>
                            </div>
                            <script src="/script.js"></script>
                        </body>
                        </html>
                    `);
                });
            }
        });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
