const express = require("express");
const { 
    loginTeacher, 
    getAssignmentReport,
    updateStudentMarks,
    updatePaperMarks,
    getPaperMarks
} = require("../controllers/authController");
const router = express.Router();

const sessionStore = require("../session/store");

// Login route
router.post("/login", loginTeacher);

// Report route
router.get("/report/:paperId", getAssignmentReport); 

// ⭐ NEW: Update student marks (Final marks entered by teacher)
router.post("/update-marks", updateStudentMarks);

// ⭐ NEW: Paper marks configuration routes
router.put("/paper-marks/:paperId", updatePaperMarks);
router.get("/paper-marks/:paperId", getPaperMarks);

module.exports = router;