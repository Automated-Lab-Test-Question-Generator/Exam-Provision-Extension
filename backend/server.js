// ⭐ CHANGE 1: Load environment variables first.
require('dotenv').config(); 

const express = require('express');
const cors = require('cors');
const db = require("./db/connection");
const path = require('path');

const app = express();

// ⭐ NEW CONFIG VARIABLES
// Get PORT from .env, default to 8000
const PORT = process.env.PORT || 8000; 

// Listen on all network interfaces (required for access outside localhost)
const HOST = '0.0.0.0'; 

// Get the CORS origin (the address where the student loads the frontend)
// Fallback to localhost:5173 if the .env file isn't loaded (for safety)
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173"; 


const teacherRoutes = require("./routes/authRoutes");
const studentRoutes = require('./routes/studentRoutes');
const { initializeTeachers } = require('./models/Teacher');

// ⭐ CHANGE 2: Use the environment variable for CORS origin
// This allows connections from the IP and port defined in FRONTEND_URL
app.use(cors({ origin: FRONTEND_URL, credentials: true })); 

app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));


initializeTeachers();

app.use("/api/teacher", teacherRoutes);

const paperRoutes = require('./routes/paperRoutes');
app.use('/api/paper', paperRoutes);
app.use('/api/student', studentRoutes);


// ⭐ CHANGE 3: Listen on the configured PORT and HOST (0.0.0.0)
app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
    console.log(`CORS allowed from: ${FRONTEND_URL}`);
});