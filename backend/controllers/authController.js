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
         ps.cheat_reason,
         ps.attempt_start_time,
         ps.p1_original_question,
         ps.p2_original_question,
         ps.p3_original_question,
         ps.p4_original_question,
         ps.p1_changed_question,
         ps.p2_changed_question,
         ps.p3_changed_question,
         ps.p4_changed_question,
         ps.marks_during_exam,
         ps.marks_entered_by_teacher,
         (SELECT COUNT(*) FROM student_phase_marks spm2
          WHERE spm2.paper_id = ps.paper_id
            AND spm2.usn = ps.usn
            AND spm2.marks_awarded IS NOT NULL) AS phase_marks_saved_count
         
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

      return {
        system_number: row.system_number,
        usn: row.usn,
        changed: changedStatus,
        q_changed_flag: row.q_changed_flag,
        cheated: cheatedStatus,
        cheat_reason: row.cheat_reason || null,
        attempt_start_time: row.attempt_start_time || null,
        marks_during_exam: row.marks_during_exam,
        marks_entered_by_teacher: row.marks_entered_by_teacher,
        p1_question: row.p1_original_question,
        p2_question: row.p2_original_question,
        p3_question: row.p3_original_question,
        p4_question: row.p4_original_question,
        p1_changed_question: row.p1_changed_question,
        p2_changed_question: row.p2_changed_question,
        p3_changed_question: row.p3_changed_question,
        p4_changed_question: row.p4_changed_question,
        has_phase_marks:
          row.phase_marks_saved_count != null &&
          row.phase_marks_saved_count > 0,
      };
    });

    const paperInfoQuery = `
      SELECT title, paper_type, total_marks, marks_deducted_on_change
      FROM papers WHERE id = ?`;
    db.get(paperInfoQuery, [paperId], (err, paper) => {
      const paperTitle = paper ? paper.title : "Assignment Report";
      const numParts = paper ? paper.paper_type || 2 : 2;
      const totalMarks = paper ? paper.total_marks ?? 50 : 50;
      const marksDeductedOnChange = paper
        ? paper.marks_deducted_on_change ?? 7
        : 7;
      return res.json({
        report,
        paperTitle,
        numParts,
        totalMarks,
        marksDeductedOnChange,
      });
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
              crashed_flag = 0,
              attempt_start_time = NULL,
              cheat_reason = NULL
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

let getPaperPhases = (req, res) => {
  const { paperId } = req.params;
  const teacherId = sessionStore.currentTeacherId;

  db.get(
    "SELECT id FROM papers WHERE id = ? AND teacher_id = ?",
    [paperId, teacherId],
    (err, paper) => {
      if (err) return res.status(500).json({ message: "DB error." });
      if (!paper)
        return res.status(403).json({ message: "Unauthorized or not found." });

      db.all(
        `SELECT id, phase_name, max_marks, deduct_on_change FROM paper_mark_phases WHERE paper_id = ? ORDER BY id ASC`,
        [paperId],
        (e2, rows) => {
          if (e2) return res.status(500).json({ message: "DB error." });
          return res.json({ phases: rows || [] });
        },
      );
    },
  );
};

let savePaperPhases = (req, res) => {
  const { paperId, phases } = req.body;

  if (!paperId || !Array.isArray(phases)) {
    return res
      .status(400)
      .json({ message: "Missing paperId or phases array." });
  }

  const teacherId = sessionStore.currentTeacherId;

  db.get(
    "SELECT id FROM papers WHERE id = ? AND teacher_id = ?",
    [paperId, teacherId],
    (err, paper) => {
      if (err) return res.status(500).json({ message: "DB error." });
      if (!paper)
        return res.status(403).json({ message: "Unauthorized or not found." });

      db.serialize(() => {
        db.run(`DELETE FROM student_phase_marks WHERE paper_id = ?`, [
          paperId,
        ]);
        db.run(
          `DELETE FROM paper_mark_phases WHERE paper_id = ?`,
          [paperId],
          (delErr) => {
            if (delErr)
              return res
                .status(500)
                .json({ message: "Failed to clear existing phases." });

            if (phases.length === 0) {
              return res.json({ success: true, phases: [] });
            }

            const stmt = db.prepare(
              `INSERT INTO paper_mark_phases (paper_id, phase_name, max_marks, deduct_on_change) VALUES (?, ?, ?, ?)`,
            );

            for (const p of phases) {
              const max = parseInt(p.max_marks, 10);
              if (isNaN(max) || max < 0) {
                stmt.finalize();
                return res
                  .status(400)
                  .json({ message: "Invalid max_marks in phases." });
              }
              stmt.run([
                paperId,
                String(p.phase_name || "").trim() || "Phase",
                max,
                p.deduct_on_change ? 1 : 0,
              ]);
            }

            stmt.finalize((finErr) => {
              if (finErr)
                return res
                  .status(500)
                  .json({ message: "Failed to save phases." });
              return res.json({ success: true });
            });
          },
        );
      });
    },
  );
};

let saveStudentPhaseMarks = (req, res) => {
  const { paperId, usn, phaseMarks } = req.body;

  if (!paperId || !usn || !Array.isArray(phaseMarks)) {
    return res.status(400).json({ message: "Missing required fields." });
  }

  const teacherId = sessionStore.currentTeacherId;

  db.get(
    "SELECT id FROM papers WHERE id = ? AND teacher_id = ?",
    [paperId, teacherId],
    (ownErr, paperRow) => {
      if (ownErr) return res.status(500).json({ message: "DB error." });
      if (!paperRow)
        return res.status(403).json({ message: "Unauthorized." });

      db.all(
        `SELECT id, max_marks, phase_name FROM paper_mark_phases WHERE paper_id = ?`,
        [paperId],
        (err, phases) => {
          if (err)
            return res.status(500).json({ message: "DB error fetching phases." });

          const phaseMap = {};
          phases.forEach((p) => {
            phaseMap[p.id] = p;
          });

          db.get(
            `SELECT q_changed_flag FROM papers_students WHERE paper_id = ? AND usn = ?`,
            [paperId, usn],
            (err2, studentRow) => {
              if (err2) return res.status(500).json({ message: "DB error." });
              if (!studentRow)
                return res.status(404).json({ message: "Student not found." });

              let grandTotal = 0;
              const toInsert = [];

              for (const pm of phaseMarks) {
                const phase = phaseMap[pm.phase_id];
                if (!phase) continue;

                let awarded = parseInt(pm.marks_awarded, 10);
                if (isNaN(awarded) || awarded < 0) {
                  return res.status(400).json({
                    message: `Invalid marks for "${phase.phase_name || "phase"}".`,
                  });
                }
                if (awarded > phase.max_marks) {
                  return res.status(400).json({
                    message: `Marks for "${phase.phase_name || "phase"}" cannot exceed ${phase.max_marks}.`,
                  });
                }

                grandTotal += awarded;
                toInsert.push([paperId, usn, pm.phase_id, awarded]);
              }

              if (toInsert.length === 0) {
                return res
                  .status(400)
                  .json({ message: "No valid phase marks to save." });
              }

              db.get(
                `SELECT marks_deducted_on_change FROM papers WHERE id = ?`,
                [paperId],
                (err3, prow) => {
                  const changed = studentRow.q_changed_flag === 1;
                  const deduction =
                    changed && prow
                      ? parseInt(prow.marks_deducted_on_change, 10) || 0
                      : 0;
                  const finalTotal = Math.max(0, grandTotal - deduction);

                  const stmt = db.prepare(`
                    INSERT INTO student_phase_marks (paper_id, usn, phase_id, marks_awarded)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(paper_id, usn, phase_id) DO UPDATE SET
                      marks_awarded = excluded.marks_awarded
                  `);

                  toInsert.forEach((rowIns) => stmt.run(rowIns));

                  stmt.finalize((finErr) => {
                    if (finErr)
                      return res
                        .status(500)
                        .json({ message: "Failed to save phase marks." });

                    db.run(
                      `UPDATE papers_students SET marks_entered_by_teacher = ? WHERE paper_id = ? AND usn = ?`,
                      [finalTotal, paperId, usn],
                      (upErr) => {
                        if (upErr)
                          return res
                            .status(500)
                            .json({ message: "Failed to update total marks." });

                        return res.json({
                          success: true,
                          grandTotal: finalTotal,
                          rawSum: grandTotal,
                          deductionApplied: deduction > 0,
                        });
                      },
                    );
                  });
                },
              );
            },
          );
        },
      );
    },
  );
};

let getStudentPhaseMarks = (req, res) => {
  const { paperId, usn } = req.params;
  const teacherId = sessionStore.currentTeacherId;

  db.get(
    "SELECT id FROM papers WHERE id = ? AND teacher_id = ?",
    [paperId, teacherId],
    (err, paper) => {
      if (err) return res.status(500).json({ message: "DB error." });
      if (!paper)
        return res.status(403).json({ message: "Unauthorized or not found." });

      db.all(
        `SELECT spm.phase_id, spm.marks_awarded, pmp.phase_name, pmp.max_marks, pmp.deduct_on_change
         FROM student_phase_marks spm
         JOIN paper_mark_phases pmp ON spm.phase_id = pmp.id
         WHERE spm.paper_id = ? AND spm.usn = ?
         ORDER BY pmp.id ASC`,
        [paperId, usn],
        (e2, rows) => {
          if (e2) return res.status(500).json({ message: "DB error." });
          return res.json({ phaseMarks: rows || [] });
        },
      );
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
  getPaperPhases,
  savePaperPhases,
  saveStudentPhaseMarks,
  getStudentPhaseMarks,
  resetStudentAttempt,
  markAsCrash,
};
