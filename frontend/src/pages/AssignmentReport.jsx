// AssignmentReport.js

import React, { useState, useEffect } from "react";
import axios from "axios";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

const AssignmentReport = () => {
    const { paperId } = useParams();
    const navigate = useNavigate();
    const [report, setReport] = useState([]);
    const [loading, setLoading] = useState(true);
    const [paperTitle, setPaperTitle] = useState("");
    const [editingMarks, setEditingMarks] = useState({}); // Track which cells are being edited
    const [tempMarks, setTempMarks] = useState({}); // Temporary marks values during editing

    const BASE_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
    const API_URL = `${BASE_URL}/api/teacher`;

    useEffect(() => {
        const fetchReport = async () => {
            try {
                const res = await axios.get(`${API_URL}/report/${paperId}`);
                setReport(res.data.report || []);
                
                if (res.data.paperTitle) {
                    setPaperTitle(res.data.paperTitle);
                } else {
                    try {
                        const paperRes = await axios.get(`${BASE_URL}/api/paper/${paperId}`);
                        setPaperTitle(paperRes.data.title || "Assignment");
                    } catch (paperErr) {
                        setPaperTitle("Assignment");
                    }
                }
            } catch (err) {
                toast.error("Failed to load report");
            } finally {
                setLoading(false);
            }
        };

        fetchReport();
    }, [paperId, API_URL]);

    // Helper function to render the "Changed?" or "Cheated?" status clearly
    const renderStatus = (status) => {
        const isYes = status === 'Yes';
        return isYes ? (
            <span className="font-bold text-red-600">Yes</span>
        ) : (
            <span className="text-gray-500">-</span>
        );
    };

    // Handle marks update
    const handleMarksEdit = (usn, currentMarks) => {
        setEditingMarks(prev => ({ ...prev, [usn]: true }));
        setTempMarks(prev => ({ ...prev, [usn]: currentMarks || '' }));
    };

    const handleMarksSave = async (usn) => {
        const marks = tempMarks[usn];
        
        if (marks === '' || marks === null || marks === undefined) {
            toast.error("Please enter a valid marks value");
            return;
        }

        const marksValue = parseInt(marks, 10);
        if (isNaN(marksValue) || marksValue < 0) {
            toast.error("Marks must be a non-negative number");
            return;
        }

        try {
            await axios.post(`${API_URL}/update-marks`, {
                paperId: parseInt(paperId, 10),
                usn: usn,
                marks: marksValue
            });

            // Update local state
            setReport(prevReport => 
                prevReport.map(row => 
                    row.usn === usn 
                        ? { ...row, marks_entered_by_teacher: marksValue }
                        : row
                )
            );

            setEditingMarks(prev => ({ ...prev, [usn]: false }));
            toast.success("Marks updated successfully");
        } catch (error) {
            toast.error("Failed to update marks");
            // console.error("Error updating marks:", error);
        }
    };

    const handleMarksCancel = (usn) => {
        setEditingMarks(prev => ({ ...prev, [usn]: false }));
        setTempMarks(prev => ({ ...prev, [usn]: '' }));
    };

    const handleTempMarksChange = (usn, value) => {
        setTempMarks(prev => ({ ...prev, [usn]: value }));
    };

    // CSV Export Function - Updated with marks columns
    const exportReportToCSV = () => {
        if (report.length === 0) {
            toast.info("No data to export.");
            return;
        }

        // Updated headers to include all columns
        const headers = [
            "System No.",
            "USN",
            "Part 1 Original Question No.",
            "Part 2 Original Question No.",
            "Changed?",
            "Part 1 Changed Question No.",
            "Part 2 Changed Question No.",
            "Marks During Exam",
            "Final Marks",
            "Cheated?",
        ];

        const csvRows = report.map(row => [
            row.system_number,
            row.usn,
            row.p1_question || "-",
            row.p2_question || "-",
            row.changed,
            row.p1_changed_question || "-",
            row.p2_changed_question || "-",
            row.marks_during_exam || "-",
            row.marks_entered_by_teacher || "-",
            row.cheated,
        ].join(','));

        const csvContent = [
            headers.join(','),
            ...csvRows
        ].join('\n');

        const sanitizedTitle = (paperTitle || "Assignment").replace(/[^a-z0-9]/gi, '_');
        const link = document.createElement("a");
        const dataUrl = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvContent);
        
        link.setAttribute("href", dataUrl);
        link.setAttribute("download", `${sanitizedTitle}_Report.csv`); 
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        toast.success("Report downloaded successfully!");
    };

    return (
        <div className="min-h-screen w-full px-10 py-8">
            <button
                onClick={() => navigate("/dashboard")}
                className="mb-6 bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600 transition duration-150"
            >
                &larr; Back to Dashboard
            </button>

            <h1 className="text-3xl font-bold mb-6 text-center text-purple-700">Student Assignment Report</h1>

            {loading ? (
                <p className="text-center text-xl text-gray-600">Loading data...</p>
            ) : report.length === 0 ? (
                <p className="text-center text-xl text-gray-500">No students have started this test yet.</p>
            ) : (
                <div className="flex flex-col">
                    <div className="flex justify-end mb-4">
                        <button
                            onClick={exportReportToCSV}
                            className="bg-green-600 text-white px-6 py-2 rounded-lg font-semibold shadow-md hover:bg-green-700 transition duration-150 flex items-center"
                        >
                            Download CSV
                        </button>
                    </div>
                    <div className="overflow-x-auto shadow-2xl rounded-xl">
                        <table className="w-full border-collapse bg-white text-sm">
                            <thead className="bg-purple-600 text-white shadow-md">
                                <tr>
                                    <th className="p-3 text-left rounded-tl-xl">System No.</th>
                                    <th className="p-3 text-left">USN</th>
                                    <th className="p-3 text-center">Part 1 Original Q.No.</th>
                                    <th className="p-3 text-center">Part 2 Original Q.No.</th>
                                    <th className="p-3 text-center">Changed?</th>
                                    <th className="p-3 text-center">Part 1 Changed Q.No.</th>
                                    <th className="p-3 text-center">Part 2 Changed Q.No.</th>
                                    <th className="p-3 text-center">Marks During Exam</th>
                                    <th className="p-3 text-center">Final Marks</th>
                                    <th className="p-3 text-center rounded-tr-xl">Cheated?</th>
                                </tr>
                            </thead>
                            <tbody>
                                {report.map((row, idx) => (
                                    <tr 
                                        key={idx} 
                                        className={`border-b ${idx % 2 === 0 ? 'bg-white' : 'bg-purple-50'} hover:bg-purple-100 transition duration-100`}
                                    >
                                        <td className="p-2 font-semibold text-purple-800">{row.system_number}</td>
                                        <td className="p-2">{row.usn}</td>
                                        <td className="p-2 text-center font-mono font-bold text-base">{row.p1_question || "-"}</td>
                                        <td className="p-2 text-center font-mono font-bold text-base">{row.p2_question || "-"}</td>
                                        <td className="p-2 text-center text-sm">
                                            {renderStatus(row.changed)}
                                        </td>
                                        <td className="p-2 text-center font-mono font-bold text-base text-blue-600">
                                            {row.p1_changed_question || "-"}
                                        </td>
                                        <td className="p-2 text-center font-mono font-bold text-base text-blue-600">
                                            {row.p2_changed_question || "-"}
                                        </td>
                                        <td className="p-2 text-center font-semibold text-green-700">
                                            {row.marks_during_exam || "-"}
                                        </td>
                                        <td className="p-2 text-center">
                                            {editingMarks[row.usn] ? (
                                                <div className="flex items-center justify-center gap-2">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={tempMarks[row.usn] || ''}
                                                        onChange={(e) => handleTempMarksChange(row.usn, e.target.value)}
                                                        className="w-16 px-2 py-1 border rounded focus:ring-2 focus:ring-purple-500 text-center"
                                                        autoFocus
                                                    />
                                                    <button
                                                        onClick={() => handleMarksSave(row.usn)}
                                                        className="text-green-600 hover:text-green-800 font-bold"
                                                        title="Save"
                                                    >
                                                        ✓
                                                    </button>
                                                    <button
                                                        onClick={() => handleMarksCancel(row.usn)}
                                                        className="text-red-600 hover:text-red-800 font-bold"
                                                        title="Cancel"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ) : (
                                                <div
                                                    onClick={() => handleMarksEdit(row.usn, row.marks_entered_by_teacher)}
                                                    className="cursor-pointer hover:bg-purple-100 px-2 py-1 rounded font-semibold text-purple-700"
                                                    title="Click to edit"
                                                >
                                                    {row.marks_entered_by_teacher || "-"}
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-2 text-center text-sm">
                                            {renderStatus(row.cheated)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AssignmentReport;