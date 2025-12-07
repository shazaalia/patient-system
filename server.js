const express = require('express');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(bodyParser.json());
app.use(cors({ origin: true, credentials: true }));
app.use(session({
    secret: 'secretkey123',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 1000 * 60 * 60 } // 1 hour
}));

// Serve frontend files
app.use(express.static(path.join(__dirname, 'public')));

// SQLite DB
const db = new sqlite3.Database('./patients.db', (err) => {
    if (err) console.error(err.message);
    else console.log('Connected to SQLite DB.');
});

// Create tables
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE,
        password TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        name TEXT,
        age INTEGER,
        contact TEXT,
        FOREIGN KEY(user_id) REFERENCES users(id)
    )`);
});

// Middleware for protected routes
function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.redirect('/login.html');
    }
    next();
}

// --------------------- AUTH -----------------------

// Register
app.post('/api/register', async (req, res) => {
    const { email, password } = req.body;

    const hashed = bcrypt.hashSync(password, 10);

    db.run(
        `INSERT INTO users (email, password) VALUES (?, ?)`,
        [email, hashed],
        function (err) {
            if (err) {
                return res.json({ success: false, message: "Email already exists" });
            }

            req.session.userId = this.lastID;
            res.json({ success: true, redirect: "/home.html" });
        }
    );
});

// Login
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;

    db.get(
        `SELECT * FROM users WHERE email = ?`,
        [email],
        (err, user) => {
            if (!user) return res.json({ success: false, message: "User not found" });

            if (!bcrypt.compareSync(password, user.password)) {
                return res.json({ success: false, message: "Wrong password" });
            }

            req.session.userId = user.id;

            res.json({ success: true, redirect: "/home.html" });
        }
    );
});

// Logout
app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// ----------- PROTECTED PAGE ROUTES -----------------

app.get('/home.html', requireLogin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'home.html'));
});

app.get('/medschedule.html', requireLogin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'medschedule.html'));
});

// ---------------- PATIENT CRUD ---------------------

// Get patients
app.get('/api/patients', requireLogin, (req, res) => {
    db.all(
        `SELECT * FROM patients WHERE user_id = ?`,
        [req.session.userId],
        (err, rows) => {
            if (err) return res.json({ success: false });
            res.json(rows);
        }
    );
});

// Add patient
app.post('/api/patients', requireLogin, (req, res) => {
    const { name, age, contact } = req.body;

    db.run(
        `INSERT INTO patients (user_id, name, age, contact) VALUES (?, ?, ?, ?)`,
        [req.session.userId, name, age, contact],
        function (err) {
            if (err) return res.json({ success: false });

            res.json({ success: true, id: this.lastID });
        }
    );
});

// Delete patient
app.delete('/api/patients/:id', requireLogin, (req, res) => {
    db.run(
        `DELETE FROM patients WHERE id = ? AND user_id = ?`,
        [req.params.id, req.session.userId],
        function (err) {
            if (err) return res.json({ success: false });

            res.json({ success: true });
        }
    );
});

// ---------------- START SERVER ---------------------

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
