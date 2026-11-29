const express = require('express');
const router = express.Router();
const { loginAdmin, registerAdmin } = require('../controllers/authController');

// Endpoint: POST /api/auth/register
router.post('/auth/register', registerAdmin);

// Endpoint: POST /api/auth/login
router.post('/auth/login', loginAdmin);

module.exports = router;