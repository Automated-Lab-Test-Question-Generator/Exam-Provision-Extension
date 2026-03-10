const db = require("../db/connection");


const teachers = [
  { username: "Vishakh", password: "pass123" },
  { username: "Vijay", password: "abc123" }
];


function initializeTeachers() {
  teachers.forEach((t) => {
    db.run(
      `INSERT OR IGNORE INTO teachers (username, password)
       VALUES (?, ?)`,
      [t.username, t.password],
      (err) => {
        if (err) console.log();
      }
    );
  });

  // console.log(" Hardcoded teachers inserted");
}


function validateTeacherLogin(username, password, callback) {
  db.get(
    `SELECT * FROM teachers WHERE username = ? AND password = ?`,
    [username, password],
    (err, row) => {
      if (err) callback(err, null);
      else callback(null, row); 
    }
  );
}

module.exports = {initializeTeachers,validateTeacherLogin};
