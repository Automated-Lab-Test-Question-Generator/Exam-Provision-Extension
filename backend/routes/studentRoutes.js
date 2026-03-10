// routes/studentRoutes.js

const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');


// 1. Get List of Available Tests
router.get('/tests', studentController.getAvailableTests);

// 2. View Full Paper (Usually for Teacher/Admin or Debugging - keeps the original purpose)
router.get('/paper-view/:paperId', studentController.getFullPaperView);

// 3. Student Login (Handles basic validation and redirects/signals readiness for test)
router.post('/login', studentController.studentLogin);

// 🌟 NEW ROUTE: ASSIGN QUESTION AFTER LOGIN/SELECTION
// This route uses the core random assignment logic with the adjacency constraint.
router.post('/assign-question', studentController.getAssignedQuestion);

router.post('/check-system', studentController.checkSystemInUse);


module.exports = router;