import React, { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

// Configuration for API endpoint based on environment variables
const FALLBACK_API_URL = "http://localhost:3000";
// Using import.meta.env as requested.
const BASE_URL =
  import.meta.env.VITE_REACT_APP_BASE_API_URL || FALLBACK_API_URL;

// --- CONFIGURATION ---
const ASSIGN_QUESTION_URL = `${BASE_URL}/api/student/assign-question`;
const IMAGE_URL_PREFIX = `${BASE_URL}/`;
const COMPLETE_TEST_URL = `${BASE_URL}/api/student/complete-test`;
// Read timer minutes from .env, fallback to 10 if not set
const INITIAL_TIMER_MINUTES = parseInt(import.meta.env.VITE_REACT_APP_TIMER_MINUTES, 10) || 10;

// --- CHEAT DETECTION CONFIGURATION ---
const VIOLATION_URL = `${BASE_URL}/api/student/cheat-violation`;
const VIOLATION_ARMING_DELAY_MS = 3000; // 3-second silent grace period

const StudentTestInterface = () => {
  const { paperId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Contextual data retrieved from the navigation state
  const usn = location.state?.usn || "";
  const systemNumber = location.state?.systemNumber || "";
  const paperTitle = location.state?.paperTitle || "Lab Test";
  const numParts = Math.max(1, parseInt(location.state?.numParts, 10) || 2);
  const partIdsToRequest = Array.from(
    { length: numParts },
    (_, i) => i + 1,
  );

  // --- State Variables ---
  const [assignedQuestions, setAssignedQuestions] = useState({});
  const [isAssignmentLoading, setIsAssignmentLoading] = useState(false);
  const [questionChangeUsed, setQuestionChangeUsed] = useState(false);
  const [isTestTerminated, setIsTestTerminated] = useState(false);
  const [showTabWarningModal, setShowTabWarningModal] = useState(false);

  // Flag ensures violation logging only occurs when test has successfully loaded AND grace period has passed
  const [isTestActive, setIsTestActive] = useState(false); // Used for rendering and state dependency

  // Ref to manage the one-time initial question fetch
  const initialLoadRef = useRef(true);

  // Timer states
  const [timeRemaining, setTimeRemaining] = useState(() => {
    const savedTime = sessionStorage.getItem('testStartTime_' + paperId);
    if (savedTime) {
      const elapsed = Math.floor((Date.now() - parseInt(savedTime, 10)) / 1000);
      const remaining = (INITIAL_TIMER_MINUTES * 60) - elapsed;
      return remaining > 0 ? remaining : 0;
    }
    return INITIAL_TIMER_MINUTES * 60;
  });
  const [timerIsRunning, setTimerIsRunning] = useState(false);
  const [testIsOver, setTestIsOver] = useState(false);

  // Ref to manage the timeout ID for arming the cheat protection
  const armingTimeoutRef = useRef(null);

  // Ref for stable state access in the global listener (beforeunload)
  // CRITICAL: This ref is the single source of truth for the anti-cheat flags + immutable data.
  const stateRef = useRef({
    usn,
    paperId,
    isTestTerminated: false,
    testIsOver: false,
    isTestActive: false, // This is controlled by the grace period timeout - MUST START FALSE
    VIOLATION_URL,
  });

  // Ref to track tab switches
  const tabSwitchCountRef = useRef(0);
  const hasShownWarningRef = useRef(false);

  // Debug: Log the current state of isTestActive
  useEffect(() => {
    // console.log(`📊 stateRef.current.isTestActive = ${stateRef.current.isTestActive}`);
  }, [isTestActive]);

  /**
   * Updates the stable ref with USN/PaperID and other React state for use in non-React listeners.
   */
  useEffect(() => {
    stateRef.current.usn = usn;
    stateRef.current.paperId = paperId;
    stateRef.current.isTestTerminated = isTestTerminated;
    stateRef.current.testIsOver = testIsOver;
  }, [usn, paperId, isTestTerminated, testIsOver]);

  /**
   * Manages the anti-cheat arming status using a setTimeout for the grace period.
   * This replaces the old setTestArmedStatus function.
   */
  const manageTestProtectionArming = useCallback((active) => {
    // Clear any existing timeout first
    if (armingTimeoutRef.current) {
      // console.log("🔄 Clearing existing arming timeout");
      clearTimeout(armingTimeoutRef.current);
      armingTimeoutRef.current = null;
    }

    if (active) {
      // CRITICAL: Ensure ref is FALSE during grace period
      // console.log("⏳ Test protection arming in 3 seconds... (Grace period active - refreshes allowed)");
      stateRef.current.isTestActive = false; // unarmed during grace period
      // console.log(`📊 Set stateRef.current.isTestActive = ${stateRef.current.isTestActive}`);

      // React state for UI only
      setIsTestActive(true);

      // Arm after grace period
      armingTimeoutRef.current = setTimeout(() => {
        // console.log("✅ Grace period ended → Test protection ARMED (refreshes will now trigger violation)");
        stateRef.current.isTestActive = true; // now armed
        // console.log(`📊 Set stateRef.current.isTestActive = ${stateRef.current.isTestActive}`);
      }, VIOLATION_ARMING_DELAY_MS);

      // console.log("✓ Timeout scheduled successfully");
    } else {
      // console.log("❌ Test protection DISARMED (refreshes allowed)");
      stateRef.current.isTestActive = false;
      // console.log(`📊 Set stateRef.current.isTestActive = ${stateRef.current.isTestActive}`);
      setIsTestActive(false);
    }
  }, []);

  // --- Utility Functions ---
  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Log test completion status to the backend
  const logTestCompletionStatus = useCallback(
    async (status, shouldDisarm = true) => {
      if (!usn || !paperId) return;

      if (shouldDisarm) {
        // Disarm logger synchronously and clear pending arming timeout
        manageTestProtectionArming(false);
      }

      try {
        await axios.post(COMPLETE_TEST_URL, {
          usn: usn,
          paperId: parseInt(paperId, 10),
          status: status,
          timeRemaining: timeRemaining,
        });
        // console.log(`Test status logged successfully: ${status}`);
      } catch (error) {
        // console.error(`Failed to log test status (${status}):`, error);
      }
    },
    [usn, paperId, timeRemaining, manageTestProtectionArming],
  );

  // --- Core Logic for Question Assignment ---
  const fetchAndAssignQuestions = useCallback(
    async (isChangeRequest = false) => {
      if (!usn || !systemNumber || !paperId) {
        toast.error("Missing details. Login again.");
        return;
      }

      setIsAssignmentLoading(true);
      if (isTestTerminated) setIsTestTerminated(false);

      // Temporarily disarm logger while loading/waiting for new questions
      manageTestProtectionArming(false);

      try {
        const payload = {
          paperId: parseInt(paperId, 10),
          usn: usn,
          systemNumber: parseInt(systemNumber, 10),
          partIds: partIdsToRequest,
          forceNewAssignment: isChangeRequest,
        };

        const response = await axios.post(ASSIGN_QUESTION_URL, payload);
        setAssignedQuestions(response.data.assignedQuestions);

        // ARM the violation logger after success, starting the 10-second grace period
        manageTestProtectionArming(true);

        // Timer Reset Logic (for initial load and question change)
        setTimeRemaining(INITIAL_TIMER_MINUTES * 60);
        sessionStorage.setItem('testStartTime_' + paperId, Date.now().toString());
        setTimerIsRunning(true);
        setTestIsOver(false);

        // Log status if questions were changed
        if (isChangeRequest) {
          setQuestionChangeUsed(true);
          toast.success("Questions changed. Timer reset.");
          logTestCompletionStatus("QUESTION_CHANGE_USED", false);
        } else {
          // Initial load: Start the test. The silent 10-second grace period is managed internally.
          toast.success(`Questions assigned. Timer started.`);
        }
      } catch (error) {
        // console.error("Assignment Error:", error.response?.data || error);

        // Ensure test remains inactive and disarmed on failure
        manageTestProtectionArming(false);

        if (error.response?.data?.testTerminated) {
          setIsTestTerminated(true);
          setTimerIsRunning(false);
          setAssignedQuestions({});
          toast.error(error.response.data.message);
          return;
        }

        // Show a generic error only if it's not a deliberate termination
        if (!error.response?.data?.testTerminated) {
          toast.error("Failed to assign questions. Check API configuration.");
        }
      } finally {
        setIsAssignmentLoading(false);
      }
    },
    [
      paperId,
      usn,
      systemNumber,
      partIdsToRequest,
      isTestTerminated,
      logTestCompletionStatus,
      manageTestProtectionArming,
    ],
  );

  // Initial load effect
  useEffect(() => {
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      fetchAndAssignQuestions(false);
    }
  }, [fetchAndAssignQuestions]);

  // -------------------------
  // PAGE UNLOAD / REFRESH TERMINATION LOGIC (GUARANTEED GRACE PERIOD)
  // -------------------------

  useEffect(() => {
    // Window Unload Handler (Hard Termination for Refresh or Tab Close - THE ONLY CHEAT TRIGGER)
    const handleBeforeUnload = (e) => {
      const current = stateRef.current;

      // 1. CRITICAL CHECK: Only log violation if test is ARMED (grace period has passed)
      //    During the 3-second grace period, isTestActive will be FALSE, so refreshes are allowed
      if (!current.isTestActive) {
        //  console.log(`Refresh allowed: Test not armed yet (grace period active or test ended)`);
        return; // Allow refresh without violation
      }

      // 2. Additional safety checks
      if (!current.usn || !current.paperId) {
        // console.warn(`Beforeunload ignored: Missing usn or paperId`);
        return;
      }

      // 3. LOG VIOLATION (Only if we reach here - test is ARMED and active)
      const reason = "Browser Refresh or Page Close detected.";

      // Immediately log the violation using sendBeacon (Guaranteed log)
      // console.log(` VIOLATION DETECTED: ${reason}`);
      const payload = {
        usn: current.usn,
        paperId: current.paperId,
        reason,
        violated: true,
      };
      const jsonPayload = JSON.stringify(payload);

      // Use Blob with correct content type for backend parsing
      navigator.sendBeacon(
        current.VIOLATION_URL,
        new Blob([jsonPayload], { type: "application/json" }),
      );

      // NO POPUP - Just silently terminate
      // The violation is logged and backend will handle termination on next request
    };

    // Tab Switch Detection Handler
    const handleVisibilityChange = () => {
      const current = stateRef.current;

      // Only process if test is active (grace period has passed)
      if (
        !current.isTestActive ||
        current.isTestTerminated ||
        current.testIsOver
      ) {
        return;
      }

      // Check if page became hidden (tab switch or app minimize)
      if (document.hidden) {
        tabSwitchCountRef.current += 1;

        // First switch: show warning
        if (tabSwitchCountRef.current === 1 && !hasShownWarningRef.current) {
          hasShownWarningRef.current = true;
          setShowTabWarningModal(true);
        }
        // Second switch: treat as violation
        else if (tabSwitchCountRef.current >= 2) {
          const reason = "Multiple tab switches detected.";

          // Log violation immediately
          const payload = {
            usn: current.usn,
            paperId: current.paperId,
            reason,
            violated: true,
          };
          const jsonPayload = JSON.stringify(payload);

          navigator.sendBeacon(
            current.VIOLATION_URL,
            new Blob([jsonPayload], { type: "application/json" }),
          );

          // Terminate the test
          setIsTestTerminated(true);
          setTimerIsRunning(false);
          toast.error("Test terminated due to tab switching.");
        }
      }
    };

    // Add Listeners (only runs once on mount due to empty dependency array)
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      // Cleanup listener (only runs once on unmount)
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);

      // Also clear any pending arming timeout on component unmount
      if (armingTimeoutRef.current) {
        clearTimeout(armingTimeoutRef.current);
      }
    };
  }, []); // Empty dependency array for stability

  // -------------------------
  // TIMER LOGIC & REDIRECT
  // -------------------------

  const handleEndTest = useCallback(() => {
    if (isTestTerminated) return toast.error("Test already terminated.");
    if (testIsOver) return;

    // Set test to inactive and disarm logger
    manageTestProtectionArming(false);

    // Log status for manual submit
    logTestCompletionStatus("MANUAL_SUBMIT");

    // Set timeRemaining to 0. This triggers the timer useEffect below to handle end-of-test logic.
    setTimeRemaining(0);

    // Show an immediate toast indicating submission is starting
    toast.info("Submitting test now...");
  }, [
    isTestTerminated,
    testIsOver,
    logTestCompletionStatus,
    manageTestProtectionArming,
  ]);

  useEffect(() => {
    if (!timerIsRunning || timeRemaining <= 0) {
      setTimerIsRunning(false);

      if (timeRemaining === 0 && !testIsOver) {
        setTestIsOver(true);

        // Set test to inactive and disarm logger for time-up
        manageTestProtectionArming(false);

        // Log status for time expiration
        if (!isTestTerminated) {
          logTestCompletionStatus("TIME_UP");
        }

        // Redirect after test completion
        toast.success("✅ Test completed. Returning to login.");
        setTimeout(() => {
          navigate("/");
        }, 3000); // Redirect after 3 seconds
      }
      return;
    }

    const timerId = setInterval(() => {
      setTimeRemaining((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timerId);
  }, [
    timeRemaining,
    timerIsRunning,
    testIsOver,
    navigate,
    isTestTerminated,
    logTestCompletionStatus,
    manageTestProtectionArming,
  ]);

  const handleChangeQuestions = () => {
    if (timeRemaining <= 0) return toast.error("Time expired.");
    if (questionChangeUsed) return toast.error("Change already used.");
    if (isTestTerminated) return toast.error("Test already terminated.");

    if (!window.confirm("Are you sure you want to change your question? This will deduct marks and cannot be undone.")) {
      return;
    }

    fetchAndAssignQuestions(true);
  };

  // --- Rendering Functions ---
  const renderQuestionBlock = (partNum, question) => {
    if (!question) return null;

    return (
        <div
          key={partNum}
          className="p-8 bg-white dark:bg-slate-800 shadow-xl dark:shadow-slate-900/50 rounded-2xl border-t-4 border-indigo-500 dark:border-indigo-400 mb-8 transition-colors duration-300"
        >
          <h2 className="text-2xl font-bold mb-4 text-indigo-700 dark:text-indigo-400 border-b border-indigo-100 dark:border-slate-700 pb-3">
            Question {question.question_number} (Part {partNum})
          </h2>

          {/* Using whitespace-pre-wrap to respect line breaks in question_text */}
          <p className="text-lg font-medium text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
            {question.question_text}
          </p>

          {question.image_path && (
            <img
              src={`${IMAGE_URL_PREFIX}${question.image_path}`}
              alt={`Diagram for Part ${partNum}`}
              className="mt-6 border border-slate-200 dark:border-slate-700 rounded-xl max-w-lg shadow-sm w-full md:max-w-xl object-contain bg-slate-50 dark:bg-slate-900/50 p-2"
            />
          )}
      </div>
    );
  };

  // --- Conditional Renders ---
  if (isAssignmentLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center text-xl text-blue-600 dark:text-blue-400 font-semibold animate-pulse">
          Assigning your unique questions...
        </div>
      </div>
    );
  }

  if (isTestTerminated) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-4">
        <div className="max-w-2xl w-full p-12 bg-rose-50/90 dark:bg-rose-900/20 backdrop-blur-sm border border-rose-400/50 dark:border-rose-500/30 rounded-3xl shadow-2xl">
          <h1 className="text-4xl font-extrabold text-rose-700 dark:text-rose-400 mb-6 text-center drop-shadow-sm">
            🚨 TEST TERMINATED
          </h1>
          <p className="text-xl text-rose-600 dark:text-rose-300 text-center font-medium leading-relaxed">
            Your test session has been <span className="font-bold underline">permanently terminated</span>.
          </p>
          <p className="text-lg text-rose-500/80 dark:text-rose-400/80 text-center mt-6">
            Please contact the invigilator for assistance.
          </p>
        </div>
      </div>
    );
  }

  if (Object.keys(assignedQuestions).length === 0 && !isAssignmentLoading) {
    // Simple check to handle initial failure state
    if (initialLoadRef.current)
      return (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center text-xl text-rose-600 dark:text-rose-400 font-bold animate-pulse">
            Waiting for questions to be assigned...
          </div>
        </div>
      );
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center text-xl text-rose-600 dark:text-rose-400 font-bold">
          Failed to load questions.
        </div>
      </div>
    );
  }

  // --- Main Render ---
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 transition-colors duration-300 w-full flex justify-center py-10 px-4 sm:px-6">
      {showTabWarningModal && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tab-warning-title"
        >
          <div className="w-full max-w-[480px] rounded-2xl border-4 border-red-500 bg-white p-10 text-center shadow-2xl dark:border-red-500 dark:bg-slate-800 dark:shadow-black/50">
            <div className="mb-4 text-5xl" aria-hidden>
              ⚠️
            </div>
            <h2
              id="tab-warning-title"
              className="mb-3 text-2xl font-bold text-red-600 dark:text-red-400"
            >
              Tab Switch Detected!
            </h2>
            <p className="mb-2 text-base leading-relaxed text-slate-700 dark:text-slate-300">
              You have switched away from the exam tab.
            </p>
            <p className="mb-6 text-base leading-relaxed text-slate-700 dark:text-slate-300">
              <strong className="text-red-600 dark:text-red-400">
                This is your only warning.
              </strong>
              <br />
              Switching tabs again will immediately terminate your test and flag
              you for cheating.
            </p>
            <button
              type="button"
              onClick={() => setShowTabWarningModal(false)}
              className="w-full rounded-xl bg-red-600 px-6 py-3 text-base font-semibold text-white transition hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-500/40 dark:hover:bg-red-500"
            >
              I Understand — Return to Exam
            </button>
          </div>
        </div>
      )}
      <div className="max-w-5xl w-full font-sans">
        <h1 className="text-4xl font-extrabold text-indigo-800 dark:text-indigo-400 mb-3 text-center tracking-tight">
          {paperTitle}
        </h1>
        <p className="text-lg font-semibold text-slate-600 dark:text-slate-400 text-center mb-10 bg-slate-200/50 dark:bg-slate-800/50 inline-block px-6 py-2 rounded-full mx-auto flex w-fit border border-slate-200 dark:border-slate-700/50">
          <span className="opacity-70 mr-2">System:</span> <span className="text-slate-900 dark:text-slate-100">{systemNumber}</span> 
          <span className="mx-4 text-slate-400">|</span> 
          <span className="opacity-70 mr-2">USN:</span> <span className="text-slate-900 dark:text-slate-100">{usn}</span>
        </p>

        {/* TIMER */}
        <div
          className={`text-center p-4 mb-10 font-mono text-3xl md:text-4xl font-extrabold rounded-2xl shadow-sm border ${timeRemaining <= 60 && !testIsOver ? "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/50 animate-pulse" : "bg-emerald-100 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/30"}`}
        >
          <span className="opacity-80 text-2xl mr-2">⏱️</span>
          {formatTime(timeRemaining)}
        </div>

        {testIsOver ? (
          <div className="text-center p-12 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-3xl shadow-sm">
            <h2 className="text-3xl font-bold text-rose-600 dark:text-rose-400">
              Exam Complete
            </h2>
            <p className="text-xl text-rose-500 dark:text-rose-300 mt-4 font-medium">
              Your test is safely submitted. The questions are no longer displayed.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-8">
              {Object.keys(assignedQuestions)
                .map((k) => parseInt(k, 10))
                .filter((n) => !Number.isNaN(n))
                .sort((a, b) => a - b)
                .map((partNum) =>
                  renderQuestionBlock(partNum, assignedQuestions[partNum]),
                )}
            </div>

            {/* CONTROL BUTTONS */}
            <div className="flex flex-col sm:flex-row justify-center my-12 pt-10 border-t border-slate-200 dark:border-slate-800 space-y-4 sm:space-y-0 sm:space-x-6">
              {/* Change Question Button */}
              <button
                onClick={handleChangeQuestions}
                disabled={
                  !timerIsRunning ||
                  isAssignmentLoading ||
                  timeRemaining <= 0 ||
                  questionChangeUsed
                }
                className={`w-full sm:w-auto px-8 py-4 rounded-2xl text-white font-bold text-lg transition-all duration-200 shadow-md transform hover:-translate-y-0.5 active:translate-y-0 ${
                  timerIsRunning && timeRemaining > 0 && !questionChangeUsed
                    ? "bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 shadow-rose-500/30"
                    : "bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-75"
                }`}
              >
                {questionChangeUsed
                  ? "✓ Change Used"
                  : isAssignmentLoading
                    ? "Generating..."
                    : `Change Question (${INITIAL_TIMER_MINUTES}:00)`}
              </button>

              {/* End Test Button */}
              <button
                onClick={handleEndTest}
                disabled={!timerIsRunning || isAssignmentLoading || testIsOver}
                className={`w-full sm:w-auto px-10 py-4 rounded-2xl text-white font-bold text-lg transition-all duration-200 shadow-md transform hover:-translate-y-0.5 active:translate-y-0 ${
                  timerIsRunning && !isAssignmentLoading && !testIsOver
                    ? "bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 shadow-emerald-500/30"
                    : "bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-75"
                }`}
              >
                Submit Assignment
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default StudentTestInterface;
