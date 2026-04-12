const express = require("express");
const {
  loginTeacher,
  getAssignmentReport,
  updateStudentMarks,
  updatePaperMarks,
  getPaperMarks,
  resetStudentAttempt,
  markAsCrash,
} = require("../controllers/authController");
const router = express.Router();

const sessionStore = require("../session/store");

const requireTeacher = (req, res, next) => {
  if (!sessionStore.currentTeacherId) {
    return res.status(401).json({ error: "Not logged in" });
  }
  next();
};

// Login route
router.post("/login", loginTeacher);

// Apply middleware to all routes below
router.use(requireTeacher);

// Report route
router.get("/report/:paperId", getAssignmentReport);

// ⭐ NEW: Update student marks (Final marks entered by teacher)
router.post("/update-marks", updateStudentMarks);

// ⭐ NEW: Paper marks configuration routes
router.put("/paper-marks/:paperId", updatePaperMarks);
router.get("/paper-marks/:paperId", getPaperMarks);

// NEW: Reset student attempt
router.post("/reset-student", resetStudentAttempt);

// NEW: Mark student as crashed
router.post("/mark-crash", markAsCrash);

module.exports = router;
