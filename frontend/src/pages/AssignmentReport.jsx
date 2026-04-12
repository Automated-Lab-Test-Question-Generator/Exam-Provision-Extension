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
  const [isAutoRefreshOn, setIsAutoRefreshOn] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(Date.now());
  const [secondsAgo, setSecondsAgo] = useState(0);

  const BASE_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
  const API_URL = `${BASE_URL}/api/teacher`;

  // Handle student reset
  const handleResetStudent = async (usn) => {
    if (
      !window.confirm(
        `Are you sure you want to reset student ${usn}? This will clear their cheated flag and allow them to rejoin.`,
      )
    ) {
      return;
    }

    try {
      await axios.post(`${API_URL}/reset-student`, {
        paperId: parseInt(paperId, 10),
        usn: usn,
      });

      // Update local state: set cheated to "-"
      setReport((prevReport) =>
        prevReport.map((row) =>
          row.usn === usn ? { ...row, cheated: "-" } : row,
        ),
      );

      toast.success(
        "Student reset successfully. They can now rejoin with the same question.",
      );
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to reset student");
    }
  };

  // Handle mark as crash
  const handleMarkAsCrash = async (usn) => {
    if (
      !window.confirm(
        `Are you sure you want to mark student ${usn} as crashed? This will allow them to rejoin with the same question.`,
      )
    ) {
      return;
    }

    try {
      await axios.post(`${API_URL}/mark-crash`, {
        paperId: parseInt(paperId, 10),
        usn: usn,
      });

      toast.success(
        "Student marked as crashed. They can now rejoin with the same question.",
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Failed to mark student as crashed",
      );
    }
  };

  const fetchReport = React.useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/report/${paperId}`);
      setReport(res.data.report || []);
      setLastUpdated(Date.now());
      setSecondsAgo(0);

      if (res.data.paperTitle) {
        setPaperTitle(res.data.paperTitle);
      } else {
        try {
          const paperRes = await axios.get(
            `${BASE_URL}/api/paper/${paperId}`,
          );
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
  }, [paperId, API_URL, BASE_URL]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  useEffect(() => {
    let interval;
    if (isAutoRefreshOn) {
      interval = setInterval(() => {
        fetchReport();
      }, 15000);
    }
    return () => clearInterval(interval);
  }, [isAutoRefreshOn, fetchReport]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsAgo(Math.floor((Date.now() - lastUpdated) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [lastUpdated]);

  // Helper function to render the "Changed?" or "Cheated?" status clearly
  const renderStatus = (status) => {
    const isYes = status === "Yes";
    return isYes ? (
      <span className="font-bold text-red-600">Yes</span>
    ) : (
      <span className="text-gray-500">-</span>
    );
  };

  // Handle marks update
  const handleMarksEdit = (usn, currentMarks) => {
    setEditingMarks((prev) => ({ ...prev, [usn]: true }));
    setTempMarks((prev) => ({ ...prev, [usn]: currentMarks || "" }));
  };

  const handleMarksSave = async (usn) => {
    const marks = tempMarks[usn];

    if (marks === "" || marks === null || marks === undefined) {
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
        marks: marksValue,
      });

      // Update local state
      setReport((prevReport) =>
        prevReport.map((row) =>
          row.usn === usn
            ? { ...row, marks_entered_by_teacher: marksValue }
            : row,
        ),
      );

      setEditingMarks((prev) => ({ ...prev, [usn]: false }));
      toast.success("Marks updated successfully");
    } catch (error) {
      toast.error("Failed to update marks");
      // console.error("Error updating marks:", error);
    }
  };

  const handleMarksCancel = (usn) => {
    setEditingMarks((prev) => ({ ...prev, [usn]: false }));
    setTempMarks((prev) => ({ ...prev, [usn]: "" }));
  };

  const handleTempMarksChange = (usn, value) => {
    setTempMarks((prev) => ({ ...prev, [usn]: value }));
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

    const csvRows = report.map((row) =>
      [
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
        row.cheat_reason || "-",
      ].join(","),
    );

    const csvContent = [headers.join(","), ...csvRows].join("\n");

    const sanitizedTitle = (paperTitle || "Assignment").replace(
      /[^a-z0-9]/gi,
      "_",
    );
    const link = document.createElement("a");
    const dataUrl =
      "data:text/csv;charset=utf-8," + encodeURIComponent(csvContent);

    link.setAttribute("href", dataUrl);
    link.setAttribute("download", `${sanitizedTitle}_Report.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("Report downloaded successfully!");
  };

  return (
    <div className="min-h-screen w-full px-10 py-8 bg-slate-50 dark:bg-slate-900 transition-colors duration-300">
      <button
        onClick={() => navigate("/dashboard")}
        className="mb-6 bg-slate-600 dark:bg-slate-700 text-white px-5 py-2 rounded-xl shadow hover:bg-slate-700 dark:hover:bg-slate-600 transition duration-200"
      >
        &larr; Back to Dashboard
      </button>

      <h1 className="text-4xl font-extrabold mb-8 text-center text-indigo-700 dark:text-indigo-400 drop-shadow-sm">
        Student Assignment Report
      </h1>

      {loading ? (
        <p className="text-center text-xl text-gray-600">Loading data...</p>
      ) : report.length === 0 ? (
        <p className="text-center text-xl text-gray-500">
          No students have started this test yet.
        </p>
      ) : (
        <div className="flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setIsAutoRefreshOn(!isAutoRefreshOn)}
                className={`px-5 py-2 rounded-xl font-semibold shadow-md transition duration-200 ${isAutoRefreshOn ? "bg-emerald-100 text-emerald-800 border-2 border-emerald-500 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700"}`}
              >
                Auto-refresh: {isAutoRefreshOn ? "ON" : "OFF"}
              </button>
              <span className="text-sm text-slate-600 dark:text-slate-400 font-medium">Last updated: {secondsAgo}s ago</span>
            </div>
            <button
              onClick={exportReportToCSV}
              className="bg-indigo-600 dark:bg-indigo-500 text-white px-6 py-2 rounded-xl font-semibold shadow-lg hover:bg-indigo-700 dark:hover:bg-indigo-400 transition duration-200 flex items-center"
            >
              Download CSV
            </button>
          </div>
          <div className="overflow-x-auto shadow-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
            <table className="w-full border-collapse text-sm text-slate-800 dark:text-slate-200">
              <thead className="bg-indigo-600 dark:bg-indigo-900 text-white shadow-sm">
                <tr>
                  <th className="p-4 text-left rounded-tl-2xl">System No.</th>
                  <th className="p-3 text-left">USN</th>
                  <th className="p-3 text-center">Part 1 Original Q.No.</th>
                  <th className="p-3 text-center">Part 2 Original Q.No.</th>
                  <th className="p-3 text-center">Changed?</th>
                  <th className="p-4 text-center">Part 1 Changed Q.No.</th>
                  <th className="p-4 text-center">Part 2 Changed Q.No.</th>
                  <th className="p-4 text-center">Marks During Exam</th>
                  <th className="p-4 text-center">Final Marks</th>
                  <th className="p-4 text-center">Cheated?</th>
                  <th className="p-4 text-center rounded-tr-2xl">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {report.map((row, idx) => (
                  <tr
                    key={idx}
                    className={`${idx % 2 === 0 ? "bg-white dark:bg-slate-800" : "bg-slate-50 dark:bg-slate-800/60"} hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors duration-150`}
                  >
                    <td className="p-3 font-semibold text-indigo-800 dark:text-indigo-300">
                      {row.system_number}
                    </td>
                    <td className="p-2">{row.usn}</td>
                    <td className="p-3 font-mono font-bold text-base text-center">
                      {row.p1_question || "-"}
                    </td>
                    <td className="p-3 font-mono font-bold text-base text-center">
                      {row.p2_question || "-"}
                    </td>
                    <td className="p-3 text-center text-sm">
                      {renderStatus(row.changed)}
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-base text-sky-600 dark:text-sky-400">
                      {row.p1_changed_question || "-"}
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-base text-sky-600 dark:text-sky-400">
                      {row.p2_changed_question || "-"}
                    </td>
                    <td className="p-3 text-center font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.marks_during_exam || "-"}
                    </td>
                    <td className="p-3 text-center">
                      {editingMarks[row.usn] ? (
                        <div className="flex items-center justify-center gap-2">
                          <input
                            type="number"
                            min="0"
                            value={tempMarks[row.usn] || ""}
                            onChange={(e) =>
                              handleTempMarksChange(row.usn, e.target.value)
                            }
                            className="w-16 px-2 py-1 border rounded focus:ring-2 focus:ring-purple-500 text-center"
                            autoFocus
                          />
                          <button
                            onClick={() => handleMarksSave(row.usn)}
                            className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 font-bold"
                            title="Save"
                          >
                            ✓
                          </button>
                          <button
                            onClick={() => handleMarksCancel(row.usn)}
                            className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 font-bold"
                            title="Cancel"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={() =>
                            handleMarksEdit(
                              row.usn,
                              row.marks_entered_by_teacher,
                            )
                          }
                          className="cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-600 px-3 py-1.5 rounded font-semibold text-indigo-700 dark:text-indigo-300 transition-colors"
                          title="Click to edit"
                        >
                          {row.marks_entered_by_teacher || "-"}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center text-sm font-medium">
                      {row.cheated === "-" || row.cheated.startsWith("Yes") ? (
                        <span className={`${row.cheated.startsWith("Yes") ? "text-rose-600 dark:text-rose-400 font-bold" : "text-slate-500 dark:text-slate-400"}`}>
                          {row.cheated}
                        </span>
                      ) : renderStatus(row.cheated)}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex gap-2 justify-center">
                        {(row.cheated === "Yes" || row.attempt_start_time) && (
                          <button
                            onClick={() => handleResetStudent(row.usn)}
                            className="bg-blue-500 text-white px-3 py-1 rounded text-sm hover:bg-blue-600 transition-colors"
                            title="Reset student attempt"
                          >
                            Reset
                          </button>
                        )}
                        {row.attempt_start_time && (
                          <button
                            onClick={() => handleMarkAsCrash(row.usn)}
                            className="bg-orange-500 text-white px-3 py-1 rounded text-sm hover:bg-orange-600 transition-colors"
                            title="Mark as system crash"
                          >
                            Mark as Crash
                          </button>
                        )}
                      </div>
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
