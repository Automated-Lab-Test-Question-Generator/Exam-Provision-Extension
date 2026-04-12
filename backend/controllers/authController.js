const { validateTeacherLogin } = require("../models/Teacher");
const sessionStore = require("../session/store");
const db = require("../db/connection");

let loginTeacher = (req, res) => {
  const { username, password } = req.body;

  validateTeacherLogin(username, password, (err, teacher) => {
    if (err) {
      return res.status(500).json({ message: "Database error" });
    }

    if (!teacher) {
      return res.status(401).json({ message: "Invalid username or password" });
    }

    sessionStore.currentTeacherId = teacher.id;
    sessionStore.currentTeacherUsername = teacher.username;

    return res.status(200).json({
      message: "Login successful",
      teacher: {
        id: teacher.id,
        username: teacher.username,
      },
    });
  });
};

async function fetchAllPaperQuestions(paperId) {
  const query = `
        SELECT id, part 
        FROM questions 
        WHERE paper_id = ?
        ORDER BY part ASC, id ASC;
    `;
  return new Promise((resolve, reject) => {
    db.all(query, [paperId], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Fetches the assignment records for the report
async function fetchAssignmentsReport(paperId) {
  const query = `
         SELECT 
         s.system_number,
         ps.usn,
         ps.q_changed_flag,
         ps.cheated_flag,
         ps.p1_original_question,
         ps.p2_original_question,
         ps.p1_changed_question,
         ps.p2_changed_question,
         ps.marks_during_exam,
         ps.marks_entered_by_teacher
         
     FROM papers_students ps
     INNER JOIN students s
         ON ps.usn = s.usn
         
     WHERE ps.paper_id = ?
     
     ORDER BY s.system_number ASC;
     `;

  return new Promise((resolve, reject) => {
    db.all(query, [paperId], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// --- CONTROLLER FUNCTIONS ---

let getAssignmentReport = async (req, res) => {
  const { paperId } = req.params;

  try {
    const configQuery = `SELECT total_marks, marks_deducted_on_change FROM papers WHERE id = ?`;

    db.get(configQuery, [paperId], (err, config) => {
      if (err) {
        // console.error("Async marks update failed to fetch config:", err.message);
        return; // Do not block or crash the main function
      }

      const totalMarks = config ? config.total_marks || 50 : 50;
      const deduction = config ? config.marks_deducted_on_change || 7 : 7;
      const marksIfChanged = totalMarks - deduction;

      // Use the single SQL UPDATE with CASE WHEN for safety and efficiency in one call.
      const updateQuery = `
                UPDATE papers_students
                SET marks_during_exam = CASE
                    WHEN q_changed_flag = 1 THEN ?
                    ELSE ?
                END
                WHERE paper_id = ? 
                  AND marks_during_exam IS NULL;
            `;

      db.run(updateQuery, [marksIfChanged, totalMarks, paperId], (err) => {
        if (err) {
          // console.error("Async marks update failed to run DB update:", err.message);
        }
        // Don't wait or resolve anything. The main function continues.
      });
    });

    const assignments = await fetchAssignmentsReport(paperId);

    // console.log("Raw assignments from DB:", JSON.stringify(assignments, null, 2));

    const report = assignments.map((row) => {
      const changedStatus = row.q_changed_flag === 1 ? "Yes" : "-";
      const cheatedStatus = row.cheated_flag === 1 ? "Yes" : "-";

      // console.log(`Row for ${row.usn}: marks_during_exam = ${row.marks_during_exam}, marks_entered_by_teacher = ${row.marks_entered_by_teacher}`);

      return {
        system_number: row.system_number,
        usn: row.usn,
        p1_question: row.p1_original_question,
        p2_question: row.p2_original_question,
        changed: changedStatus,
        p1_changed_question: row.p1_changed_question,
        p2_changed_question: row.p2_changed_question,
        marks_during_exam: row.marks_during_exam,
        marks_entered_by_teacher: row.marks_entered_by_teacher,
        cheated: cheatedStatus,
      };
    });

    // console.log("Final report:", JSON.stringify(report, null, 2));

    // Also get paper title
    const titleQuery = `SELECT title FROM papers WHERE id = ?`;
    db.get(titleQuery, [paperId], (err, paper) => {
      const paperTitle = paper ? paper.title : "Assignment Report";
      return res.json({ report, paperTitle });
    });
  } catch (error) {
    // console.error("Error generating report:", error.message);
    res.status(500).json({ message: "Failed to generate report." });
  }
};

let getPaperTitle = (req, res) => {
  const { paperId } = req.params;
  const query = `SELECT title FROM papers WHERE id = ?;`;
  db.get(query, [paperId], (err, row) => {
    if (err)
      return res.status(500).json({ message: "Error fetching paper title." });
    if (!row) return res.status(404).json({ message: "Paper not found." });
    return res.json({ title: row.title });
  });
};

// ⭐ NEW: Update student marks (Final marks entered by teacher)
let updateStudentMarks = (req, res) => {
  const { paperId, usn, marks } = req.body;

  if (!paperId || !usn || marks === undefined) {
    return res
      .status(400)
      .json({ message: "Missing required fields: paperId, usn, or marks." });
  }

  const marksValue = parseInt(marks, 10);
  if (isNaN(marksValue) || marksValue < 0) {
    return res
      .status(400)
      .json({ message: "Invalid marks value. Must be a non-negative number." });
  }

  const query = `
        UPDATE papers_students
        SET marks_entered_by_teacher = ?
        WHERE paper_id = ? AND usn = ?
    `;

  db.run(query, [marksValue, paperId, usn], function (err) {
    if (err) {
      // console.error("Error updating marks:", err.message);
      return res.status(500).json({ message: "Failed to update marks." });
    }

    if (this.changes === 0) {
      return res.status(404).json({ message: "Student record not found." });
    }

    return res.json({
      success: true,
      message: "Marks updated successfully.",
      marks: marksValue,
    });
  });
};

// ⭐ NEW: Update paper marks configuration (total_marks and marks_deducted_on_change)
let updatePaperMarks = (req, res) => {
  const { paperId } = req.params;
  const { totalMarks, marksDeductedOnChange } = req.body;

  if (
    !paperId ||
    totalMarks === undefined ||
    marksDeductedOnChange === undefined
  ) {
    return res.status(400).json({
      message:
        "Missing required fields: paperId, totalMarks, or marksDeductedOnChange.",
    });
  }

  const total = parseInt(totalMarks, 10);
  const deduction = parseInt(marksDeductedOnChange, 10);

  if (isNaN(total) || isNaN(deduction) || total < 0 || deduction < 0) {
    return res
      .status(400)
      .json({ message: "Invalid marks values. Must be non-negative numbers." });
  }

  const query = `
        UPDATE papers
        SET total_marks = ?,
            marks_deducted_on_change = ?
        WHERE id = ?
    `;

  db.run(query, [total, deduction, paperId], function (err) {
    if (err) {
      // console.error("Error updating paper marks:", err.message);
      return res
        .status(500)
        .json({ message: "Failed to update paper marks configuration." });
    }

    if (this.changes === 0) {
      return res.status(404).json({ message: "Paper not found." });
    }

    return res.json({
      success: true,
      message: "Paper marks configuration updated successfully.",
      totalMarks: total,
      marksDeductedOnChange: deduction,
    });
  });
};

// ⭐ NEW: Get paper marks configuration
let getPaperMarks = (req, res) => {
  const { paperId } = req.params;

  const query = `
        SELECT total_marks, marks_deducted_on_change
        FROM papers
        WHERE id = ?
    `;

  db.get(query, [paperId], (err, row) => {
    if (err) {
      // console.error("Error fetching paper marks:", err.message);
      return res
        .status(500)
        .json({ message: "Failed to fetch paper marks configuration." });
    }

    if (!row) {
      return res.status(404).json({ message: "Paper not found." });
    }

    return res.json({
      success: true,
      totalMarks: row.total_marks || 50,
      marksDeductedOnChange: row.marks_deducted_on_change || 7,
    });
  });
};

// NEW: Reset student attempt
let resetStudentAttempt = (req, res) => {
  const { paperId, usn } = req.body;

  if (!paperId || !usn) {
    return res.status(400).json({ message: "Missing paperId or usn." });
  }

  // Check if teacher is logged in
  const teacherId = sessionStore.currentTeacherId;
  if (!teacherId) {
    return res.status(401).json({ message: "Not logged in" });
  }

  // Verify teacher owns this paper
  db.get(
    "SELECT id FROM papers WHERE id = ? AND teacher_id = ?",
    [paperId, teacherId],
    (err, paper) => {
      if (err) {
        return res.status(500).json({ message: "Database error." });
      }
      if (!paper) {
        return res.status(403).json({
          message: "Unauthorized: Paper not found or doesn't belong to you.",
        });
      }

      // Reset the student's attempt
      const resetQuery = `
          UPDATE papers_students
          SET cheated_flag = 0,
              attempt_start_time = NULL
          WHERE paper_id = ? AND usn = ?
      `;

      db.run(resetQuery, [paperId, usn], function (err) {
        if (err) {
          return res
            .status(500)
            .json({ message: "Failed to reset student attempt." });
        }

        if (this.changes === 0) {
          return res
            .status(404)
            .json({ message: "Student not found for this paper." });
        }

        return res.json({
          success: true,
          message:
            "Student reset successfully. They can now rejoin with the same question.",
        });
      });
    },
  );
};

// NEW: Mark student as crashed
let markAsCrash = (req, res) => {
  const { paperId, usn } = req.body;

  if (!paperId || !usn) {
    return res.status(400).json({ message: "Missing paperId or usn." });
  }

  // Check if teacher is logged in
  const teacherId = sessionStore.currentTeacherId;
  if (!teacherId) {
    return res.status(401).json({ message: "Not logged in" });
  }

  // Verify teacher owns this paper
  db.get(
    "SELECT id FROM papers WHERE id = ? AND teacher_id = ?",
    [paperId, teacherId],
    (err, paper) => {
      if (err) {
        return res.status(500).json({ message: "Database error." });
      }
      if (!paper) {
        return res.status(403).json({
          message: "Unauthorized: Paper not found or doesn't belong to you.",
        });
      }

      // Mark student as crashed and reset attempt time
      const crashQuery = `
        UPDATE papers_students
        SET crashed_flag = 1,
            attempt_start_time = NULL
        WHERE paper_id = ? AND usn = ?
    `;

      db.run(crashQuery, [paperId, usn], function (err) {
        if (err) {
          return res
            .status(500)
            .json({ message: "Failed to mark student as crashed." });
        }

        if (this.changes === 0) {
          return res
            .status(404)
            .json({ message: "Student not found for this paper." });
        }

        return res.json({
          success: true,
          message:
            "Student marked as crashed. They can now rejoin with the same question.",
        });
      });
    },
  );
};

module.exports = {
  loginTeacher,
  getAssignmentReport,
  getPaperTitle,
  updateStudentMarks,
  updatePaperMarks,
  getPaperMarks,
  resetStudentAttempt,
  markAsCrash,
};
