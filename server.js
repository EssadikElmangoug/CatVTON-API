import express from 'express';
import multer from 'multer';
import { Client } from "@gradio/client";
import cors from 'cors';
import sqlite3 from 'sqlite3';
import bcrypt from 'bcrypt';
import session from 'express-session';
import crypto from 'crypto';

const app = express();
const port = 3000;

// Database setup
const db = new sqlite3.Database('./catvton.db');

// Initialize database tables
db.serialize(() => {
  // Users table
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    is_admin BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // API keys table
  db.run(`CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_name TEXT NOT NULL,
    api_key TEXT UNIQUE NOT NULL,
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users (id)
  )`);

  // Create default admin account if it doesn't exist
  db.get("SELECT * FROM users WHERE username = 'admin'", (err, row) => {
    if (!row) {
      const defaultPassword = 'admin123'; // Change this in production
      bcrypt.hash(defaultPassword, 10, (err, hash) => {
        if (!err) {
          db.run("INSERT INTO users (username, password_hash, is_admin) VALUES (?, ?, ?)", 
            ['admin', hash, 1], (err) => {
            if (!err) {
              console.log('Default admin account created:');
              console.log('Username: admin');
              console.log('Password: admin123');
              console.log('⚠️  Please change the default password!');
            }
          });
        }
      });
    }
  });
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'catvton-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false } // Set to true in production with HTTPS
}));

// Configure multer for handling file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

// Authentication middleware
const requireAuth = (req, res, next) => {
  if (req.session.userId) {
    next();
  } else {
    res.redirect('/login');
  }
};

const requireAdmin = (req, res, next) => {
  if (req.session.userId && req.session.isAdmin) {
    next();
  } else {
    res.status(403).json({ error: 'Admin access required' });
  }
};

// API key authentication middleware
const requireApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'] || req.query.api_key;
  
  if (!apiKey) {
    return res.status(401).json({ error: 'API key required' });
  }

  db.get("SELECT * FROM api_keys WHERE api_key = ?", [apiKey], (err, row) => {
    if (err || !row) {
      return res.status(401).json({ error: 'Invalid API key' });
    }
    req.apiKey = row;
    next();
  });
};

// Routes

// Login page
app.get('/login', (req, res) => {
  if (req.session.userId) {
    res.redirect('/');
  } else {
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>CatVTON Admin Login</title>
        <style>
          body { font-family: Arial, sans-serif; max-width: 400px; margin: 50px auto; padding: 20px; }
          .form-group { margin-bottom: 15px; }
          label { display: block; margin-bottom: 5px; }
          input { width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; }
          button { background: #007bff; color: white; padding: 10px 20px; border: none; border-radius: 4px; cursor: pointer; }
          .error { color: red; margin-top: 10px; }
        </style>
      </head>
      <body>
        <h2>CatVTON Admin Login</h2>
        <form method="POST" action="/login">
          <div class="form-group">
            <label>Username:</label>
            <input type="text" name="username" required>
          </div>
          <div class="form-group">
            <label>Password:</label>
            <input type="password" name="password" required>
          </div>
          <button type="submit">Login</button>
        </form>
        ${req.query.error ? `<div class="error">${req.query.error}</div>` : ''}
      </body>
      </html>
    `);
  }
});

// Login POST
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  
  db.get("SELECT * FROM users WHERE username = ?", [username], (err, user) => {
    if (err || !user) {
      return res.redirect('/login?error=Invalid credentials');
    }
    
    bcrypt.compare(password, user.password_hash, (err, match) => {
      if (err || !match) {
        return res.redirect('/login?error=Invalid credentials');
      }
      
      req.session.userId = user.id;
      req.session.username = user.username;
      req.session.isAdmin = user.is_admin;
      res.redirect('/');
    });
  });
});

// Logout
app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});

// Admin dashboard
app.get('/', requireAuth, (req, res) => {
  if (!req.session.isAdmin) {
    return res.status(403).send('Admin access required');
  }

  // Get API keys
  db.all("SELECT * FROM api_keys ORDER BY created_at DESC", (err, apiKeys) => {
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>CatVTON Admin Dashboard</title>
        <style>
          body { font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; }
          .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; }
          .section { margin-bottom: 30px; padding: 20px; border: 1px solid #ddd; border-radius: 8px; }
          .form-group { margin-bottom: 15px; }
          label { display: block; margin-bottom: 5px; font-weight: bold; }
          input { width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; }
          button { background: #007bff; color: white; padding: 10px 20px; border: none; border-radius: 4px; cursor: pointer; margin-right: 10px; }
          .delete-btn { background: #dc3545; }
          .api-key { background: #f8f9fa; padding: 10px; border-radius: 4px; font-family: monospace; margin: 10px 0; }
          .success { color: green; margin-top: 10px; }
          .error { color: red; margin-top: 10px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>CatVTON Admin Dashboard</h1>
          <div>
            Welcome, ${req.session.username} | 
            <a href="/logout">Logout</a>
          </div>
        </div>

        <div class="section">
          <h2>Create New API Key</h2>
          <form method="POST" action="/api-keys">
            <div class="form-group">
              <label>Key Name:</label>
              <input type="text" name="keyName" required placeholder="e.g., Production API Key">
            </div>
            <button type="submit">Create API Key</button>
          </form>
          ${req.query.success ? `<div class="success">${req.query.success}</div>` : ''}
          ${req.query.error ? `<div class="error">${req.query.error}</div>` : ''}
        </div>

        <div class="section">
          <h2>API Keys</h2>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>API Key</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${apiKeys.map(key => `
                <tr>
                  <td>${key.key_name}</td>
                  <td><div class="api-key">${key.api_key}</div></td>
                  <td>${new Date(key.created_at).toLocaleDateString()}</td>
                  <td>
                    <form method="POST" action="/api-keys/delete" style="display: inline;">
                      <input type="hidden" name="keyId" value="${key.id}">
                      <button type="submit" class="delete-btn" onclick="return confirm('Are you sure?')">Delete</button>
                    </form>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="section">
          <h2>API Usage</h2>
          <p>Use the API keys above to authenticate requests to the /tryon endpoint:</p>
          <div class="api-key">
            curl -X POST http://localhost:3000/tryon \\<br>
            &nbsp;&nbsp;-H "X-API-Key: YOUR_API_KEY" \\<br>
            &nbsp;&nbsp;-F "personImage=@person.jpg" \\<br>
            &nbsp;&nbsp;-F "clothImage=@cloth.jpg"
          </div>
        </div>
      </body>
      </html>
    `);
  });
});

// Create API key
app.post('/api-keys', requireAuth, (req, res) => {
  if (!req.session.isAdmin) {
    return res.redirect('/?error=Admin access required');
  }

  const { keyName } = req.body;
  const apiKey = crypto.randomBytes(32).toString('hex');

  db.run("INSERT INTO api_keys (key_name, api_key, created_by) VALUES (?, ?, ?)", 
    [keyName, apiKey, req.session.userId], (err) => {
    if (err) {
      res.redirect('/?error=Failed to create API key');
    } else {
      res.redirect('/?success=API key created successfully');
    }
  });
});

// Delete API key
app.post('/api-keys/delete', requireAuth, (req, res) => {
  if (!req.session.isAdmin) {
    return res.redirect('/?error=Admin access required');
  }

  const { keyId } = req.body;

  db.run("DELETE FROM api_keys WHERE id = ?", [keyId], (err) => {
    if (err) {
      res.redirect('/?error=Failed to delete API key');
    } else {
      res.redirect('/?success=API key deleted successfully');
    }
  });
});

// Try-on endpoint (now requires API key)
app.post('/tryon', requireApiKey, upload.fields([
  { name: 'personImage', maxCount: 1 },
  { name: 'clothImage', maxCount: 1 }
]), async (req, res) => {
  try {
    // Check if both required images are provided
    if (!req.files.personImage || !req.files.clothImage) {
      return res.status(400).json({
        error: 'Both personImage and clothImage are required'
      });
    }

    const personImage = req.files.personImage[0];
    const clothImage = req.files.clothImage[0];

    // Get optional parameters with defaults
    const {
      cloth_type = "upper",
      num_inference_steps = 60,
      guidance_scale = 2.5,
      seed = Math.floor(Math.random() * 10000), // Random seed between 0-9999
      show_type = "result only"
    } = req.body;

    // Connect to Gradio client
    const client = await Client.connect("https://synopsis-communist-common-highest.trycloudflare.com/");
    
    // Prepare the request
    const result = await client.predict("/submit_function", {
      person_image: {
        background: new Blob([personImage.buffer], { type: personImage.mimetype }),
        layers: [],
        composite: null
      },
      cloth_image: new Blob([clothImage.buffer], { type: clothImage.mimetype }),
      cloth_type,
      num_inference_steps: parseInt(num_inference_steps),
      guidance_scale: parseFloat(guidance_scale),
      seed: parseInt(seed),
      show_type
    });

    // Return the result
    res.json({
      success: true,
      data: result.data
    });

  } catch (error) {
    console.error('Error in try-on endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message
    });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Try-on API is running' });
});

// Start server
app.listen(port, () => {
  console.log(`Try-on API server running on http://localhost:${port}`);
  console.log(`Admin dashboard: http://localhost:${port}`);
});
