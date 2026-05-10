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
  const [numParts, setNumParts] = useState(2);
  const [paperPhases, setPaperPhases] = useState([]);
  const [totalMarksCap, setTotalMarksCap] = useState(50);
  const [marksDeductedOnChangeVal, setMarksDeductedOnChangeVal] =
    useState(7);
  const [expandedMarksRow, setExpandedMarksRow] = useState(null);
  const [phaseInputs, setPhaseInputs] = useState({});
  const [directTotalDraft, setDirectTotalDraft] = useState({});

  const BASE_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
  const API_URL = `${BASE_URL}/api/teacher`;

  const tableColSpan = 7 + 2 * numParts;

  // Handle student reset
  const handleResetStudent = async (usn, cheatReason) => {
    const reasonSuffix = cheatReason
      ? `\n\nReason: "${cheatReason}"`
      : "";
    if (
      !window.confirm(
        `Are you sure you want to reset student ${usn}? This will clear their cheated flag and allow them to rejoin with the same question.${reasonSuffix}`,
      )
    ) {
      return;
    }

    try {
      await axios.post(`${API_URL}/reset-student`, {
        paperId: parseInt(paperId, 10),
        usn: usn,
      });

      setReport((prevReport) =>
        prevReport.map((row) =>
          row.usn === usn
            ? { ...row, cheated: "-", cheat_reason: null }
            : row,
        ),
      );

      toast.success(
        "Student reset successfully. They can now rejoin with the same question.",
      );
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to reset student");
    }
  };

  const fetchReport = React.useCallback(async () => {
    try {
      const [res, phasesRes] = await Promise.all([
        axios.get(`${API_URL}/report/${paperId}`),
        axios.get(`${API_URL}/paper-phases/${paperId}`).catch(() => ({
          data: { phases: [] },
        })),
      ]);
      setReport(res.data.report || []);
      setNumParts(res.data.numParts || 2);
      setTotalMarksCap(res.data.totalMarks ?? 50);
      setMarksDeductedOnChangeVal(res.data.marksDeductedOnChange ?? 7);
      setPaperPhases(phasesRes.data.phases || []);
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

  const openEnterMarksPanel = async (row) => {
    setExpandedMarksRow(row.usn);
    if (paperPhases.length > 0) {
      try {
        const r = await axios.get(
          `${API_URL}/student-phase-marks/${paperId}/${encodeURIComponent(row.usn)}`,
        );
        const saved = r.data.phaseMarks || [];
        const init = {};
        paperPhases.forEach((p) => {
          const hit = saved.find((x) => x.phase_id === p.id);
          init[p.id] =
            hit?.marks_awarded != null && hit?.marks_awarded !== ""
              ? String(hit.marks_awarded)
              : "";
        });
        setPhaseInputs((prev) => ({ ...prev, [row.usn]: init }));
      } catch {
        const init = {};
        paperPhases.forEach((p) => {
          init[p.id] = "";
        });
        setPhaseInputs((prev) => ({ ...prev, [row.usn]: init }));
      }
    } else {
      setDirectTotalDraft((prev) => ({
        ...prev,
        [row.usn]:
          row.marks_entered_by_teacher != null &&
          row.marks_entered_by_teacher !== ""
            ? String(row.marks_entered_by_teacher)
            : "",
      }));
    }
  };

  const setPhaseInputValue = (usn, phaseId, value) => {
    setPhaseInputs((prev) => ({
      ...prev,
      [usn]: { ...(prev[usn] || {}), [phaseId]: value },
    }));
  };

  const liveComputedTotal = (row) => {
    if (paperPhases.length === 0) {
      const raw = directTotalDraft[row.usn];
      if (raw === "" || raw == null) return null;
      const n = parseInt(raw, 10);
      return Number.isNaN(n) ? null : n;
    }
    let sum = 0;
    const byP = phaseInputs[row.usn] || {};
    for (const p of paperPhases) {
      const v = byP[p.id];
      if (v === "" || v == null) continue;
      const n = parseInt(String(v), 10);
      if (Number.isNaN(n) || n < 0) continue;
      sum += n;
    }
    if (row.q_changed_flag === 1) {
      sum = Math.max(0, sum - marksDeductedOnChangeVal);
    }
    return sum;
  };

  const saveExpandedMarks = async (row) => {
    if (paperPhases.length > 0) {
      const byP = phaseInputs[row.usn] || {};
      const phaseMarks = paperPhases.map((p) => ({
        phase_id: p.id,
        marks_awarded:
          byP[p.id] === "" || byP[p.id] == null
            ? 0
            : parseInt(String(byP[p.id]), 10),
      }));
      for (const pm of phaseMarks) {
        if (isNaN(pm.marks_awarded) || pm.marks_awarded < 0) {
          toast.error("Enter valid non-negative marks for each phase.");
          return;
        }
        const ph = paperPhases.find((x) => x.id === pm.phase_id);
        if (ph && pm.marks_awarded > ph.max_marks) {
          toast.error(
            `"${ph.phase_name}" cannot exceed ${ph.max_marks} marks.`,
          );
          return;
        }
      }
      try {
        const res = await axios.post(`${API_URL}/student-phase-marks`, {
          paperId: parseInt(paperId, 10),
          usn: row.usn,
          phaseMarks,
        });
        const gt = res.data.grandTotal;
        setReport((prev) =>
          prev.map((r) =>
            r.usn === row.usn
              ? {
                  ...r,
                  marks_entered_by_teacher: gt,
                  has_phase_marks: true,
                }
              : r,
          ),
        );
        setExpandedMarksRow(null);
        toast.success("Marks saved.");
      } catch (err) {
        toast.error(
          err.response?.data?.message || "Failed to save phase marks.",
        );
      }
      return;
    }

    const raw = directTotalDraft[row.usn];
    if (raw === "" || raw == null) {
      toast.error("Enter a total marks value.");
      return;
    }
    const marksValue = parseInt(raw, 10);
    if (isNaN(marksValue) || marksValue < 0) {
      toast.error("Marks must be a non-negative number.");
      return;
    }
    try {
      await axios.post(`${API_URL}/update-marks`, {
        paperId: parseInt(paperId, 10),
        usn: row.usn,
        marks: marksValue,
      });
      setReport((prev) =>
        prev.map((r) =>
          r.usn === row.usn
            ? { ...r, marks_entered_by_teacher: marksValue }
            : r,
        ),
      );
      setExpandedMarksRow(null);
      toast.success("Marks saved.");
    } catch {
      toast.error("Failed to save marks.");
    }
  };

  const cancelExpandedMarks = () => {
    setExpandedMarksRow(null);
  };

  // CSV Export Function - Updated with marks columns
  const exportReportToCSV = () => {
    if (report.length === 0) {
      toast.info("No data to export.");
      return;
    }

    // Updated headers to include all columns
    const origHeaders = Array.from({ length: numParts }, (_, i) => [
      `Part ${i + 1} Original Question No.`,
    ]).flat();
    const chgHeaders = Array.from({ length: numParts }, (_, i) => [
      `Part ${i + 1} Changed Question No.`,
    ]).flat();
    const headers = [
      "System No.",
      "USN",
      ...origHeaders,
      "Changed?",
      ...chgHeaders,
      "Final Marks (total)",
      "Cheated?",
      "Cheat Reason",
    ];

    const csvRows = report.map((row) => {
      const origCells = Array.from({ length: numParts }, (_, i) => {
        const key = `p${i + 1}_question`;
        return row[key] ?? "-";
      });
      const chgCells = Array.from({ length: numParts }, (_, i) => {
        const key = `p${i + 1}_changed_question`;
        return row[key] ?? "-";
      });
      return [
        row.system_number,
        row.usn,
        ...origCells,
        row.changed,
        ...chgCells,
        row.marks_entered_by_teacher || "-",
        row.cheated,
        row.cheat_reason || "-",
      ].join(",");
    });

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
                  {Array.from({ length: numParts }, (_, i) => (
                    <th key={`orig-h-${i}`} className="p-3 text-center">
                      Part {i + 1} Original Q.No.
                    </th>
                  ))}
                  <th className="p-3 text-center">Changed?</th>
                  {Array.from({ length: numParts }, (_, i) => (
                    <th key={`chg-h-${i}`} className="p-4 text-center">
                      Part {i + 1} Changed Q.No.
                    </th>
                  ))}
                  <th className="p-4 text-center">Enter Marks</th>
                  <th className="p-4 text-center">Final Marks</th>
                  <th className="p-4 text-center">Cheated?</th>
                  <th className="p-4 text-center rounded-tr-2xl">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {report.map((row, idx) => (
                  <React.Fragment key={row.usn}>
                    <tr
                      className={`${idx % 2 === 0 ? "bg-white dark:bg-slate-800" : "bg-slate-50 dark:bg-slate-800/60"} hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors duration-150`}
                    >
                      <td className="p-3 font-semibold text-indigo-800 dark:text-indigo-300">
                        {row.system_number}
                      </td>
                      <td className="p-2">{row.usn}</td>
                      {Array.from({ length: numParts }, (_, i) => (
                        <td
                          key={`orig-${row.usn}-${i}`}
                          className="p-3 font-mono font-bold text-base text-center"
                        >
                          {row[`p${i + 1}_question`] || "-"}
                        </td>
                      ))}
                      <td className="p-3 text-center text-sm">
                        {renderStatus(row.changed)}
                      </td>
                      {Array.from({ length: numParts }, (_, i) => (
                        <td
                          key={`chg-${row.usn}-${i}`}
                          className="p-3 text-center font-mono font-bold text-base text-sky-600 dark:text-sky-400"
                        >
                          {row[`p${i + 1}_changed_question`] || "-"}
                        </td>
                      ))}
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => openEnterMarksPanel(row)}
                          className="text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                        >
                          📋 Enter Marks
                        </button>
                      </td>
                      <td className="p-3 text-center">
                        {row.has_phase_marks ? (
                          <div
                            className="px-3 py-1.5 rounded font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/80 cursor-not-allowed"
                            title="Calculated from phase marks — use Enter Marks to change"
                          >
                            {row.marks_entered_by_teacher ?? "-"}
                            <span className="block text-[0.65rem] font-normal text-slate-400">
                              from phases
                            </span>
                          </div>
                        ) : editingMarks[row.usn] ? (
                          <div className="flex items-center justify-center gap-2">
                            <input
                              type="number"
                              min="0"
                              value={tempMarks[row.usn] || ""}
                              onChange={(e) =>
                                handleTempMarksChange(row.usn, e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  handleMarksSave(row.usn);
                                }
                              }}
                              className="w-16 px-2 py-1 border rounded focus:ring-2 focus:ring-purple-500 text-center dark:bg-slate-800 dark:border-slate-600"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleMarksSave(row.usn)}
                              className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 font-bold"
                              title="Save"
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarksCancel(row.usn)}
                              className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 font-bold"
                              title="Cancel"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              handleMarksEdit(
                                row.usn,
                                row.marks_entered_by_teacher,
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ")
                                handleMarksEdit(
                                  row.usn,
                                  row.marks_entered_by_teacher,
                                );
                            }}
                            className="cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-600 px-3 py-1.5 rounded font-semibold text-indigo-700 dark:text-indigo-300 transition-colors"
                            title="Click to edit total directly"
                          >
                            {row.marks_entered_by_teacher ?? "-"}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center text-sm font-medium">
                        {row.cheated === "Yes" ? (
                          <div>
                            <span className="font-bold text-red-600 dark:text-red-400">
                              Yes
                            </span>
                            {row.cheat_reason && (
                              <div
                                className="mt-0.5 text-xs italic text-slate-500 dark:text-slate-400"
                                title={row.cheat_reason}
                              >
                                {row.cheat_reason}
                              </div>
                            )}
                          </div>
                        ) : row.cheated === "-" ? (
                          <span className="text-slate-500 dark:text-slate-400">
                            -
                          </span>
                        ) : (
                          renderStatus(row.cheated)
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex gap-2 justify-center">
                          {row.cheated === "Yes" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleResetStudent(row.usn, row.cheat_reason)
                              }
                              className="bg-blue-500 text-white px-3 py-1 rounded text-sm hover:bg-blue-600 transition-colors"
                              title="Reset student attempt"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedMarksRow === row.usn && (
                      <tr
                        className={`${idx % 2 === 0 ? "bg-white dark:bg-slate-800" : "bg-slate-50 dark:bg-slate-800/60"}`}
                      >
                        <td
                          colSpan={tableColSpan}
                          className="p-6 border-t border-indigo-200 dark:border-indigo-800"
                        >
                          <div className="max-w-2xl mx-auto rounded-2xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/90 dark:bg-slate-900/90 p-6 text-left shadow-inner">
                            <h3 className="font-bold text-indigo-900 dark:text-indigo-200 mb-4">
                              Marks for{" "}
                              <span className="font-mono">{row.usn}</span>
                            </h3>
                            {paperPhases.length > 0 ? (
                              <div className="space-y-3 mb-4">
                                {paperPhases.map((p) => (
                                  <label
                                    key={p.id}
                                    className="block text-sm text-slate-700 dark:text-slate-300"
                                  >
                                    {p.phase_name}{" "}
                                    <span className="text-slate-500">
                                      (max {p.max_marks})
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      max={p.max_marks}
                                      value={
                                        phaseInputs[row.usn]?.[p.id] ?? ""
                                      }
                                      onChange={(e) =>
                                        setPhaseInputValue(
                                          row.usn,
                                          p.id,
                                          e.target.value,
                                        )
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          saveExpandedMarks(row);
                                        }
                                      }}
                                      className="mt-1 block w-full max-w-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                                    />
                                  </label>
                                ))}
                              </div>
                            ) : (
                              <label className="block text-sm text-slate-700 dark:text-slate-300 mb-4">
                                Total marks (no phases configured for this
                                paper)
                                <input
                                  type="number"
                                  min="0"
                                  value={directTotalDraft[row.usn] ?? ""}
                                  onChange={(e) =>
                                    setDirectTotalDraft((prev) => ({
                                      ...prev,
                                      [row.usn]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      saveExpandedMarks(row);
                                    }
                                  }}
                                  className="mt-1 block w-full max-w-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                                />
                              </label>
                            )}
                            {row.q_changed_flag === 1 &&
                              paperPhases.length > 0 && (
                                <p className="text-amber-800 dark:text-amber-200 text-sm mb-3 p-2 rounded-lg bg-amber-100 dark:bg-amber-900/30">
                                  ⚠ A deduction of {marksDeductedOnChangeVal}{" "}
                                  marks will be applied to the total (question
                                  was changed).
                                </p>
                              )}
                            <p className="text-base font-semibold text-slate-800 dark:text-slate-200 mb-4">
                              Calculated total:{" "}
                              {liveComputedTotal(row) != null
                                ? `${liveComputedTotal(row)} / ${totalMarksCap}`
                                : "—"}
                            </p>
                            <div className="flex flex-wrap gap-3">
                              <button
                                type="button"
                                onClick={() => saveExpandedMarks(row)}
                                className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={cancelExpandedMarks}
                                className="px-5 py-2 rounded-xl border border-slate-400 dark:border-slate-500 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-700"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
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
