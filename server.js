const express = require('express');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const dotenv = require('dotenv');
const path = require('path');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI).then(() => {
    console.log('Connected to MongoDB');
}).catch((err) => {
    console.error('Error connecting to MongoDB:', err.message);
});

// Define MongoDB schema and model
const claimSchema = new mongoose.Schema({
    email: { type: String, unique: true, required: true },
    device_id: { type: String, unique: true, required: true }
});
const Claim = mongoose.model('Claim', claimSchema);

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
    callbackURL: 'https://qr-athleta.vercel.app/auth/google/callback'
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

// Start server
app.listen(PORT, () => {
    console.log(`Server running on https://qr-athleta.vercel.app`);
});
