// check_students.js

// Import the database connection instance
const db = require('./db/connection'); 

// The SQL query to retrieve all data from the students table
const query = `
    SELECT usn, system_number FROM students;
`;

console.log("--- Checking students table content ---");

db.all(query, [], (err, rows) => {
    if (err) {
        console.error("Error running query:", err.message);
        return;
    }
    
    if (rows.length === 0) {
        console.log("The students table is currently empty.");
    } else {
        console.table(rows); // Prints the data in a nice table format
    }

    // IMPORTANT: Close the database connection when done
    db.close((closeErr) => {
        if (closeErr) {
            console.error("Error closing database:", closeErr.message);
        } else {
            console.log("Database connection closed.");
        }
    });
});