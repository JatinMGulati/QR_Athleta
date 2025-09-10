const express = require('express');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const dotenv = require('dotenv');
const path = require('path');
const cookieParser = require('cookie-parser');
const fs = require('fs'); // Add fs module for file system operations

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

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
    callbackURL: '/auth/google/callback'
},
(accessToken, refreshToken, profile, done) => {
    // In a real application, you would save the user profile to a database
    // For this project, we'll just pass the profile along.
    return done(null, profile);
}));

passport.serializeUser((user, done) => {
    done(null, user);
});

passport.deserializeUser((user, done) => {
    done(null, user);
});

const DATA_FILE = path.join(__dirname, 'data.json');

// Function to read data from the JSON file
const readData = () => {
    if (!fs.existsSync(DATA_FILE)) {
        return { claimedEmails: [], claimedDevices: {} };
    }
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data);
};

// Function to write data to the JSON file
const writeData = (data) => {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
};

// Routes
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

app.get('/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/' }),
    (req, res) => {
        // Successful authentication, redirect to a success page or process claim
        res.redirect('/claim-status');
    }
);

app.get('/claim-status', (req, res) => {
    if (!req.isAuthenticated()) {
        return res.redirect('/');
    }

    const userEmail = req.user.emails[0].value;
    const collegeDomain = '@rvu.edu.in';

    // Device ID from cookie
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
        const { claimedEmails, claimedDevices } = readData();

        if (claimedEmails.includes(userEmail)) {
            message = 'You have already claimed a jersey with this email.';
        } else if (claimedDevices[deviceId] && claimedDevices[deviceId] !== userEmail) {
            message = 'This device has already been used to claim a jersey with a different email.';
        } else {
            // Simulate successful claim and record in DB
            claimedEmails.push(userEmail);
            claimedDevices[deviceId] = userEmail;
            writeData({ claimedEmails, claimedDevices });
            canClaim = true;
            message = 'Congratulations! You can now claim your jersey.';
        }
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

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
