(() => {
  const K = { p: 'student-ui-profile', s: 'student-ui-settings', sec: 'student-ui-section', q: 'student-ui-search', t: 'student-ui-theme', er: 'student-ui-exam-reg', es: 'student-ui-exam-sessions', ea: 'student-ui-exam-attempts', ev: 'student-ui-exam-verification', nn: 'student-ui-notifications' };
  const API_BASE = /^https?:/i.test(window.location.origin) ? window.location.origin : 'http://localhost:8080';
  const AUTH_KEYS = ['token', 'accessToken', 'jwt', 'authToken', 'access_token'];
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pct = (n) => `${Number(n).toFixed(1)}%`;
  const fmtScore = (n) => `${Number(n).toFixed(1)}`;
  const load = (k, f) => { try { return Object.assign({}, f, JSON.parse(localStorage.getItem(k) || '{}')); } catch { return f; } };
  const loadArray = (k, f) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return Array.isArray(v) ? v : f; } catch { return f; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const normalizeSectionName = (value) => {
    const sec = String(value || '').trim().toLowerCase();
    if (!sec) return '';
    if (sec === 'exam') return 'exams';
    if (sec === 'my-exams') return 'my-exams';
    if (sec === 'certificate') return 'certificates';
    if (sec === 'result') return 'results';
    return sec;
  };
  const getCurrentStudentViewTarget = (targetUrl) => {
    if (!targetUrl) return null;
    try {
      return new URL(targetUrl, window.location.origin);
    } catch {
      return null;
    }
  };
  const leaderboardStudentKey = (value) => String(value ?? '').trim();
  const normalizeLeaderboardRows = (rows) => {
    const bestByStudent = new Map();
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      const studentId = leaderboardStudentKey(row?.studentId);
      if (!studentId) return;
      const current = {
        ...row,
        studentId,
        studentName: row?.studentName || 'Student',
        score: Number(row?.score || 0),
        percentage: Number(row?.percentage || 0),
        rank: Number(row?.rank || 0)
      };
      const existing = bestByStudent.get(studentId);
      if (!existing) {
        bestByStudent.set(studentId, current);
        return;
      }
      const better =
        current.percentage > existing.percentage ||
        (current.percentage === existing.percentage && current.score > existing.score) ||
        (current.percentage === existing.percentage && current.score === existing.score && current.rank > 0 && (existing.rank <= 0 || current.rank < existing.rank));
      if (better) {
        bestByStudent.set(studentId, current);
      }
    });
    return Array.from(bestByStudent.values())
      .sort((a, b) => a.rank - b.rank || b.percentage - a.percentage || b.score - a.score || a.studentName.localeCompare(b.studentName))
      .map((row, index) => ({
        ...row,
        rank: index + 1,
        score: Number(row.score || 0),
        percentage: Number(row.percentage || 0)
      }));
  };
  const normalizeToken = (raw) => {
    if (!raw) return '';
    let value = String(raw).trim();
    if (!value) return '';
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1).trim();
    }
    if (/^bearer\s+/i.test(value)) {
      value = value.replace(/^bearer\s+/i, '').trim();
    }
    return value;
  };
  const clearAuthStorage = () => {
    AUTH_KEYS.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
    localStorage.removeItem('role');
    sessionStorage.removeItem('role');
  };
  const redirectToLogin = () => { window.location.href = 'login.html'; };
  const getToken = () => {
    for (const key of AUTH_KEYS) {
      const localValue = normalizeToken(localStorage.getItem(key));
      if (localValue) return localValue;
      const sessionValue = normalizeToken(sessionStorage.getItem(key));
      if (sessionValue) return sessionValue;
    }
    return '';
  };
  const apiRequest = async (path, options = {}) => {
    try {
      // Use the centralized API utility
      // student-ui.js prepends /api manually, but API.js handles the base part
      // So if path starts with /, we use it as is
      return await API.request(`/api${path}`, options);
    } catch (err) {
      if (!options.silent) {
        // toast is a global or accessible function in student-ui.js via toastStack
        console.error('API Error:', err.message);
        // showToast is defined later in student-ui.js
        if (typeof showToast === 'function') showToast(err.message, 'danger');
      }
      throw err;
    }
  };
  async function isActiveAttempt(attemptId) {
    if (!attemptId) return false;
    try {
      const attempt = await apiRequest(`/exam/resume/${attemptId}`, { method: 'GET', silent: true });
      return Boolean(
        attempt &&
        Number(attempt.id || attempt.attemptId) === Number(attemptId) &&
        String(attempt.status || '').toUpperCase() === 'STARTED' &&
        !Boolean(attempt.cancelled) &&
        attempt.active !== false
      );
    } catch (error) {
      return false;
    }
  }
  const toIsoOrEmpty = (value) => {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
    return '';
  };
  const toNumber = (value, fallback = 0) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const resolvePercentage = (score, percentage, totalMarks = 0) => {
    const pctValue = Number(percentage);
    if (Number.isFinite(pctValue) && pctValue > 0) return pctValue;
    const total = Number(totalMarks);
    const obtained = Number(score);
    if (Number.isFinite(total) && total > 0 && Number.isFinite(obtained)) {
      return (obtained * 100.0) / total;
    }
    if (Number.isFinite(obtained) && obtained > 0) return Math.min(100, obtained);
    return 0;
  };
  const leaderboardRows = (rows) => rows.map(([studentId, studentName, score, percentage, rank], idx) => ({
    studentId,
    studentName,
    score,
    percentage,
    rank: rank || idx + 1
  }));
  const st = {
    sec: localStorage.getItem(K.sec) || 'dashboard',
    q: localStorage.getItem(K.q) || '',
    theme: localStorage.getItem(K.t) || 'light',
    currentUserId: '',
    results: {
      page: 1,
      pageSize: 10
    },
    leaderboard: {
      mode: 'global',
      sort: 'rank',
      q: ''
    },
    analytics: {
      trendFilter: 'this-month',
      passFilter: 'all-exams',
      mixFilter: 'all-exams'
    },
    profile: load(K.p, { fullName: '', email: '', phone: '', collegeName: '', department: '', year: '', rollNumber: '', section: '', gender: '', dateOfBirth: '', profileCompleted: false }),
    settings: load(K.s, { emailAlerts: true, examReminders: true, compactDensity: false, highContrast: false }),
    examRegistration: load(K.er, {}),
    examSessions: load(K.es, {}),
    examAttemptIds: load(K.ea, {}),
    examVerification: load(K.ev, {}),
    profileEditorPhotoDraft: '',
    examUi: {
      minuteToken: '',
      secondToken: '',
      activeCode: null,
      mode: 'start',
      step: 1,
      imageData: '',
      imageName: '',
      form: {},
      currentStepValid: false
    },
    data: {
      dash: { totalExams: 0, attemptedCount: 0, averageScore: 0, certificatesEarned: 0, trend: [], attempts: [] },
      exams: [],
      results: [],
      certs: [],
      leaderboard: {
        global: [],
        exam: []
      },
      analytics: { attemptedExams: 0, averageScore: 0, highestScore: 0, lowestScore: 0, passRate: 0 },
      notifications: loadArray(K.nn, []),
      supportFaq: [
        { question: 'How do I start an exam?', answer: 'Open the Exam section, verify the access window, and complete pre-exam verification when prompted.' },
        { question: 'Why is my exam locked?', answer: 'Exams can be locked because registration is required, the window is closed, or the live timer has not started yet.' },
        { question: 'What happens if proctoring fails?', answer: 'The session is paused or flagged according to policy, and you should contact support immediately.' },
        { question: 'How do I download certificates?', answer: 'Go to the Certificates section and open a verified certificate to download it securely.' }
      ],
      proctoring: {
        cameraEnabled: true,
        micEnabled: true,
        fullscreenActive: true,
        faceDetected: true,
        violationsCount: 0,
        aiMonitoringActive: true
      }
    }

  };
  async function hydrateFromBackend() {
    const token = getToken();
    if (!token) return;

    const payload = await fetchStudentBootstrapPayload();
    if (!payload || typeof payload !== 'object') return;

    const profile = payload.profile || {};
    st.currentUserId = payload.studentId ? String(payload.studentId) : st.currentUserId;
    st.profile = {
      fullName: profile.fullName || st.profile.fullName || '',
      email: profile.email || st.profile.email || '',
      phone: profile.phone || st.profile.phone || '',
      collegeName: profile.collegeName || st.profile.collegeName || '',
      department: profile.department || st.profile.department || '',
      year: profile.year || st.profile.year || '',
      rollNumber: profile.rollNumber || st.profile.rollNumber || '',
      section: profile.section || st.profile.section || '',
      gender: profile.gender || st.profile.gender || '',
      dateOfBirth: profile.dateOfBirth || st.profile.dateOfBirth || '',
      profilePhoto: profile.profilePhoto || st.profile.profilePhoto || '',
      profileCompleted: Boolean(profile.profileCompleted ?? st.profile.profileCompleted)
    };

    const dashboard = payload.dashboard || {};
    const dashAttempts = Array.isArray(dashboard.attempted) ? dashboard.attempted : [];
    st.data.dash = {
      totalExams: Number(dashboard.totalExams || 0),
      attemptedCount: Number(dashboard.attemptedCount || 0),
      averageScore: Number(dashboard.averageScore || 0),
      certificatesEarned: Number(dashboard.certificatesEarned || 0),
      trend: Array.isArray(dashboard.performanceTrend) ? dashboard.performanceTrend : [],
      attempts: dashAttempts.map((item) => ({
        examCode: item.examCode,
        obtainedMarks: item.obtainedMarks || 0,
        totalMarks: item.totalMarks || 0,
        percentage: Number(item.percentage || 0),
        badge: item.badge || 'PARTICIPANT',
        status: 'Completed',
        date: item.submittedAt || item.endTime || item.createdAt || 'Recent',
        duration: '-'
      }))
    };
    const backendAttempts = Array.isArray(payload.attempts) ? payload.attempts : [];
    const attemptSummaryByCode = new Map();
    backendAttempts.forEach((attempt) => {
      const examCode = String(attempt?.examCode || '').trim();
      if (!examCode) return;
      const current = attemptSummaryByCode.get(examCode) || {
        count: 0,
        maxAttemptNumber: 0,
        hasActive: false,
        resumeAttemptId: null
      };
      current.count += 1;
      current.maxAttemptNumber = Math.max(current.maxAttemptNumber, toNumber(attempt?.attemptNumber, 0));
      const status = String(attempt?.status || '').toUpperCase();
      const active = status === 'STARTED' && !Boolean(attempt?.cancelled);
      if (active) {
        current.hasActive = true;
        if (attempt?.id != null) current.resumeAttemptId = attempt.id;
      }
      attemptSummaryByCode.set(examCode, current);
    });

    st.data.exams = Array.isArray(payload.exams) ? payload.exams.map((exam) => {
      const startAt = toIsoOrEmpty(exam.startAt || exam.startTime || exam.examStartTime);
      const endAt = toIsoOrEmpty(exam.examEndTime || exam.endTime);
      const easyCount = toNumber(exam.easyQuestionCount);
      const mediumCount = toNumber(exam.mediumQuestionCount);
      const difficultCount = toNumber(exam.difficultQuestionCount);
      const summary = attemptSummaryByCode.get(String(exam?.examCode || '').trim()) || null;
      const attemptsUsed = Math.max(
        toNumber(exam.attemptsUsed, 0),
        toNumber(summary?.maxAttemptNumber, 0),
        toNumber(summary?.count, 0)
      );
      const resumeAttemptId = exam?.resumeAttemptId ?? summary?.resumeAttemptId ?? null;
      const examStatus = summary?.hasActive ? 'resume' : (exam.status || 'available');
      return {
        ...exam,
        startAt,
        examStartTime: startAt || exam.examStartTime || '',
        examEndTime: endAt || exam.examEndTime || '',
        durationMinutes: toNumber(exam.durationMinutes),
        totalMarks: toNumber(exam.totalMarks),
        passingMarks: toNumber(exam.passingMarks),
        maxAttempts: toNumber(exam.maxAttempts, 1),
        negativeMarks: toNumber(exam.negativeMarks),
        easyQuestionCount: easyCount,
        mediumQuestionCount: mediumCount,
        difficultQuestionCount: difficultCount,
        totalQuestions: toNumber(exam.totalQuestions, easyCount + mediumCount + difficultCount),
        instructions: Array.isArray(exam.instructions) ? exam.instructions : [],
        attemptsUsed,
        resumeAttemptId,
        status: examStatus,
        registered: Boolean(exam?.registered)
      };
    }) : st.data.exams;
    const registeredFromBackend = new Set();
    st.data.exams.forEach((exam) => {
      const code = String(exam?.examCode || '').trim();
      if (!code) return;
      if (Boolean(exam?.registered)) {
        registeredFromBackend.add(code);
      }
    });
    if (Array.isArray(payload.registeredExamCodes)) {
      payload.registeredExamCodes
        .map((code) => String(code || '').trim())
        .filter(Boolean)
        .forEach((code) => registeredFromBackend.add(code));
    }
    const nextRegistrationMap = {};
    st.data.exams.forEach((exam) => {
      const code = String(exam?.examCode || '').trim();
      if (!code) return;
      nextRegistrationMap[code] = registeredFromBackend.has(code);
    });
    st.examRegistration = nextRegistrationMap;
    st.data.exams.forEach((exam) => {
      if (exam?.examCode && exam?.resumeAttemptId) {
        st.examAttemptIds[exam.examCode] = exam.resumeAttemptId;
      }
    });
    st.data.results = Array.isArray(payload.results) ? payload.results.map((result) => {
      const linkedExam = st.data.exams.find((exam) => exam.examCode === result.examCode);
      const totalQuestions = toNumber(
        result.totalQuestions,
        toNumber(linkedExam?.totalQuestions, toNumber(linkedExam?.easyQuestionCount) + toNumber(linkedExam?.mediumQuestionCount) + toNumber(linkedExam?.difficultQuestionCount))
      );
      const correctAnswers = toNumber(result.correctAnswers);
      const wrongAnswers = toNumber(result.wrongAnswers);
      const unansweredQuestions = toNumber(result.unansweredQuestions, Math.max(totalQuestions - correctAnswers - wrongAnswers, 0));
      const score = toNumber(result.score, toNumber(result.obtainedMarks));
      const percentage = resolvePercentage(score, result.percentage, toNumber(linkedExam?.totalMarks || totalQuestions));
      return {
        id: result.id,
        attemptId: result.attemptId,
        examCode: result.examCode,
        score,
        percentage,
        resultStatus: result.resultStatus || (percentage >= 40 ? 'Pass' : 'Fail'),
        passed: Boolean(result.passed) || percentage >= 40,
        correctAnswers,
        wrongAnswers,
        unansweredQuestions,
        timeTakenSeconds: toNumber(result.timeTakenSeconds),
        grade: result.grade || (percentage >= 90 ? 'O' : percentage >= 80 ? 'A+' : percentage >= 70 ? 'A' : percentage >= 60 ? 'B+' : percentage >= 50 ? 'B' : 'F'),
        submittedAt: result.submittedAt || result.updatedAt || result.createdAt || null,
        evaluatedAt: result.evaluatedAt || null,
        totalQuestions,
        easyCorrect: toNumber(result.easyCorrect),
        mediumCorrect: toNumber(result.mediumCorrect),
        difficultCorrect: toNumber(result.difficultCorrect ?? result.hardCorrect),
        hardCorrect: toNumber(result.hardCorrect ?? result.difficultCorrect),
        easyWrong: toNumber(result.easyWrong),
        mediumWrong: toNumber(result.mediumWrong),
        difficultWrong: toNumber(result.difficultWrong ?? result.hardWrong),
        hardWrong: toNumber(result.hardWrong ?? result.difficultWrong)
      };
    }) : (Array.isArray(payload.attempts) ? payload.attempts.map((attempt) => {
      const linkedExam = st.data.exams.find((exam) => exam.examCode === attempt.examCode);
      const totalQuestions = toNumber(
        attempt.totalQuestions,
        toNumber(linkedExam?.totalQuestions, toNumber(linkedExam?.easyQuestionCount) + toNumber(linkedExam?.mediumQuestionCount) + toNumber(linkedExam?.difficultQuestionCount))
      );
      const correctAnswers = toNumber(attempt.correctAnswers);
      const wrongAnswers = toNumber(attempt.wrongAnswers);
      const unansweredQuestions = toNumber(attempt.unansweredQuestions, Math.max(totalQuestions - correctAnswers - wrongAnswers, 0));
      const score = toNumber(attempt.obtainedMarks, toNumber(attempt.score));
      const percentage = resolvePercentage(score, attempt.percentage, toNumber(attempt.totalMarks, linkedExam?.totalMarks || 0));
      return {
        examCode: attempt.examCode,
        score,
        percentage,
        resultStatus: percentage >= 40 ? 'Pass' : 'Fail',
        passed: percentage >= 40,
        correctAnswers,
        wrongAnswers,
        unansweredQuestions,
        timeTakenSeconds: toNumber(attempt.timeTakenSeconds),
        grade: attempt.grade || (percentage >= 90 ? 'O' : percentage >= 80 ? 'A+' : percentage >= 70 ? 'A' : percentage >= 60 ? 'B+' : percentage >= 50 ? 'B' : 'F'),
        submittedAt: attempt.endTime || attempt.updatedAt || attempt.createdAt || null,
        totalQuestions,
        easyCorrect: toNumber(attempt.easyCorrect),
        mediumCorrect: toNumber(attempt.mediumCorrect),
        difficultCorrect: toNumber(attempt.difficultCorrect ?? attempt.hardCorrect),
        hardCorrect: toNumber(attempt.hardCorrect ?? attempt.difficultCorrect),
        easyWrong: toNumber(attempt.easyWrong),
        mediumWrong: toNumber(attempt.mediumWrong),
        difficultWrong: toNumber(attempt.difficultWrong ?? attempt.hardWrong),
        hardWrong: toNumber(attempt.hardWrong ?? attempt.difficultWrong)
      };
    }) : st.data.results);
    st.data.certs = Array.isArray(payload.certificates) ? payload.certificates.map((cert) => ({
      ...cert,
      revoked: Boolean(cert.revoked),
      examTitle: cert.examTitle || cert.examCode || 'Exam Certificate',
      issuedAt: cert.issuedAt || cert.updatedAt || cert.createdAt || null
    })) : st.data.certs;
    if (Array.isArray(payload.leaderboardGlobal)) {
      st.data.leaderboard.global = normalizeLeaderboardRows(payload.leaderboardGlobal);
    }
    st.data.analytics = normalizeAnalyticsSnapshot(payload.analytics || dashboard.analytics || st.data.analytics, st.data.results);

    save(K.p, st.profile);
    save(K.ea, st.examAttemptIds);
  }

  async function fetchStudentBootstrapPayload() {
    const safeObject = (value) => (value && typeof value === 'object' ? value : {});
    const unwrapApiResponse = (value) => {
      const object = safeObject(value);
      const nested = safeObject(object.data);
      return Object.keys(nested).length ? { ...object, ...nested } : object;
    };
    const requests = {
      bootstrap: apiRequest('/student/bootstrap'),
      certificates: apiRequest('/student/certificates'),
      dashboard: apiRequest('/student/dashboard'),
      stats: apiRequest('/student/stats'),
      alerts: apiRequest('/student/alerts'),
      performance: apiRequest('/student/performance'),
      weakTopics: apiRequest('/student/weak-topics')
    };

    const [bootstrap, certificates, dashboard, stats, alerts, performance, weakTopics] = await Promise.allSettled([
      requests.bootstrap,
      requests.certificates,
      requests.dashboard,
      requests.stats,
      requests.alerts,
      requests.performance,
      requests.weakTopics
    ]);

    const payload = unwrapApiResponse(bootstrap.status === 'fulfilled' ? bootstrap.value : null);

    if (
      payload &&
      typeof payload === 'object' &&
      payload.dashboard &&
      Array.isArray(payload.certificates) &&
      Array.isArray(payload.attempts) &&
      Array.isArray(payload.results) &&
      Array.isArray(payload.exams)
    ) {
      return payload;
    }

    const certificatesValue = unwrapApiResponse(certificates.status === 'fulfilled' ? certificates.value : null);
    const dashboardValue = unwrapApiResponse(dashboard.status === 'fulfilled' ? dashboard.value : null);
    const statsValue = unwrapApiResponse(stats.status === 'fulfilled' ? stats.value : null);
    const alertsValue = unwrapApiResponse(alerts.status === 'fulfilled' ? alerts.value : null);
    const performanceValue = unwrapApiResponse(performance.status === 'fulfilled' ? performance.value : null);
    const weakTopicsValue = unwrapApiResponse(weakTopics.status === 'fulfilled' ? weakTopics.value : null);

    if (Array.isArray(certificatesValue.certificates) && certificatesValue.certificates.length) {
      payload.certificates = certificatesValue.certificates;
      payload.certificateCount = certificatesValue.certificateCount ?? certificatesValue.certificates.length;
    }

    if (!payload.dashboard && Object.keys(dashboardValue).length) {
      payload.dashboard = dashboardValue;
    }
    if (!payload.dashboard && Object.keys(statsValue).length) {
      payload.dashboard = {
        totalExams: statsValue.totalExams ?? 0,
        attemptedCount: statsValue.attempted ?? statsValue.attemptedCount ?? 0,
        averageScore: statsValue.averageScore ?? 0,
        certificatesEarned: statsValue.certificates ?? statsValue.certificatesEarned ?? 0,
        performanceTrend: performanceValue.trend || [],
        attempted: []
      };
    }
    if (!payload.analytics && Object.keys(performanceValue).length) {
      payload.analytics = performanceValue;
    }
    if (!payload.alerts && Object.keys(alertsValue).length) {
      payload.alerts = alertsValue;
    }
    if (!payload.weakTopics && Object.keys(weakTopicsValue).length) {
      payload.weakTopics = weakTopicsValue;
    }

    return payload;
  }

  let booting = true;
  const el = {};
  const ico = {
    menu: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>',
    filter: '<svg viewBox="0 0 24 24"><path d="M4 5h16l-6 7v5l-4 2v-7z"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M15 17H5l1.4-2.1A2 2 0 0 0 7 13.7V10a5 5 0 0 1 10 0v3.7c0 .4.1.8.3 1.1L18 17h-3"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>',
    chevron: '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
    collapse: '<svg viewBox="0 0 24 24"><path d="M10 5 4 12l6 7"/><path d="M20 12H4"/><path d="M14 5v14"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1l2.1-2.1M17 7l2.1-2.1"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20 13.5A8.5 8.5 0 1 1 10.5 4 7 7 0 0 0 20 13.5z"/></svg>',
    system: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="11" rx="2"/><path d="M8 19h8M12 16v3"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v6h-6"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M13 2l1.8 6.2L21 10l-6.2 1.8L13 18l-1.8-6.2L5 10l6.2-1.8L13 2z"/><path d="M4 20h16"/></svg>',
    dashboard: '<svg viewBox="0 0 24 24"><path d="M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z"/></svg>',
    exams: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16H7z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
    results: '<svg viewBox="0 0 24 24"><path d="M5 20V4"/><path d="M5 20h14"/><path d="M8 15l3-3 2 2 4-5"/></svg>',
    certificates: '<svg viewBox="0 0 24 24"><path d="M6 3h12v14H6z"/><path d="M10 17v4l2-1.5L14 21v-4"/><path d="M9 8h6M9 11h6"/></svg>',
    leaderboard: '<svg viewBox="0 0 24 24"><path d="M5 20h14"/><path d="M8 20V9h3v11"/><path d="M13 20V4h3v16"/></svg>',
    profile: '<svg viewBox="0 0 24 24"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/></svg>',
    analytics: '<svg viewBox="0 0 24 24"><path d="M5 19V5"/><path d="M5 19h14"/><path d="M8 16v-4M12 16V8M16 16v-6"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><path d="M12 15.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5z"/><path d="M19.4 15a1.8 1.8 0 0 0 .4 2l.1.1-1.8 3.1-.1-.1a1.8 1.8 0 0 0-2-.4l-.3.1a1.8 1.8 0 0 0-1.1 1.6V22H9.4v-.6a1.8 1.8 0 0 0-1.1-1.6l-.3-.1a1.8 1.8 0 0 0-2 .4l-.1.1L4.1 17l.1-.1a1.8 1.8 0 0 0 .4-2l-.1-.3A1.8 1.8 0 0 0 2.9 13H2V11h.6a1.8 1.8 0 0 0 1.6-1.1l.1-.3a1.8 1.8 0 0 0-.4-2l-.1-.1L5.6 4.4l.1.1a1.8 1.8 0 0 0 2 .4l.3-.1A1.8 1.8 0 0 0 9.1 3.2V2h5.8v.6a1.8 1.8 0 0 0 1.1 1.6l.3.1a1.8 1.8 0 0 0 2-.4l.1-.1L20.9 7l-.1.1a1.8 1.8 0 0 0-.4 2l.1.3A1.8 1.8 0 0 0 21.1 11h.9v2h-.6a1.8 1.8 0 0 0-1.6 1.1z"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7A2 2 0 0 1 22 16.9z"/></svg>',
    logout: '<svg viewBox="0 0 24 24"><path d="M10 17l-1.5-1.5L11 13H4V11h7l-2.5-2.5L10 7l5 5z"/><path d="M20 4v16H9"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.9 6 6.6.9-4.8 4.7 1.1 6.6-5.8-3.1-5.8 3.1 1.1-6.6-4.8-4.7 6.6-.9z"/></svg>',
    calendar: '<svg viewBox="0 0 24 24"><path d="M7 3v3M17 3v3"/><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3 20 6v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V6l8-3z"/><path d="M9.5 12.2 11.2 14 15 10.2"/></svg>',
    help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.8 2.8 0 1 1 4.4 2.3c-.8.5-1.4 1-1.4 2.2"/><path d="M12 17h.01"/></svg>',
    brain: '<svg viewBox="0 0 24 24"><path d="M9 5a3 3 0 0 0-3 3v1a3 3 0 0 0 0 6v1a3 3 0 0 0 3 3"/><path d="M15 5a3 3 0 0 1 3 3v1a3 3 0 0 1 0 6v1a3 3 0 0 1-3 3"/><path d="M12 4v16"/><path d="M9 9a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.58 16.14a6 6 0 0 1 6.84 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/></svg>',
    alarm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6M19 3l3 6M12 21v-1"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/></svg>',
    pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
    'monitor-check': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><path d="m9 10 2 2 4-4"/></svg>',
    'face-scan': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    headphones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2" ry="2"/></svg>',
    'user-outline': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    'clipboard-check': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="m9 14 2 2 4-4"/></svg>'
  };
  const badge = { PLATINUM: 'success', GOLD: 'warning', SILVER: 'neutral', BRONZE: 'danger' };
  const statusClass = { available: 'available', upcoming: 'upcoming', resume: 'resume', closed: 'closed' };
  const statusLabel = { available: 'AVAILABLE', upcoming: 'UPCOMING', resume: 'RESUME', closed: 'CLOSED' };
  const examTabMap = { all: 'all', available: 'available', upcoming: 'upcoming', completed: 'completed', resume: 'resume' };
  const leaderboardBadge = (pctValue) => {
    const value = Number(pctValue) || 0;
    if (value >= 90) return { label: 'Top Performer', tone: 'top' };
    if (value >= 75) return { label: 'Excellent', tone: 'excellent' };
    if (value >= 60) return { label: 'Good', tone: 'good' };
    return { label: 'Needs Improvement', tone: 'needs' };
  };
  const svg = (n) => `<span class="svg-icon">${ico[n] || icoExt[n] || ico.spark}</span>`;
  const initials = (n) => (n || 'Student').split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
  const avatar = (n) => `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#8b5cf6"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#g)"/><text x="48" y="57" text-anchor="middle" font-family="Arial" font-size="30" font-weight="700" fill="#fff">${initials(n)}</text></svg>`)}`;
  const isMobile = () => matchMedia('(max-width: 768px)').matches;
  const themeQuery = matchMedia('(prefers-color-scheme: dark)');
  const progressWidth = (difficulty, exam) => {
    const total = Math.max((exam.easyQuestionCount || 0) + (exam.mediumQuestionCount || 0) + (exam.difficultQuestionCount || 0), 1);
    const value = difficulty === 'easy'
      ? exam.easyQuestionCount || 0
      : difficulty === 'medium'
        ? exam.mediumQuestionCount || 0
        : exam.difficultQuestionCount || 0;
    return clamp((value / total) * 100, 8, 100);
  };
  const formatDuration = (seconds = 0) => {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}m ${secs.toString().padStart(2, '0')}s`;
  };
  const formatDate = (value) => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value || '-';
    return d.toLocaleDateString([], { month: 'short', day: '2-digit', year: 'numeric' });
  };
  const examWindowSeed = {
    'CS-201': { registered: false, offsetMinutes: 12 },
    'CC-118': { registered: false, offsetMinutes: 18 },
    'CY-104': { registered: false, offsetMinutes: 42 },
    'TC-107': { registered: false, offsetMinutes: 84 },
    'DV-330': { registered: false, offsetMinutes: 126 },
    'MD-208': { registered: false, offsetMinutes: 168 },
    'CS-214': { registered: true, offsetMinutes: 48 },
    'CS-225': { registered: true, offsetMinutes: 22 },
    'CS-238': { registered: true, offsetMinutes: -5 },
    'AI-301': { registered: true, offsetMinutes: 1560 },
    'SE-210': { registered: true, offsetMinutes: 4500 },
    'MA-109': { registered: true, offsetMinutes: 7260 },
    'CS-101': { registered: true, offsetMinutes: -24 },
    'AI-302': { registered: true, offsetMinutes: -90 }
  };
  const getExamDate = (exam) => {
    const d = new Date(exam?.startAt || exam?.startTime || exam?.examStartTime || 0);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  };
  const getExamEndDate = (exam) => {
    const rawEnd = exam?.endAt || exam?.endTime || exam?.examEndTime;
    if (rawEnd) {
      const parsed = new Date(rawEnd);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date(getExamDate(exam).getTime() + (Number(exam?.durationMinutes || 0) * 60000));
  };
  const formatExamTime = (exam) => getExamDate(exam).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const formatExamDateTime = (exam) => getExamDate(exam).toLocaleString([], { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const formatFullDateTime = (value) => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString([], { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const bestResultForExam = (examCode) => {
    const code = String(examCode || '').trim();
    if (!code) return null;
    const resultRows = Array.isArray(st.data.results) ? st.data.results : [];
    const dashRows = Array.isArray(st.data.dash?.attempts) ? st.data.dash.attempts : [];
    const sourceRows = [...resultRows, ...dashRows];
    const rows = sourceRows.filter((row) => String(row?.examCode || '').trim() === code);
    if (!rows.length) return null;
    return rows.slice().sort((a, b) => {
      const scoreDiff = Number(b.score || 0) - Number(a.score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      const pctDiff = Number(b.percentage || 0) - Number(a.percentage || 0);
      if (pctDiff !== 0) return pctDiff;
      const aTime = new Date(a.submittedAt || a.evaluatedAt || a.updatedAt || a.createdAt || 0).getTime();
      const bTime = new Date(b.submittedAt || b.evaluatedAt || b.updatedAt || b.createdAt || 0).getTime();
      return bTime - aTime;
    })[0] || null;
  };
  function examRuntimeState(exam) {
    const startAt = getExamDate(exam);
    const endAt = getExamEndDate(exam);
    const now = Date.now();
    const registered = !!st.examRegistration[exam.examCode];
    const result = bestResultForExam(exam.examCode);
    const attemptsRemaining = calculateAttemptsRemaining(exam);
    const attemptsUsed = Number(exam?.attemptsUsed || 0);
    const hasAttemptHistory = Boolean(
      attemptsUsed > 0
      || exam?.resumeAttemptId
      || st.examSessions[exam.examCode]
      || result
    );
    const expired = now > endAt.getTime() || String(exam?.status || '').toLowerCase() === 'closed';
    const attemptsDepleted = attemptsRemaining <= 0;
    const closed = expired || attemptsDepleted;
    const passed = !!(result && (result.passed || String(result.result || '').toUpperCase() === 'PASS'));
    const failed = !!(result && !passed);
    const resumeEligible = !closed && (
      !!exam.resumeAttemptId
      || !!st.examSessions[exam.examCode]
      || (hasAttemptHistory && !result)
      || String(exam?.status || '').toLowerCase() === 'resume'
    );
    const sessionStarted = !closed && (
      !!exam.resumeAttemptId
      || !!st.examSessions[exam.examCode]
      || (hasAttemptHistory && !result)
      || resumeEligible
      || String(exam?.status || '').toLowerCase() === 'resume'
    );
    const reexamEligible = !closed && failed && attemptsRemaining > 0;

    // Use backend-provided registration phase times
    const registrationStartTime = exam.registrationStartTime ? new Date(exam.registrationStartTime) : null;
    const phase1EndTime = exam.phase1EndTime ? new Date(exam.phase1EndTime) : null;
    const phase2StartTime = exam.phase2StartTime ? new Date(exam.phase2StartTime) : null;

    // Registration closes when exam starts. Phase-2 opens before start.
    const registrationCloseAt = startAt.getTime();
    const verificationOpenAt = phase2StartTime
      ? phase2StartTime.getTime()
      : (phase1EndTime ? phase1EndTime.getTime() : (startAt.getTime() - (30 * 60000)));
    const inPhase2Window = now >= verificationOpenAt && now < registrationCloseAt;

    const registrationOpen = !!exam.registrationOpen
      && (!registrationStartTime || now >= registrationStartTime.getTime())
      && now < registrationCloseAt;
    const preStartLock = false;
    const verificationOpen = now >= verificationOpenAt && now < startAt.getTime();
    const live = now >= startAt.getTime() && now <= endAt.getTime();
    const upcoming = now < startAt.getTime();
    const completed = closed || (passed && !live);
    const minutesUntil = Math.ceil((startAt.getTime() - now) / 60000);
    const minutesUntilVerification = Math.ceil((verificationOpenAt - now) / 60000);
    const minutesUntilRegistrationClose = Math.ceil((registrationCloseAt - now) / 60000);

    return {
      registered,
      sessionStarted,
      result,
      failed,
      completed,
      resumeEligible,
      reexamEligible,
      attemptsRemaining,
      registrationOpen,
      preStartLock,
      verificationOpen,
      minutesUntilVerification,
      minutesUntilRegistrationClose,
      live,
      upcoming,
      expired,
      minutesUntil,
      startAt,
      endAt,
      registrationDeadline: new Date(registrationCloseAt),
      verificationOpenAt: new Date(verificationOpenAt),
      currentPhase: exam.currentRegistrationPhase || 'CLOSED',
      requiresPhase2Verification: !!exam.requiresPhase2Verification || inPhase2Window
    };
  }
  function canEnterExamNow(exam) {
    const state = examRuntimeState(exam);
    return Boolean(state && state.live && !state.expired);
  }
  const icoExt = {
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3 20 6v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V6l8-3z"/><path d="M9.5 12.2 11.2 14 15 10.2"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="11" rx="2"/><path d="M9 7l1.5-3h3L15 7"/><circle cx="12" cy="12.5" r="3.5"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V8a4 4 0 1 1 8 0v2"/></svg>',
    ai: '<svg viewBox="0 0 24 24"><path d="M8 5h8M6 9h12M8 13h8M10 17h4"/><path d="M4 4h16v16H4z"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>'
  };
  function examActionForView(exam, view = 'catalog') {
    const state = examRuntimeState(exam);
    if (view === 'my') {
      if (!state.registered) return null;
      if (state.resumeEligible || state.sessionStarted) {
        if (canEnterExamNow(exam)) {
          return { label: 'Resume Exam', action: 'exam-access', tone: 'primary', hint: 'Saved session ready to continue.', disabled: false };
        }
        return {
          label: `Starts at ${formatExamTime(exam)}`,
          action: 'exam-detail',
          tone: 'ghost',
          hint: `Your saved session unlocks in ${Math.max(state.minutesUntil, 0)} min.`,
          disabled: true
        };
      }
      if (state.reexamEligible) {
        return { label: 'Re-Exam', action: 'exam-reexam-ready', tone: 'primary', hint: 'Eligible for another verified attempt.', disabled: false };
      }
      if (state.completed) {
        return { label: state.expired ? 'Closed' : 'Completed', action: 'exam-detail', tone: 'ghost', hint: state.expired ? 'Session closed.' : 'Attempt limit reached or result finalized.', disabled: true };
      }
      if (canEnterExamNow(exam)) {
        return { label: 'Enter Exam', action: 'exam-access', tone: 'primary', hint: 'Exam is live now.', disabled: false };
      }
      if (state.expired) {
        return { label: 'Expired', action: 'exam-detail', tone: 'ghost', hint: 'Session closed.', disabled: true };
      }
      if (state.verificationOpen) {
        const liveNow = canEnterExamNow(exam);
        return {
          label: 'Enter Exam',
          action: 'exam-access',
          tone: liveNow ? 'primary' : 'ghost',
          hint: liveNow ? 'Exam is live now.' : 'Registered & Verified. Unlocks at scheduled start time.',
          disabled: !liveNow
        };
      }
      if (state.preStartLock) {
        return {
          label: 'Verification Soon',
          action: 'exam-detail',
          tone: 'ghost',
          hint: `Verification opens in ${Math.max(state.minutesUntilVerification, 0)} min.`,
          disabled: true
        };
      }
      return { label: `Starts at ${formatExamTime(exam)}`, action: 'exam-start', tone: 'ghost', hint: `Opens in ${state.minutesUntil} min.`, disabled: true };
    }

    if (!state.registered) {
      if (state.registrationOpen) {
        if (state.currentPhase === 'PHASE2' || state.requiresPhase2Verification) {
          return {
            label: 'Register (Phase 2)',
            action: 'exam-register-phase2',
            tone: 'warning',
            hint: `Additional verification required. Closes in ${Math.max(state.minutesUntilRegistrationClose, 0)} min.`,
            disabled: false
          };
        }
        return {
          label: 'Register (Phase 1)',
          action: 'exam-register',
          tone: 'primary',
          hint: `Registration open. Closes in ${Math.max(state.minutesUntilRegistrationClose, 0)} min.`,
          disabled: false
        };
      }
      if (state.upcoming && !state.expired && !state.result) {
        return {
          label: 'Upcoming',
          action: 'exam-detail',
          tone: 'warning',
          hint: `Registration opens in ${Math.max(state.minutesUntil, 0)} min.`,
          disabled: true
        };
      }
      if (state.preStartLock || state.verificationOpen || state.live) {
        return {
          label: 'Registration Closed',
          action: 'exam-detail',
          tone: 'ghost',
          hint: state.preStartLock
            ? `Registration closed. Verification opens in ${Math.max(state.minutesUntilVerification, 0)} min.`
            : 'Registration closed for this exam window.',
          disabled: true
        };
      }
      return { label: 'Closed', action: 'exam-detail', tone: 'ghost', hint: 'Registration closed.', disabled: true };
    }
    if (canEnterExamNow(exam)) {
      return { label: 'Enter Exam', action: 'exam-access', tone: 'primary', hint: 'Exam is live now.', disabled: false };
    }
    if (state.expired || state.result) {
      return { label: 'Closed', action: 'exam-detail', tone: 'ghost', hint: 'Expired or completed.', disabled: true };
    }
    if (state.sessionStarted) {
      return { label: 'Waiting for Start', action: 'exam-detail', tone: 'ghost', hint: `The exam opens at ${formatExamDateTime(exam)}.`, disabled: true };
    }
    if (state.verificationOpen) {
      return { label: 'Verified', action: 'exam-detail', tone: 'ghost', hint: 'Verification completed. The exam will open at the scheduled start time.', disabled: true };
    }
    if (state.preStartLock) {
      return {
        label: 'Verification Soon',
        action: 'exam-detail',
        tone: 'ghost',
        hint: `Opens in ${Math.max(state.minutesUntilVerification, 0)} min.`,
        disabled: true
      };
    }
    return { label: `Starts at ${formatExamTime(exam)}`, action: 'exam-start', tone: 'ghost', hint: `Opens in ${state.minutesUntil} min.`, disabled: true };
  }
  function examCatalogGroup(exam) {
    const state = examRuntimeState(exam);
    if (state.registered) return null;
    if (state.expired || state.result) return 'closed';
    if (state.registrationOpen) return 'unregistered';
    if (state.upcoming) return 'upcoming';
    return 'closed';
  }
  function myExamGroup(exam) {
    const state = examRuntimeState(exam);
    if (!state.registered) return null;
    if (state.sessionStarted || state.resumeEligible) return 'resume';
    if (state.reexamEligible) return 'reexam';
    if (state.completed || state.expired) return 'completed';
    return 'registered';
  }
  function examVisibleLabel(exam, view = 'catalog') {
    const state = examRuntimeState(exam);
    if (view === 'my') {
      if (state.sessionStarted || state.resumeEligible) return 'SESSION SAVED';
      if (state.reexamEligible || state.failed) return 'RE-EXAM';
      if (state.completed) return state.expired ? 'CLOSED' : 'COMPLETED';
      if (state.live) return 'LIVE';
      if (state.preStartLock) return 'VERIFICATION SOON';
      return 'REGISTERED';
    }
    if (!state.registered) return state.registrationOpen ? 'UNREGISTERED' : state.upcoming ? 'UPCOMING' : 'REG CLOSED';
    if (state.expired || state.result) return 'CLOSED';
    if (state.live) return 'LIVE';
    return state.verificationOpen ? 'START SOON' : state.preStartLock ? 'VERIFICATION SOON' : 'UPCOMING';
  }
  function examGroupTone(exam, view = 'catalog') {
    const state = examRuntimeState(exam);
    if (view === 'my') {
      if (state.sessionStarted || state.resumeEligible) return 'warning';
      if (state.reexamEligible || state.failed) return 'danger';
      if (state.completed) return 'neutral';
      if (state.live) return 'success';
      if (state.preStartLock) return 'neutral';
      return 'success';
    }
    if (!state.registered) return state.registrationOpen ? 'danger' : state.upcoming ? 'warning' : 'neutral';
    if (state.expired || state.result) return 'neutral';
    if (state.live) return 'success';
    return state.verificationOpen ? 'warning' : 'neutral';
  }
  function calculateAttemptsRemaining(exam) {
    const max = Number(exam?.maxAttempts || 0);
    const used = Number(exam?.attemptsUsed || 0);
    return Math.max(max - used, 0);
  }
  function calculateTimeRemaining(exam) {
    const state = examRuntimeState(exam);
    const remainingMs = Math.max(state.endAt.getTime() - Date.now(), 0);
    const minutes = Math.floor(remainingMs / 60000);
    const seconds = Math.floor((remainingMs % 60000) / 1000);
    return { remainingMs, minutes, seconds, urgent: remainingMs > 0 && remainingMs <= 5 * 60000 };
  }
  function closeExamCardMenus() {
    $$('.exam-card-menu.is-open').forEach((menu) => {
      menu.classList.remove('is-open');
      const btn = $('.exam-card-menu-btn', menu);
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }
  function toggleExamCardMenu(btn) {
    const menu = btn?.closest('.exam-card-menu');
    if (!menu) return;
    const open = menu.classList.contains('is-open');
    closeExamCardMenus();
    if (!open) {
      menu.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
    }
  }
  function formatExamDescription(desc) {
    if (!desc) return '<p>No description available.</p>';
    if (desc.includes('Phase 1') || desc.includes('Phase 2')) {
      return `
        <div class="stages-timeline">
          <div class="timeline-step">
            <div class="step-badge">1</div>
            <div class="step-content">
              <h5>Phase 1: Registration Window</h5>
              <p>Opens far in advance (e.g., 2+ days prior) at T-24h. Closed automatically when registration closes.</p>
            </div>
          </div>
          <div class="timeline-step">
            <div class="step-badge">2</div>
            <div class="step-content">
              <h5>Phase 2: Verification Window</h5>
              <p>Opens 1-2 hours before start, closing ~60 mins prior. Requires facial/identity validation.</p>
            </div>
          </div>
          <div class="timeline-step">
            <div class="step-badge">3</div>
            <div class="step-content">
              <h5>Live Exam Access</h5>
              <p>Opens immediately at scheduled start. Proctoring is active and logs violations in real time.</p>
            </div>
          </div>
        </div>
        <div class="stages-rules-grid">
          <div class="rules-card">
            <h6>Time Windows</h6>
            <ul>
              <li><strong>&gt; 24 hours:</strong> Opens at T-24h</li>
              <li><strong>2 - 24 hours:</strong> Opens immediately</li>
              <li><strong>1 - 2 hours:</strong> Opens immediately, closes in ~60m</li>
            </ul>
          </div>
          <div class="rules-card">
            <h6>Active Triggers</h6>
            <ul>
              <li><strong>Skipped:</strong> Phase 2 active immediately</li>
              <li><strong>T-1h past:</strong> Live active right away</li>
              <li><strong>At exam start:</strong> Registration closed</li>
            </ul>
          </div>
        </div>
      `;
    }
    return `<p>${escapeHtml(desc)}</p>`;
  }

  function openExamDetailModal(exam) {
    const totalQuestions = toNumber(exam?.totalQuestions, toNumber(exam?.easyQuestionCount) + toNumber(exam?.mediumQuestionCount) + toNumber(exam?.difficultQuestionCount));
    const state = examRuntimeState(exam);
    const startAt = getExamDate(exam);
    const endAt = state.endAt;
    const detailAction = examActionForView(exam, st.examRegistration[exam.examCode] ? 'my' : 'catalog');
    const accessLabel = state.live ? 'Live' : state.expired ? 'Closed' : exam?.registrationOpen ? 'Registration Open' : 'Registration Closed';
    const infoTone = exam?.status === 'closed' ? 'locked' : exam?.status === 'resume' ? 'resume' : exam?.status === 'available' ? 'live' : 'warning';
    const infoLabel = exam?.status === 'closed' ? 'Closed' : exam?.status === 'resume' ? 'Resume' : exam?.status === 'available' ? 'Available' : 'Upcoming';
    const sessionSummary = state.sessionStarted ? `
      <div class="result-modal-panel exam-detail-panel">
        <div class="exam-detail-section-head">
          <span>Session Summary</span>
          <small>Saved attempt</small>
        </div>
        <div class="detail-grid">
          <div class="detail-item"><span>Attempt</span><strong>#${exam.attemptNumber || 1}</strong></div>
          <div class="detail-item"><span>Score</span><strong>${exam.percentage || 0}%</strong></div>
          <div class="detail-item"><span>Obtained</span><strong>${exam.obtainedMarks || 0}/${exam.totalMarks}</strong></div>
          <div class="detail-item"><span>Time Taken</span><strong>${formatDuration(exam.timeTakenSeconds || 0)}</strong></div>
        </div>
      </div>` : '';
    modal({
      kicker: 'Exam Details',
      title: `${exam.examCode} - ${exam.title}`,
      body: `
        <div class="exam-detail-shell">
          <div class="result-modal-hero exam-detail-hero exam-detail-hero--animated">
            <div class="result-modal-hero-copy">
              <span class="result-modal-code">${exam.examCode}</span>
              <h4>${exam.subject}</h4>
              <p>Duration ${toNumber(exam.durationMinutes)} min | Total Marks ${toNumber(exam.totalMarks)} | Passing Marks ${toNumber(exam.passingMarks)}</p>
              <div class="exam-detail-metrics">
                <span class="exam-detail-metric"><strong>${toNumber(exam.durationMinutes)}</strong><small>Minutes</small></span>
                <span class="exam-detail-metric"><strong>${toNumber(exam.totalMarks)}</strong><small>Total Marks</small></span>
                <span class="exam-detail-metric"><strong>${toNumber(exam.passingMarks)}</strong><small>Passing Marks</small></span>
              </div>
            </div>
            <span class="result-badge ${infoTone}">${infoLabel}</span>
          </div>
          <div class="result-modal-grid exam-detail-grid">
            <div class="result-modal-panel exam-detail-panel">
              <div class="exam-detail-section-head">
                <span>Exam Info</span>
                <small>Question distribution</small>
              </div>
              <div class="detail-grid">
                <div class="detail-item"><span>Easy</span><strong>${toNumber(exam.easyQuestionCount)}</strong></div>
                <div class="detail-item"><span>Medium</span><strong>${toNumber(exam.mediumQuestionCount)}</strong></div>
                <div class="detail-item"><span>Hard</span><strong>${toNumber(exam.difficultQuestionCount)}</strong></div>
                <div class="detail-item"><span>Total</span><strong>${totalQuestions}</strong></div>
                <div class="detail-item"><span>Negative Marks</span><strong>${toNumber(exam.negativeMarks)}</strong></div>
                <div class="detail-item"><span>Attempts</span><strong>${toNumber(exam.maxAttempts)}</strong></div>
              </div>
            </div>
          <div class="result-modal-panel exam-detail-panel">
            <div class="exam-detail-section-head">
              <span>Schedule</span>
              <small>Window and access</small>
            </div>
            <div class="detail-grid">
              <div class="detail-item"><span>Exam Start</span><strong>${formatFullDateTime(startAt)}</strong></div>
              <div class="detail-item"><span>Exam End</span><strong>${formatFullDateTime(endAt)}</strong></div>
              <div class="detail-item"><span>Window</span><strong>${accessLabel}</strong></div>
              <div class="detail-item"><span>Access</span><strong>${exam?.registrationOpen ? 'Registration Open' : 'Registration Closed'}</strong></div>
            </div>
          </div>
          ${sessionSummary}
          </div>
          <div class="result-modal-note exam-detail-note">
            <strong>Exam Stages & Description</strong>
            <div class="description-content">${formatExamDescription(exam.description)}</div>
          </div>
        </div>
      </div>
      `,
      foot: `
        ${detailAction && !detailAction.disabled && detailAction.action !== 'exam-detail'
          ? `<button class="btn primary" type="button" data-action="${detailAction.action}" data-code="${exam.examCode}">${escapeHtml(detailAction.label)}</button>`
          : ''}
        <button class="btn ghost" data-close-modal type="button">Close</button>`
    });
  }
  function renderVerificationBadge(exam) {
    if (!exam?.verificationRequired) return '';
    if (isExamVerificationComplete(exam.examCode)) {
      return `
        <div class="exam-pill verification-badge verification-badge--complete" title="Identity verification completed">
          ${svg('shield')}
          <span>Verification Completed</span>
        </div>`;
    }
    return `
      <div class="exam-pill verification-badge" data-action="exam-start" data-code="${exam.examCode}" title="Complete identity verification before starting exam">
        ${svg('shield')}
        <span>Verification Required</span>
      </div>`;
  }
  function renderProctoringIndicator(exam) {
    if (!exam?.proctoringEnabled) return '';
    const chips = [
      [exam.cameraRequired, 'camera', 'Camera'],
      [exam.microphoneRequired, 'ai', 'AI'],
      [exam.fullscreenRequired, 'lock', 'Fullscreen']
    ].filter(([enabled]) => enabled);
    return `
      <div class="proctoring-indicator" title="AI Proctoring enabled: camera, microphone, and fullscreen checks remain active.">
        <span class="proctoring-label">${svg('ai')}<span>AI Proctoring Enabled</span></span>
        <div class="proctoring-icons">${chips.map(([, icon, label]) => `<span class="proctoring-chip" aria-label="${label} required">${svg(icon)}</span>`).join('')}</div>
      </div>`;
  }
  function renderAttemptCounter(exam) {
    const remaining = calculateAttemptsRemaining(exam);
    const max = Number(exam?.maxAttempts || 0);
    const used = Number(exam?.attemptsUsed || 0);
    const tone = remaining > 1 ? 'good' : remaining === 1 ? 'warn' : 'bad';
    const leftLabel = remaining > 1 ? `${remaining} attempts left` : remaining === 1 ? '1 attempt left' : 'No attempts left';
    return `
      <div class="attempt-counter ${tone}" title="Attempts remaining for this exam">
        <strong>Attempts: ${used} / ${max}</strong>
        <span>${leftLabel}</span>
      </div>`;
  }
  function renderTimeRemainingBadge(exam) {
    const state = examRuntimeState(exam);
    if (!state.live || state.expired) return '';
    const remaining = calculateTimeRemaining(exam);
    const label = remaining.minutes <= 0 ? `Ends in ${remaining.seconds}s` : `Ends in ${remaining.minutes} min`;
    return `
      <div class="time-remaining-badge ${remaining.urgent ? 'urgent' : ''}" title="Live exam countdown">
        ${svg('clock')}
        <span>${label}</span>
      </div>`;
  }
  function renderStatusLegend() {
    if (!el.examStatusLegend) return;
    const items = [
      ['Live', 'live'],
      ['Upcoming', 'upcoming'],
      ['Closed', 'closed'],
      ['Registered', 'registered'],
      ['Verification Required', 'verification'],
      ['Proctoring Enabled', 'proctoring']
    ];
    el.examStatusLegend.innerHTML = items.map(([label, tone]) => `
      <div class="legend-item">
        <span class="legend-dot ${tone}"></span>
        <span>${label}</span>
      </div>
    `).join('');
  }
  const sortExamStartAsc = (a, b) => getExamDate(a).getTime() - getExamDate(b).getTime();
  const sortExamEndDesc = (a, b) => getExamEndDate(b).getTime() - getExamEndDate(a).getTime();
  function hydrateExamSchedule() {
    const now = Date.now();
    st.data.exams.forEach((exam) => {
      const seed = examWindowSeed[exam.examCode] || { registered: true, offsetMinutes: 60 };
      if (!exam.startAt) exam.startAt = new Date(now + (seed.offsetMinutes * 60000)).toISOString();
      if (!exam.examStartTime) exam.examStartTime = exam.startAt;
      if (!exam.examEndTime) exam.examEndTime = getExamEndDate(exam).toISOString();
      if (typeof exam.examStatus !== 'string') exam.examStatus = exam.status || 'available';
      if (typeof exam.verificationRequired !== 'boolean') exam.verificationRequired = true;
      if (typeof exam.proctoringEnabled !== 'boolean') exam.proctoringEnabled = true;
      if (typeof exam.cameraRequired !== 'boolean') exam.cameraRequired = true;
      if (typeof exam.microphoneRequired !== 'boolean') exam.microphoneRequired = true;
      if (typeof exam.fullscreenRequired !== 'boolean') exam.fullscreenRequired = true;
      if (typeof exam.attemptsUsed !== 'number') {
        exam.attemptsUsed = exam.status === 'closed' ? Number(exam.maxAttempts || 0) : exam.status === 'resume' ? Math.max(0, Number(exam.maxAttempts || 1) - 1) : 0;
      }
      if (typeof st.examRegistration[exam.examCode] !== 'boolean') st.examRegistration[exam.examCode] = !!seed.registered;
      if (typeof st.examSessions[exam.examCode] !== 'number') st.examSessions[exam.examCode] = 0;
    });
    save(K.er, st.examRegistration);
    save(K.es, st.examSessions);
  }
  function examAccessState(exam) {
    const startAt = getExamDate(exam);
    const now = Date.now();
    const registered = !!st.examRegistration[exam.examCode];
    const result = bestResultForExam(exam.examCode);
    const attemptsRemaining = calculateAttemptsRemaining(exam);
    const expired = now > getExamEndDate(exam).getTime() || String(exam?.status || '').toLowerCase() === 'closed';
    const completed = expired || attemptsRemaining <= 0;
    const sessionStarted = !completed && !!st.examSessions[exam.examCode];
    const started = !completed && ((sessionStarted && now >= startAt.getTime()) || now >= startAt.getTime());
    const minutesUntil = Math.ceil((startAt.getTime() - now) / 60000);
    const registrationCloseAt = startAt.getTime();
    const verificationOpenAt = startAt.getTime() - (30 * 60000);
    const registrationOpen = now < registrationCloseAt;
    const verificationOpen = now >= verificationOpenAt && now < startAt.getTime();
    const preStartLock = false;

    if (!registered) {
      if (!registrationOpen) {
        return {
          registered,
          started: false,
          minutesUntil,
          tone: 'ghost',
          disabled: true,
          label: 'Registration Closed',
          action: 'exam-detail',
          hint: preStartLock
            ? `Closed. Verification opens in ${Math.max(Math.ceil((verificationOpenAt - now) / 60000), 0)} min.`
            : 'Registration closed for this exam window.'
        };
      }
      return {
        registered,
        started: false,
        minutesUntil,
        tone: 'primary',
        label: 'Register',
        action: 'exam-register',
        hint: 'Registration is required before verification can begin.'
      };
    }

    if (started) {
      return {
        registered,
        started: true,
        minutesUntil,
        tone: 'primary',
        label: 'Enter Exam',
        action: 'exam-enter',
        hint: sessionStarted ? 'Verified session ready to continue.' : 'Exam window is live.'
      };
    }

    if (completed) {
      return {
        registered,
        started: false,
        minutesUntil,
        tone: 'ghost',
        disabled: true,
        label: 'Completed',
        action: 'exam-detail',
        hint: result ? 'Result finalized for this exam.' : 'Attempt limit reached.'
      };
    }

    if (verificationOpen) {
      return {
        registered,
        started: false,
        minutesUntil,
        tone: 'primary',
        label: 'Start Exam',
        action: 'exam-start',
        hint: 'Verification is available now.'
      };
    }
    if (preStartLock) {
      return {
        registered,
        started: false,
        minutesUntil,
        tone: 'ghost',
        disabled: true,
        label: 'Verification Soon',
        action: 'exam-detail',
        hint: `Opens in ${Math.max(Math.ceil((verificationOpenAt - now) / 60000), 0)} min.`
      };
    }

    return {
      registered,
      started: false,
      minutesUntil,
      tone: 'ghost',
      disabled: true,
      label: `Starts at ${formatExamTime(exam)}`,
      action: 'exam-start',
      hint: `Opens in ${minutesUntil} min.`
    };
  }
  const verificationRules = [
    'Webcam monitoring enabled',
    'Microphone monitoring enabled',
    'Fullscreen mandatory',
    'Tab switching prohibited',
    'AI cheating detection active',
    'Auto submission on violation'
  ];
  const verificationTerms = [
    'Identity verification consent',
    'Recording consent',
    'Data usage policy',
    'Academic integrity policy'
  ];
  const securityIndicators = [
    'AI Proctoring Enabled',
    'Face Verification Required',
    'Session will be recorded',
    'Identity match enforced'
  ];
  function createDefaultExamForm(exam) {
    return {
      fullName: st.profile.fullName || '',
      registrationNumber: st.profile.rollNumber || '',
      email: st.profile.email || '',
      department: st.profile.department || '',
      academicYear: st.profile.year || '',
      examName: exam?.title || '',
      examStartTime: formatExamDateTime(exam),
      mobileNumber: st.profile.phone || '',
      emergencyContact: '',
      currentLocation: '',
      idConfirmationNumber: '',
      rulesAccepted: false,
      termsAccepted: false,
      camMicConsent: false,
      declarationAccepted: false,
      registrationConfirmed: false,
      phase2VerificationCode: '',
      phase2Confirmed: false
    };
  }
  const activeLeaderboardRows = () => st.data.leaderboard[st.leaderboard.mode] || [];
  const sortBySubmittedAtDesc = (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
  const busyCopy = {
    'exam-instructions': 'Loading instructions...',
    'exam-start': 'Preparing exam...',
    'exam-access': 'Opening exam access...',
    'exam-register': 'Registering student...',
    'exam-reexam-ready': 'Preparing re-exam...',
    'exam-enter': 'Opening exam...',
    'exam-enter-confirm': 'Entering exam...',
    'exam-schedule': 'Opening schedule...',
    'result-view': 'Opening result...',
    'certificate-preview': 'Fetching certificate...',
    'certificate-download': 'Preparing download...',
    'certificate-verify': 'Verifying certificate...',
    'refresh-dashboard': 'Refreshing dashboard...',
    'results-reset': 'Resetting filters...',
    'edit-profile': 'Opening editor...',
    'save-profile': 'Saving changes...'
  };
  const isBusy = (btn) => btn?.classList.contains('is-loading');
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const searchValue = (value) => String(value ?? '').trim().toLowerCase();
  const fieldMatches = (query, values) => !query || values.some((value) => searchValue(value).includes(query));
  const resultExam = (row) => st.data.exams.find((exam) => String(exam.examCode || '') === String(row.examCode || '')) || null;
  function globalSearchItems(query) {
    const q = searchValue(query);
    if (!q) return [];
    const items = [];
    (st.data.exams || []).forEach((exam) => {
      const group = myExamGroup(exam) ? 'my-exams' : 'exams';
      if (!fieldMatches(q, [exam.title, exam.examCode, exam.subject, exam.status, exam.durationMinutes, exam.totalMarks, group])) return;
      items.push({
        type: group,
        icon: 'exams',
        title: exam.title || exam.examCode || 'Exam',
        meta: `${exam.examCode || 'Exam'} · ${exam.subject || statusLabel[exam.status] || exam.status || 'Exam'}`,
        query: exam.examCode || exam.title || '',
        code: exam.examCode || ''
      });
    });
    (st.data.results || []).forEach((row) => {
      const exam = resultExam(row);
      if (!fieldMatches(q, [row.examCode, row.resultStatus, row.grade, row.percentage, formatDate(row.submittedAt), exam?.title, exam?.subject])) return;
      items.push({
        type: 'results',
        icon: 'results',
        title: exam?.title || row.examCode || 'Result',
        meta: `${row.examCode || 'Exam'} · ${pct(row.percentage)} · ${row.resultStatus || (row.passed ? 'Pass' : 'Fail')}`,
        query: row.examCode || exam?.title || '',
        code: row.id ?? row.attemptId ?? row.examCode ?? ''
      });
    });
    (st.data.certs || []).forEach((cert) => {
      if (!fieldMatches(q, [cert.certificateId, cert.examTitle, cert.examCode, cert.studentName, cert.grade, cert.department, cert.rollNumber])) return;
      items.push({
        type: 'certificates',
        icon: 'certificates',
        title: cert.examTitle || cert.certificateId || 'Certificate',
        meta: `${cert.certificateId || 'Certificate'} · Grade ${cert.grade || '-'}`,
        query: cert.certificateId || cert.examTitle || cert.examCode || '',
        code: cert.certificateId || ''
      });
    });
    activeLeaderboardRows().forEach((row) => {
      if (!fieldMatches(q, [leaderboardDisplayName(row), leaderboardDisplayId(row), row.rank, row.score, row.percentage])) return;
      items.push({
        type: 'leaderboard',
        icon: 'leaderboard',
        title: leaderboardDisplayName(row),
        meta: `${leaderboardDisplayId(row)} · Rank #${row.rank} · ${pct(row.percentage)}`,
        query: leaderboardDisplayName(row) || leaderboardDisplayId(row),
        code: row.studentId || ''
      });
    });
    return items.slice(0, 8);
  }
  function syncSearchInputs(value) {
    const next = String(value ?? '');
    st.q = next;
    localStorage.setItem(K.q, st.q);
    if (el.topSearch) el.topSearch.value = next;
    if (el.examSearch) el.examSearch.value = next;
    if (el.myExamSearch) el.myExamSearch.value = next;
    if (el.resultsSearch) el.resultsSearch.value = next;
    if (el.certificatesSearch) el.certificatesSearch.value = next;
    if (el.leaderboardSearch) el.leaderboardSearch.value = next;
  }
  function renderTopSearchResults() {
    if (!el.topSearchResults) return;
    const q = el.topSearch?.value || st.q;
    const items = globalSearchItems(q);
    el.topSearchResults.classList.toggle('hidden', !searchValue(q) || !document.activeElement || document.activeElement !== el.topSearch);
    if (!searchValue(q)) {
      el.topSearchResults.innerHTML = '';
      el.topSearchResults.dataset.results = '[]';
      return;
    }
    el.topSearchResults.innerHTML = items.length ? items.map((item, index) => `
      <button type="button" class="top-search-result" role="option" data-search-index="${index}">
        <span class="top-search-result-icon">${svg(item.icon)}</span>
        <span class="top-search-result-copy">
          <strong>${escapeHtml(item.title)}</strong>
          <small>${escapeHtml(item.meta)}</small>
        </span>
        <span class="top-search-result-section">${escapeHtml(item.type.replace('-', ' '))}</span>
      </button>
    `).join('') : '<div class="top-search-empty"><strong>No matches found</strong><span>Try an exam title, code, result, certificate ID, or student name.</span></div>';
    el.topSearchResults.dataset.results = JSON.stringify(items.map((item) => ({ type: item.type, query: item.query, code: item.code })));
  }
  function selectTopSearchResult(index = 0) {
    const items = JSON.parse(el.topSearchResults?.dataset.results || '[]');
    const item = items[index];
    const fallback = el.topSearch?.value || st.q;
    const section = item?.type || st.sec;
    const query = item?.query || fallback;
    if (!query) return;
    syncSearchInputs(query);
    st.results.page = 1;
    st._certPage = 1;
    if (section) setSection(section);
    el.topSearchResults?.classList.add('hidden');
  }
  function setButtonBusy(btn, text) {
    if (!btn) return;
    btn.dataset.originalHtml = btn.innerHTML;
    btn.classList.add('is-loading');
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span class="btn-label">${escapeHtml(text)}</span>`;
  }
  function restoreButton(btn) {
    if (!btn || !btn.classList.contains('is-loading')) return;
    if (btn.dataset.originalHtml != null) btn.innerHTML = btn.dataset.originalHtml;
    btn.classList.remove('is-loading');
    btn.disabled = false;
    delete btn.dataset.originalHtml;
  }
  function actionLoadingText(type, code, btn) {
    if (btn?.dataset.loadingText) return btn.dataset.loadingText;
    return busyCopy[type] || 'Please wait...';
  }
  function bind() { Object.assign(el, { sidebar: $('sidebar'), toggle: $('toggle-sidebar'), logout: $('logoutBtn'), sideNav: $('sideNav'), sidebarAvatar: $('sidebarAvatar'), sidebarName: $('sidebarName'), sidebarRole: $('sidebarRole'), topAvatar: $('topAvatar'), topName: $('topName'), topSearch: $('top-nav-search'), topSearchResults: $('topSearchResults'), notifBtn: $('notifBtn'), topSettingsBtn: $('topSettingsBtn'), notifCount: $('notifCount'), notifNavCount: $('notifNavCount'), notifyDrop: $('notifyDrop'), notifyDropCount: $('notifyDropCount'), notifyList: $('notifyList'), notificationTypeFilter: $('notificationTypeFilter'), markAllReadBtn: $('markAllReadBtn'), clearNotificationsBtn: $('clearNotificationsBtn'), unreadNotificationCount: $('unreadNotificationCount'), notificationStream: $('notificationStream'), scheduleDateFilter: $('scheduleDateFilter'), scheduleList: $('scheduleList'), scheduleTimeline: $('scheduleTimeline'), scheduleTodayBadge: $('scheduleTodayBadge'), kpiTodayCount: $('kpiTodayCount'), kpiTodayDesc: $('kpiTodayDesc'), kpiUpcomingCount: $('kpiUpcomingCount'), kpiUpcomingDesc: $('kpiUpcomingDesc'), kpiLiveCount: $('kpiLiveCount'), kpiLiveDesc: $('kpiLiveDesc'), kpiTotalCount: $('kpiTotalCount'), kpiTotalDesc: $('kpiTotalDesc'), btnTimelineMore: $('btnTimelineMore'), proctoringStatusGrid: $('proctoringStatusGrid'), proctoringSummaryPanel: $('proctoringSummaryPanel'), proctoringStatusBanner: $('proctoringStatusBanner'), proctoringInfoBtn: $('proctoringInfoBtn'), btnProctoringLearn: $('btnProctoringLearn'), faqAccordion: $('faqAccordion'), faqSearch: $('faqSearch'), btnSupportBannerAction: $('btnSupportBannerAction'), contactSupportForm: $('contactSupportForm'), reportIssueForm: $('reportIssueForm'), supportTabs: $$('[data-support-tab]'), supportPanels: $$('[data-support-panel]'), profileDd: $('profileDd'), profileMenuBtn: $('profileMenuBtn'), profileMenu: $('profileMenu'), profileLogout: $('profileLogout'), themeToggle: $('themeToggle'), themeButtons: $$('[data-theme-mode]', $('themeToggle')), dashStatsGrid: $('dashStatsGrid'), recentAttemptsBody: $('recentAttemptsBody'), performanceTrendChart: $('performanceTrendChart'), chartPlaceholder: $('chartPlaceholder'), refreshDashboard: $('refreshDashboard'), dashboardActionBtn: $('dashboardActionBtn'), attemptsResetBtn: $('attemptsResetBtn'), examSearch: $('examSearch'), examFilter: $('examFilter'), refreshExamsBtn: $('refreshExamsBtn'), examTabs: $$('[data-tab]'), summaryPill: $('summaryPill'), examStatusLegend: $('examStatusLegend'), unregisteredGrid: $('unregisteredGrid'), upcomingGrid: $('upcomingGrid'), closedGrid: $('closedGrid'), unregisteredCount: $('unregisteredCount'), upcomingCount: $('upcomingCount'), closedCount: $('closedCount'), myExamSearch: $('myExamSearch'), myExamFilter: $('myExamFilter'), myExamTabs: $$('[data-my-tab]'), myExamSummaryPill: $('myExamSummaryPill'), registeredGrid: $('registeredGrid'), resumeMyGrid: $('resumeMyGrid'), completedGrid: $('completedGrid'), reexamGrid: $('reexamGrid'), registeredCount: $('registeredCount'), resumeMyCount: $('resumeMyCount'), completedMyCount: $('completedMyCount'), reexamCount: $('reexamCount'), resultsSummaryGrid: $('resultsSummaryGrid'), resultsFilter: $('resultsFilter'), resultsFilterBtn: $('resultsFilterBtn'), resultsSearch: $('resultsSearch'), resultsResetBtn: $('resultsResetBtn'), resultsBody: $('resultsBody'), resultsPageInfo: $('resultsPageInfo'), resultsPagination: $('resultsPagination'), certificatesSummaryGrid: $('certificatesSummaryGrid'), certificatesFilter: $('certificatesFilter'), certificatesSearch: $('certificatesSearch'), certificatesResetBtn: $('certificatesResetBtn'), certificatesGrid: $('certificatesGrid'), leaderboardModeToggle: $('leaderboardModeToggle'), leaderboardModeButtons: $$('[data-leaderboard-mode]', $('leaderboardModeToggle')), leaderboardSearch: $('leaderboardSearch'), leaderboardSort: $('leaderboardSort'), leaderboardRefresh: $('leaderboardRefresh'), leaderboardSummaryGrid: $('leaderboardSummaryGrid'), leaderboardExamFilter: $('leaderboardExamFilter'), yourRankCard: $('yourRankCard'), podiumGrid: $('podiumGrid'), leaderboardBody: $('leaderboardBody'), analyticsCards: $('analyticsCards'), analyticsLineChart: $('analyticsLineChart'), analyticsBarChart: $('analyticsBarChart'), analyticsDonutChart: $('analyticsDonutChart'), analyticsTrendFilter: $('analyticsTrendFilter'), analyticsPassFilter: $('analyticsPassFilter'), analyticsMixFilter: $('analyticsMixFilter'), editProfileBtn: $('editProfileBtn'), profileForm: $('profileForm'), profilePhotoPreview: $('profilePhotoPreview'), profilePhotoName: $('profilePhotoName'), profileEditorModal: $('profileEditorModal'), profileEditorClose: $('profileEditorClose'), profileEditorForm: $('profileEditorForm'), profileEditorCancel: $('profileEditorCancel'), profileEditorSave: $('profileEditorSave'), profileEditorPhotoInput: $('profileEditorPhotoInput'), profileEditorPhotoUploadBtn: $('profileEditorPhotoUploadBtn'), profileEditorPhotoRemoveBtn: $('profileEditorPhotoRemoveBtn'), profileEditorPhotoPreview: $('profileEditorPhotoPreview'), profileEditorPhotoCircle: $('profileEditorPhotoCircle'), profileEditorPhotoName: $('profileEditorPhotoName'), detailModal: $('detailModal'), detailModalKicker: $('detailModalKicker'), detailModalTitle: $('detailModalTitle'), detailModalBody: $('detailModalBody'), detailModalFoot: $('detailModalFoot'), detailModalClose: $('detailModalCloseBtn'), detailModalTitleIcon: $('detailModalTitleIcon'), examVerificationModal: $('examVerificationModal'), examVerificationClose: $('examVerificationClose'), examVerificationTitle: $('examVerificationTitle'), examVerificationSubtitle: $('examVerificationSubtitle'), examVerificationBody: $('examVerificationBody'), examVerificationFoot: $('examVerificationFoot'), examStepper: $('examStepper'), examSecurityIndicators: $('examSecurityIndicators'), toastStack: $('toastStack'), liveClock: $('liveClock') }); }
  function hydrateIcons(root = document) {
    $$('[data-icon]', root).forEach((node) => {
      const name = node.dataset.icon;
      const icon = ico[name];
      if (icon) node.innerHTML = icon;
    });
  }
  function toast(t, m, tone = 'info') { const n = document.createElement('div'); n.className = `toast ${tone}`; n.innerHTML = `<strong>${t}</strong><span>${m}</span>`; el.toastStack.appendChild(n); setTimeout(() => { n.style.opacity = '0'; n.style.transform = 'translateY(8px)'; setTimeout(() => n.remove(), 220); }, 3200); }
  function modal({ kicker = 'Student Detail', title = '', titleIcon = '', body = '', foot = '' }) {
    if (el.detailModalTitleIcon) {
      el.detailModalTitleIcon.innerHTML = titleIcon || '';
      el.detailModalTitleIcon.style.display = titleIcon ? 'grid' : 'none';
    }
    el.detailModalKicker.textContent = kicker;
    el.detailModalTitle.textContent = title;
    el.detailModalBody.innerHTML = body;
    el.detailModalFoot.innerHTML = foot;
    el.detailModal.classList.remove('hidden');
    el.detailModal.setAttribute('aria-hidden', 'false');
  }
  function closeModal() { el.detailModal.classList.add('hidden'); el.detailModal.setAttribute('aria-hidden', 'true'); }
  function readyModalBodyMarkup(exam) {
    return `
      <div class="exam-ready-modal-body">
        <!-- Upper Info Card -->
        <div class="exam-ready-info-card">
          <div class="info-card-header">
            <span class="exam-ready-code-tag">${escapeHtml(exam.examCode)}</span>
            <span class="exam-ready-status-badge">✓ READY</span>
          </div>
          <h4 class="info-card-title">${escapeHtml(exam.title)}</h4>
          <div class="info-card-meta">
            <span><span class="svg-icon" data-icon="help"></span>Language</span>
            <span class="meta-separator">|</span>
            <span><span class="svg-icon" data-icon="alarm"></span>${toNumber(exam.durationMinutes)} min</span>
            <span class="meta-separator">|</span>
            <span><span class="svg-icon" data-icon="calendar"></span>Start ${escapeHtml(formatExamDateTime(exam))}</span>
          </div>
        </div>

        <!-- 2x2 Detail Grid -->
        <div class="exam-ready-grid">
          <div class="ready-grid-tile">
            <div class="tile-icon-circle bg-blue">
              <span class="svg-icon" data-icon="shield"></span>
            </div>
            <div class="tile-content">
              <span class="tile-label">AI PROCTORING</span>
              <strong class="tile-value">Enabled</strong>
              <p class="tile-desc">AI proctoring will monitor your session.</p>
            </div>
          </div>
          
          <div class="ready-grid-tile">
            <div class="tile-icon-circle bg-blue-scan">
              <span class="svg-icon" data-icon="face-scan"></span>
            </div>
            <div class="tile-content">
              <span class="tile-label">FACE MATCH</span>
              <strong class="tile-value">Required</strong>
              <p class="tile-desc">Face verification is required to begin.</p>
            </div>
          </div>
          
          <div class="ready-grid-tile">
            <div class="tile-icon-circle bg-green">
              <span class="svg-icon" data-icon="video"></span>
            </div>
            <div class="tile-content">
              <span class="tile-label">RECORDING</span>
              <strong class="tile-value">On</strong>
              <p class="tile-desc">Your session will be recorded.</p>
            </div>
          </div>
          
          <div class="ready-grid-tile">
            <div class="tile-icon-circle bg-purple">
              <span class="svg-icon" data-icon="user-outline"></span>
            </div>
            <div class="tile-content">
              <span class="tile-label">IDENTITY</span>
              <strong class="tile-value">Enforced</strong>
              <p class="tile-desc">Identity verification is enforced.</p>
            </div>
          </div>
        </div>

        <!-- Alert Banner -->
        <div class="exam-ready-alert-banner">
          <div class="alert-banner-icon bg-circle-blue">
            <span class="svg-icon" data-icon="info"></span>
          </div>
          <p class="alert-banner-text">Your verification has been accepted. Use the action below to enter the exam workspace.</p>
        </div>
      </div>
    `;
  }

  // ══════════════════════════════════════════════════
  // region SECURE STEPPER & WEBCAM UTILITIES
  // ══════════════════════════════════════════════════
  let activeVerificationStream = null;

  async function startVerificationCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });
      activeVerificationStream = stream;
      const video = document.getElementById('verificationVideo');
      if (video) {
        video.srcObject = stream;
        video.play().catch(e => console.error('Video play error:', e));
      }
    } catch (error) {
      console.error('Webcam access error:', error);
      toast('Camera failed', 'Could not access webcam. Verify browser permissions.', 'warn');
    }
  }

  function stopVerificationCamera() {
    if (activeVerificationStream) {
      activeVerificationStream.getTracks().forEach((track) => track.stop());
      activeVerificationStream = null;
    }
  }

  function captureVerificationPhoto() {
    const video = document.getElementById('verificationVideo');
    if (video) {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      st.examUi.imageData = dataUrl;
      st.examUi.imageName = 'capture_' + Date.now() + '.jpg';
      stopVerificationCamera();
      updateExamVerificationUi();
    }
  }

  function retakeVerificationPhoto() {
    st.examUi.imageData = '';
    st.examUi.imageName = '';
    updateExamVerificationUi();
  }


  let activeAccessStream = null;
  let accessWizardStep = 1;
  let accessImageData = '';

  async function startAccessCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      });
      activeAccessStream = stream;
      const video = document.getElementById('accessVideo');
      if (video) {
        video.srcObject = stream;
        video.play().catch(e => console.error('Video play error:', e));
      }
    } catch (error) {
      console.error('Access webcam error:', error);
      toast('Camera failed', 'Could not access webcam. Verify browser permissions.', 'warn');
    }
  }

  function stopAccessCamera() {
    if (activeAccessStream) {
      activeAccessStream.getTracks().forEach((track) => track.stop());
      activeAccessStream = null;
    }
  }

  function captureAccessPhoto(exam) {
    const video = document.getElementById('accessVideo');
    if (video) {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      accessImageData = dataUrl;
      st.examUi.imageData = dataUrl;
      stopAccessCamera();
      renderExamAccessStep(exam);
    }
  }

  function retakeAccessPhoto(exam) {
    accessImageData = '';
    st.examUi.imageData = '';
    renderExamAccessStep(exam);
  }

  function renderExamAccessStep(exam) {
    const body = document.getElementById('detailModalBody');
    const foot = document.getElementById('detailModalFoot');
    if (!body || !foot) return;

    // Header Stepper Indicator
    const stepperHTML = `
      <div class="profile-editor-stepper" style="margin-bottom: 20px; padding: 0 0 16px; border-bottom: 1px solid var(--border-subtle);">
        <div class="step-node ${accessWizardStep === 1 ? 'active' : (accessWizardStep > 1 ? 'completed' : '')}">
          <span class="step-num">1</span>
          <span class="step-label">Exam Details</span>
        </div>
        <div class="step-line"></div>
        <div class="step-node ${accessWizardStep === 2 ? 'active' : (accessWizardStep > 2 ? 'completed' : '')}">
          <span class="step-num">2</span>
          <span class="step-label">Face Verification</span>
        </div>
        <div class="step-line"></div>
        <div class="step-node ${accessWizardStep === 3 ? 'active' : ''}">
          <span class="step-num">3</span>
          <span class="step-label">Launch Exam</span>
        </div>
      </div>
    `;

    if (accessWizardStep === 1) {
      body.innerHTML = stepperHTML + readyModalBodyMarkup(exam);
      foot.innerHTML = `
        <button class="btn-modal-ghost" data-close-modal type="button">Close</button>
        <button class="btn-modal-primary" id="accessNextBtn" type="button">
          <span>Continue to Verification</span>
          <span class="arrow-right">→</span>
        </button>
      `;
      stopAccessCamera();
    } else if (accessWizardStep === 2) {
      let previewHTML = '';
      if (accessImageData) {
        previewHTML = `
          <div class="verification-preview-box" style="margin-top: 14px;">
            <img src="${accessImageData}" alt="Verification preview" style="max-width: 100%; border-radius: 12px;">
          </div>
          <div class="verification-upload-row" style="margin-top: 14px; text-align: center;">
            <button class="btn ghost" id="accessRetakeBtn" type="button">Retake Snapshot</button>
          </div>
        `;
      } else {
        previewHTML = `
          <div class="verification-preview-box" style="margin-top: 14px;">
            <div class="verification-camera-wrap">
              <video id="accessVideo" autoplay playsinline muted></video>
              <div class="camera-reticle"></div>
            </div>
          </div>
          <div class="verification-upload-row" style="margin-top: 14px; text-align: center;">
            <button class="btn primary" id="accessCaptureBtn" type="button">Capture Photo</button>
          </div>
        `;
      }

      body.innerHTML = stepperHTML + `
        <div class="exam-step-panel" style="padding: 10px 0;">
          <div class="verification-image-copy">
            <strong>Secure Proctoring Verification</strong>
            <p>A quick face snapshot is required to verify identity before entering the secure workspace.</p>
          </div>
          ${previewHTML}
        </div>
      `;

      foot.innerHTML = `
        <button class="btn-modal-ghost" id="accessBackBtn" type="button">Back</button>
        <button class="btn-modal-primary" id="accessNextBtn" ${!accessImageData ? 'disabled' : ''} type="button">
          <span>Continue</span>
          <span class="arrow-right">→</span>
        </button>
      `;

      if (!accessImageData) {
        setTimeout(() => startAccessCamera(), 100);
      }
    } else if (accessWizardStep === 3) {
      body.innerHTML = stepperHTML + `
        <div class="exam-step-panel" style="text-align: center; padding: 24px 0;">
          <div class="success-verification-hero" style="font-size: 48px; margin-bottom: 16px;">🛡️</div>
          <h4 style="font-size: 1.15rem; font-weight: 800; color: var(--text-primary); margin-bottom: 8px;">Identity Verified Successfully</h4>
          <p style="font-size: 0.88rem; color: var(--text-secondary); max-width: 45ch; margin: 0 auto 20px;">Your secure verification credentials have been approved. You are ready to start the examination.</p>
          <div class="verification-preview-box" style="width: 120px; height: 120px; margin: 0 auto; border-radius: 50%; overflow: hidden; border: 3px solid #10b981;">
            <img src="${accessImageData}" style="width: 100%; height: 100%; object-fit: cover;">
          </div>
        </div>
      `;

      foot.innerHTML = `
        <button class="btn-modal-ghost" id="accessBackBtn" type="button">Back</button>
        <button class="btn-modal-primary" data-action="exam-enter-confirm" data-code="${exam.examCode}" type="button">
          <span>Start Exam</span>
          <span class="arrow-right">→</span>
        </button>
      `;
      stopAccessCamera();
    }

    // Bind navigation buttons
    const localNextBtn = document.getElementById('accessNextBtn');
    if (localNextBtn) {
      localNextBtn.addEventListener('click', () => {
        accessWizardStep++;
        renderExamAccessStep(exam);
      });
    }

    const localBackBtn = document.getElementById('accessBackBtn');
    if (localBackBtn) {
      localBackBtn.addEventListener('click', () => {
        accessWizardStep--;
        renderExamAccessStep(exam);
      });
    }

    const localCaptureBtn = document.getElementById('accessCaptureBtn');
    if (localCaptureBtn) {
      localCaptureBtn.addEventListener('click', () => captureAccessPhoto(exam));
    }

    const localRetakeBtn = document.getElementById('accessRetakeBtn');
    if (localRetakeBtn) {
      localRetakeBtn.addEventListener('click', () => retakeAccessPhoto(exam));
    }

    hydrateIcons(body);
  }
  // endregion
  function openReexamReadyModal(exam) {
    openExamAccess(exam);
  }
  function openExamAccess(exam) {
    if (!canEnterExamNow(exam)) {
      toast('Exam not live yet', `You can enter ${exam.examCode} at ${formatExamDateTime(exam)}.`, 'warn');
      return;
    }
    accessWizardStep = 1;
    accessImageData = '';

    modal({
      kicker: 'EXAM READY',
      title: `${exam.examCode} – ${exam.title}`,
      titleIcon: `<span class="svg-icon" data-icon="clipboard-check"></span>`,
      body: '<div id="detailModalBodyContent"></div>',
      foot: '<div></div>'
    });

    renderExamAccessStep(exam);

    if (el.detailModalTitleIcon) hydrateIcons(el.detailModalTitleIcon);

    const modalCloseX = document.getElementById('detailModalCloseBtn');
    if (modalCloseX) {
      modalCloseX.addEventListener('click', () => stopAccessCamera());
    }
    const modalWrap = document.getElementById('detailModal');
    if (modalWrap) {
      const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
          if (mutation.attributeName === 'class' && modalWrap.classList.contains('hidden')) {
            stopAccessCamera();
          }
        });
      });
      observer.observe(modalWrap, { attributes: true });
    }
  }
  function closeExamVerification() {
    stopVerificationCamera();
    if (!el.examVerificationModal) return;
    el.examVerificationModal.classList.add('hidden');
    el.examVerificationModal.setAttribute('aria-hidden', 'true');
  }
  function openExamVerification(exam, mode = 'start') {
    if (!exam) return;
    if ((mode || 'start') === 'start' && isExamVerificationComplete(exam.examCode)) {
      toast('Verification completed', 'This exam has already been verified. You can continue with the exam flow.', 'info');
      return;
    }
    st.examUi.activeCode = exam.examCode;
    st.examUi.mode = mode;
    st.examUi.step = 1;
    st.examUi.imageData = '';
    st.examUi.imageName = '';
    st.examUi.form = createDefaultExamForm(exam);
    if (el.examVerificationTitle) el.examVerificationTitle.textContent = `${exam.examCode} - ${exam.title}`;
    if (el.examVerificationSubtitle) {
      const isPhase2 = mode === 'register-phase2';
      el.examVerificationSubtitle.textContent = mode === 'register'
        ? `Secure registration verification for ${exam.subject} opens at ${formatExamDateTime(exam)}.`
        : isPhase2
          ? `Phase 2 registration with enhanced verification for ${exam.subject} starts at ${formatExamDateTime(exam)}.`
          : `Secure verification for ${exam.subject} starts at ${formatExamDateTime(exam)}.`;
    }
    el.examVerificationModal.classList.remove('hidden');
    el.examVerificationModal.setAttribute('aria-hidden', 'false');
    updateExamVerificationUi();
  }
  function getActiveVerificationExam() {
    return st.data.exams.find((exam) => exam.examCode === st.examUi.activeCode) || null;
  }
  function verificationKey(code) {
    return String(code || '').trim();
  }
  function isExamVerificationComplete(code) {
    const key = verificationKey(code);
    if (!key) return false;
    const hasLocalMarker = Boolean(st.examVerification[key]);
    const hasAttemptMarker = Boolean(st.examAttemptIds[key]);
    const hasSessionMarker = Boolean(st.examSessions[key]);
    const exam = st.data.exams.find((item) => String(item.examCode || '').trim() === key);
    const hasResumeMarker = Boolean(exam?.resumeAttemptId);
    return hasLocalMarker || hasAttemptMarker || hasSessionMarker || hasResumeMarker;
  }
  function markExamVerificationComplete(code) {
    const key = verificationKey(code);
    if (!key) return;
    st.examVerification[key] = true;
    save(K.ev, st.examVerification);
  }
  function isStep1Valid() {
    const f = st.examUi.form || {};
    return !!(f.termsAccepted && f.rulesAccepted && f.camMicConsent);
  }
  function isStep2Valid() {
    return !!st.examUi.imageData;
  }
  function isStep3Valid() {
    return !!st.examUi.form.registrationConfirmed;
  }
  function isStep4Valid() {
    return /^\d{6}$/.test(String(st.examUi.form.phase2VerificationCode || '').trim());
  }
  function isStep5Valid() {
    return !!st.examUi.form.phase2Confirmed;
  }
  function isStep6Valid() { return true; }
  function isStep7Valid() { return true; }
  function isStep8Valid() { return true; }
  function canStartExam() {
    const isPhase2 = (st.examUi.mode || 'start') === 'register-phase2';
    const base = isStep1Valid() && isStep2Valid() && isStep3Valid();
    if (isPhase2) return base && isStep4Valid() && isStep5Valid();
    return base;
  }
  function renderExamStepper() {
    if (!el.examStepper) return;
    const isPhase2 = (st.examUi.mode || 'start') === 'register-phase2';
    const steps = ['Consent & Access', 'Photo Capture', 'Review & Register'];
    if (isPhase2) steps.push('Phase 2 Verification', 'Final Confirmation');
    const completeMap = { 1: isStep1Valid, 2: isStep2Valid, 3: isStep3Valid, 4: isStep4Valid, 5: isStep5Valid };
    el.examStepper.innerHTML = steps.map((label, index) => {
      const step = index + 1;
      const active = st.examUi.step === step;
      const complete = st.examUi.step > step || !!(completeMap[step] && completeMap[step]());
      return `
        <div class="exam-step ${active ? 'active' : ''} ${complete ? 'complete' : ''}" data-step="${step}">
          <span class="exam-step-index">${step}</span>
          <span class="exam-step-label">${label}</span>
        </div>`;
    }).join('');
  }
  function renderExamSecurityIndicators() {
    if (!el.examSecurityIndicators) return;
    el.examSecurityIndicators.innerHTML = securityIndicators.map((label) => `<span class="security-chip">${label}</span>`).join('');
  }
  function renderVerificationStep1(exam) {
    const form = st.examUi.form || createDefaultExamForm(exam);
    return `
      <div class="exam-step-panel ev-step1">
        <p class="ev-section-label">Your Information</p>
        <div class="ev-info-grid">
          <div class="ev-info-cell"><span>Full Name</span><strong>${escapeHtml(form.fullName)}</strong></div>
          <div class="ev-info-cell"><span>Registration No.</span><strong>${escapeHtml(form.registrationNumber)}</strong></div>
          <div class="ev-info-cell"><span>Email</span><strong>${escapeHtml(form.email)}</strong></div>
          <div class="ev-info-cell"><span>Department</span><strong>${escapeHtml(form.department)}</strong></div>
          <div class="ev-info-cell"><span>Academic Year</span><strong>${escapeHtml(form.academicYear)}</strong></div>
          <div class="ev-info-cell"><span>Exam</span><strong>${escapeHtml(form.examName)}</strong></div>
          <div class="ev-info-cell ev-info-cell--full"><span>Exam Start Time</span><strong>${escapeHtml(form.examStartTime)}</strong></div>
        </div>

        <p class="ev-section-label">Consent & Permissions</p>
        <div class="ev-consent-group">
          <label class="ev-consent-card ${form.termsAccepted ? 'is-checked' : ''}">
            <input id="examTermsAccepted" type="checkbox" ${form.termsAccepted ? 'checked' : ''}>
            <span class="ev-consent-icon">📋</span>
            <span class="ev-consent-body">
              <strong>Terms & Conditions</strong>
              <small>I have read and agree to the exam <u>Terms of Service</u> and <u>Privacy Policy</u>.</small>
            </span>
            <span class="ev-consent-check" aria-hidden="true"></span>
          </label>
          <label class="ev-consent-card ${form.rulesAccepted ? 'is-checked' : ''}">
            <input id="examRulesAccepted" type="checkbox" ${form.rulesAccepted ? 'checked' : ''}>
            <span class="ev-consent-icon">📜</span>
            <span class="ev-consent-body">
              <strong>Exam Rules & Code of Conduct</strong>
              <small>I accept all exam rules and understand violations lead to disqualification.</small>
            </span>
            <span class="ev-consent-check" aria-hidden="true"></span>
          </label>
          <label class="ev-consent-card ${form.camMicConsent ? 'is-checked' : ''}">
            <input id="examCamMicConsent" type="checkbox" ${form.camMicConsent ? 'checked' : ''}>
            <span class="ev-consent-icon">🎥</span>
            <span class="ev-consent-body">
              <strong>Camera & Microphone Access</strong>
              <small>I consent to the use of my camera and microphone for AI proctoring during the exam.</small>
            </span>
            <span class="ev-consent-check" aria-hidden="true"></span>
          </label>
        </div>
      </div>`;
  }
  function renderVerificationStep2() {
    if (st.examUi.imageData) {
      return `
        <div class="exam-step-panel">
          <div class="verification-image-copy">
            <strong>Photo Selected Successfully</strong>
            <p>Review the image below before proceeding to the final verification step.</p>
          </div>
          <div class="verification-preview-box">
            <img src="${st.examUi.imageData}" alt="Verification preview">
          </div>
          <div class="verification-upload-row" style="display: flex; gap: 12px; justify-content: center; margin-top: 10px;">
            <button class="btn ghost" type="button" data-verification-action="retake-photo">Retake / Re-upload</button>
          </div>
        </div>`;
    }

    return `
      <div class="exam-step-panel">
        <div class="verification-image-copy">
          <strong>Secure Face Verification</strong>
          <p>Please capture a live photo or upload an identity photo from your device.</p>
        </div>
        <div class="verification-preview-box">
          <div class="verification-camera-wrap">
            <video id="verificationVideo" autoplay playsinline muted></video>
            <div class="camera-reticle"></div>
          </div>
        </div>
        <div class="verification-upload-row" style="display: flex; gap: 12px; justify-content: center; margin-top: 10px;">
          <button class="btn primary" type="button" data-verification-action="capture-photo">Capture Photo</button>
          <button class="btn ghost" type="button" data-verification-action="upload">Upload Photo</button>
          <input id="examImageUploadInput" type="file" accept="image/*" style="display: none;">
        </div>
      </div>`;
  }

  function renderVerificationStep3() {
    const form = st.examUi.form || {};
    const mode = st.examUi.mode || 'start';
    const actionText = mode === 'start' ? 'start this exam' : 'register for this exam';
    const photoHtml = st.examUi.imageData
      ? `<img class="ev-review-photo" src="${st.examUi.imageData}" alt="Captured photo">`
      : `<div class="ev-review-photo ev-review-photo--empty"><span>📷</span><small>No photo</small></div>`;
    return `
      <div class="exam-step-panel ev-step3">
        <div class="ev-review-hero">
          <div class="ev-review-photo-wrap">${photoHtml}</div>
          <div class="ev-review-identity">
            <strong>${escapeHtml(form.fullName || '-')}</strong>
            <span>${escapeHtml(form.registrationNumber || '-')}</span>
            <span>${escapeHtml(form.department || '-')}</span>
          </div>
        </div>
        <p class="ev-section-label">Registration Summary</p>
        <div class="ev-review-grid">
          <div class="ev-review-cell"><span>Email</span><strong>${escapeHtml(form.email || '-')}</strong></div>
          <div class="ev-review-cell"><span>Academic Year</span><strong>${escapeHtml(form.academicYear || '-')}</strong></div>
          <div class="ev-review-cell"><span>Exam</span><strong>${escapeHtml(form.examName || '-')}</strong></div>
          <div class="ev-review-cell"><span>Start Time</span><strong>${escapeHtml(form.examStartTime || '-')}</strong></div>
        </div>
        <div class="ev-review-consents">
          <span class="ev-consent-badge ${form.termsAccepted ? 'ok' : 'fail'}">📋 Terms & Conditions</span>
          <span class="ev-consent-badge ${form.rulesAccepted ? 'ok' : 'fail'}">📜 Exam Rules</span>
          <span class="ev-consent-badge ${form.camMicConsent ? 'ok' : 'fail'}">🎥 Camera & Mic</span>
        </div>
        <label class="ev-confirm-check ${form.registrationConfirmed ? 'is-checked' : ''}">
          <input id="examRegistrationConfirmed" type="checkbox" ${form.registrationConfirmed ? 'checked' : ''}>
          <span class="ev-confirm-check-box" aria-hidden="true"></span>
          <span>I confirm that all details are correct and I am ready to ${actionText}.</span>
        </label>
      </div>`;
  }
  function renderVerificationStep4() {
    return `
      <div class="exam-step-panel">
        <div class="verification-scroll">
          <ul class="terms-list">${verificationTerms.map((term) => `<li>${term}</li>`).join('')}</ul>
        </div>
        <label class="verification-check">
          <input id="examTermsAccepted" type="checkbox" ${st.examUi.form.termsAccepted ? 'checked' : ''}>
          <span>I agree to terms and conditions</span>
        </label>
      </div>`;
  }
  function renderVerificationStep5(exam) {
    const mode = st.examUi.mode || 'start';
    const declaration = mode === 'register'
      ? `I, ${escapeHtml(st.profile.fullName || 'Student Name')}, confirm that the details entered for registration are accurate. I agree that my uploaded image will be used for identity verification, and I understand that any false information may cancel my registration.`
      : `I, ${escapeHtml(st.profile.fullName || 'Student Name')}, confirm that I am the registered candidate. I agree that my uploaded image will be matched during the exam. I understand that any violation will result in disqualification.`;
    return `
      <div class="exam-step-panel">
        <div class="declaration-panel">
          <strong>${declaration}</strong>
        </div>
        <label class="verification-check verification-check-strong">
          <input id="examDeclarationAccepted" type="checkbox" ${st.examUi.form.declarationAccepted ? 'checked' : ''}>
          <span>${mode === 'register' ? 'I digitally confirm this registration declaration' : 'I digitally confirm this declaration'}</span>
        </label>
        <div class="verification-summary">
          <div class="detail-grid">
            <div class="detail-item"><span>Student</span><strong>${escapeHtml(st.profile.fullName || '-')}</strong></div>
            <div class="detail-item"><span>Exam</span><strong>${escapeHtml(exam?.title || '-')}</strong></div>
            <div class="detail-item"><span>Image</span><strong>${st.examUi.imageName ? escapeHtml(st.examUi.imageName) : 'Uploaded'}</strong></div>
            <div class="detail-item"><span>Status</span><strong>${canStartExam() ? (mode === 'register' ? 'Ready to Register' : 'Ready to Start') : 'Incomplete'}</strong></div>
          </div>
        </div>
      </div>`;
  }
  function renderVerificationStep6(exam) {
    const form = st.examUi.form || createDefaultExamForm(exam);
    return `
      <div class="exam-step-panel">
        <div class="registration-review-panel">
          <strong>Review the captured details before the final confirmation step.</strong>
          <p>This enterprise review ensures the information is correct before we ask for your final registration confirmation.</p>
        </div>
        <div class="verification-summary registration-summary">
          <div class="detail-grid">
            <div class="detail-item"><span>Full Name</span><strong>${escapeHtml(form.fullName)}</strong></div>
            <div class="detail-item"><span>Registration Number</span><strong>${escapeHtml(form.registrationNumber)}</strong></div>
            <div class="detail-item"><span>Email</span><strong>${escapeHtml(form.email)}</strong></div>
            <div class="detail-item"><span>Department</span><strong>${escapeHtml(form.department)}</strong></div>
            <div class="detail-item"><span>Academic Year</span><strong>${escapeHtml(form.academicYear)}</strong></div>
            <div class="detail-item"><span>Exam Name</span><strong>${escapeHtml(form.examName)}</strong></div>
            <div class="detail-item"><span>Mobile Number</span><strong>${escapeHtml(form.mobileNumber || '-')}</strong></div>
            <div class="detail-item"><span>Emergency Contact</span><strong>${escapeHtml(form.emergencyContact || '-')}</strong></div>
            <div class="detail-item"><span>Current Location</span><strong>${escapeHtml(form.currentLocation || '-')}</strong></div>
            <div class="detail-item"><span>ID Confirmation Number</span><strong>${escapeHtml(form.idConfirmationNumber || '-')}</strong></div>
            <div class="detail-item"><span>Image</span><strong>${st.examUi.imageName ? escapeHtml(st.examUi.imageName) : 'Uploaded'}</strong></div>
            <div class="detail-item"><span>Status</span><strong>Ready for final confirmation</strong></div>
          </div>
        </div>
        <div class="registration-review-panel">
          <strong>Next step</strong>
          <p>Click continue to open the final confirmation screen. There you will explicitly confirm the reviewed registration details.</p>
        </div>
      </div>`;
  }
  function renderVerificationStep7Regular(exam) {
    const form = st.examUi.form || createDefaultExamForm(exam);
    return `
      <div class="exam-step-panel">
        <div class="registration-review-panel">
          <strong>Final confirmation</strong>
          <p>Please confirm the reviewed registration details below. Once confirmed, this exam will be added to <strong>My Exams</strong>.</p>
        </div>
        <div class="verification-summary registration-summary">
          <div class="detail-grid">
            <div class="detail-item"><span>Full Name</span><strong>${escapeHtml(form.fullName)}</strong></div>
            <div class="detail-item"><span>Registration Number</span><strong>${escapeHtml(form.registrationNumber)}</strong></div>
            <div class="detail-item"><span>Email</span><strong>${escapeHtml(form.email)}</strong></div>
            <div class="detail-item"><span>Department</span><strong>${escapeHtml(form.department)}</strong></div>
            <div class="detail-item"><span>Academic Year</span><strong>${escapeHtml(form.academicYear)}</strong></div>
            <div class="detail-item"><span>Exam Name</span><strong>${escapeHtml(form.examName)}</strong></div>
            <div class="detail-item"><span>Mobile Number</span><strong>${escapeHtml(form.mobileNumber || '-')}</strong></div>
            <div class="detail-item"><span>Emergency Contact</span><strong>${escapeHtml(form.emergencyContact || '-')}</strong></div>
            <div class="detail-item"><span>Current Location</span><strong>${escapeHtml(form.currentLocation || '-')}</strong></div>
            <div class="detail-item"><span>ID Confirmation Number</span><strong>${escapeHtml(form.idConfirmationNumber || '-')}</strong></div>
            <div class="detail-item"><span>Image</span><strong>${st.examUi.imageName ? escapeHtml(st.examUi.imageName) : 'Uploaded'}</strong></div>
            <div class="detail-item"><span>Status</span><strong>${isStep6Valid() ? 'Ready to Register' : 'Awaiting Confirmation'}</strong></div>
          </div>
        </div>
        <label class="verification-check verification-check-strong">
          <input id="examRegistrationConfirmed" type="checkbox" ${st.examUi.form.registrationConfirmed ? 'checked' : ''}>
          <span>I confirm that these registration details are correct</span>
        </label>
      </div>`;
  }
  function renderVerificationStep7Phase2(exam) {
    const form = st.examUi.form || createDefaultExamForm(exam);
    return `
      <div class="exam-step-panel">
        <div class="registration-review-panel phase2-panel">
          <strong>Phase 2 Verification Required</strong>
          <p>This is the final registration window with enhanced security verification. Please enter the verification code sent to your registered email/mobile.</p>
        </div>
        <div class="verification-summary phase2-summary">
          <label class="verification-field ${form.phase2VerificationCode ? 'valid' : ''}">
            <span>Verification Code</span>
            <input id="examPhase2Code" type="text" value="${escapeHtml(form.phase2VerificationCode || '')}" placeholder="Enter 6-digit verification code" maxlength="6" required>
            <small id="examPhase2CodeError" class="field-error">Valid verification code is required for phase 2 registration.</small>
          </label>
          <div class="verification-upload-row">
            <button class="btn ghost" type="button" data-verification-action="send-phase2-email">Send Email</button>
          </div>
          <div class="phase2-info">
            <p><strong>Why Phase 2 verification?</strong></p>
            <ul>
              <li>Enhanced security for last-minute registrations</li>
              <li>Additional identity confirmation</li>
              <li>Prevents unauthorized access</li>
            </ul>
          </div>
        </div>
      </div>`;
  }
  function renderVerificationStep8Phase2(exam) {
    const form = st.examUi.form || createDefaultExamForm(exam);
    return `
      <div class="exam-step-panel">
        <div class="registration-review-panel phase2-final">
          <strong>Phase 2 Registration Confirmation</strong>
          <p>Please review all details and confirm your phase 2 registration. This final step completes the enhanced verification process.</p>
        </div>
        <div class="verification-summary registration-summary phase2-confirmation">
          <div class="detail-grid">
            <div class="detail-item"><span>Full Name</span><strong>${escapeHtml(form.fullName)}</strong></div>
            <div class="detail-item"><span>Registration Number</span><strong>${escapeHtml(form.registrationNumber)}</strong></div>
            <div class="detail-item"><span>Email</span><strong>${escapeHtml(form.email)}</strong></div>
            <div class="detail-item"><span>Department</span><strong>${escapeHtml(form.department)}</strong></div>
            <div class="detail-item"><span>Verification Code</span><strong>${escapeHtml(form.phase2VerificationCode || '-')}</strong></div>
            <div class="detail-item"><span>Registration Phase</span><strong>Phase 2 (Enhanced)</strong></div>
          </div>
          <div class="phase2-confirmation-notice">
            <p><strong>Phase 2 Registration Notice:</strong></p>
            <ul>
              <li>This registration uses enhanced verification</li>
              <li>Additional security measures are in place</li>
              <li>Registration is time-sensitive</li>
            </ul>
          </div>
          <label class="verification-check verification-check-strong">
            <input id="examPhase2Confirmed" type="checkbox" ${st.examUi.form.phase2Confirmed ? 'checked' : ''}>
            <span>I confirm phase 2 registration with enhanced verification</span>
          </label>
        </div>
      </div>`;
  }
  function renderExamVerificationBody() {
    const exam = getActiveVerificationExam();
    if (!exam || !el.examVerificationBody) return;
    const step = st.examUi.step;
    const isPhase2 = (st.examUi.mode || 'start') === 'register-phase2';
    const map = {
      1: renderVerificationStep1(exam),
      2: renderVerificationStep2(),
      3: renderVerificationStep3(),
      4: isPhase2 ? renderVerificationStep7Phase2(exam) : renderVerificationStep3(),
      5: isPhase2 ? renderVerificationStep8Phase2(exam) : renderVerificationStep3()
    };
    el.examVerificationBody.innerHTML = map[step] || map[1];
  }
  function renderExamVerificationFoot() {
    if (!el.examVerificationFoot) return;
    const step = st.examUi.step;
    const mode = st.examUi.mode || 'start';
    const isPhase2 = mode === 'register-phase2';
    const prevDisabled = step === 1;
    const maxStep = isPhase2 ? 5 : 3;
    const nextDisabled =
      (step === 1 && !isStep1Valid()) ||
      (step === 2 && !isStep2Valid()) ||
      (step === 3 && !isStep3Valid()) ||
      (step === 4 && isPhase2 && !isStep4Valid()) ||
      (step === 5 && isPhase2 && !isStep5Valid());
    const isLastStep = step === maxStep;
    const primaryLabel = isLastStep
      ? (isPhase2 ? 'Complete Phase 2 Registration' : (mode === 'start' ? 'Confirm & Start Exam' : 'Confirm Registration'))
      : 'Next Step →';
    el.examVerificationFoot.innerHTML = `
      <button class="btn ghost" type="button" data-verification-nav="close">Close</button>
      <button class="btn ghost" type="button" data-verification-nav="back" ${prevDisabled ? 'disabled' : ''}>← Back</button>
      <button class="btn primary" type="button" data-verification-nav="next" ${nextDisabled ? 'disabled' : ''}>${primaryLabel}</button>`;
  }
  function updateExamVerificationUi() {
    renderExamStepper();
    renderExamSecurityIndicators();
    renderExamVerificationBody();
    renderExamVerificationFoot();
    syncVerificationFieldStyles();

    if (st.examUi.step === 2 && !st.examUi.imageData) {
      setTimeout(() => {
        startVerificationCamera();
      }, 80);
    } else {
      stopVerificationCamera();
    }
  }
  function syncVerificationFieldStyles() {
    const map = [
      ['examMobileNumber', 'mobileNumber'],
      ['examEmergencyContact', 'emergencyContact'],
      ['examCurrentLocation', 'currentLocation'],
      ['examIdConfirmationNumber', 'idConfirmationNumber'],
      ['examPhase2Code', 'phase2VerificationCode']
    ];
    map.forEach(([id, key]) => {
      const input = $(id);
      if (!input) return;
      const ok = !!String(st.examUi.form?.[key] || '').trim();
      const field = input.closest('.verification-field');
      field?.classList.toggle('valid', ok);
      field?.classList.toggle('invalid', !ok);
      const error = field?.querySelector('.field-error');
      if (error) error.style.display = ok ? 'none' : 'block';
    });
  }
  function setVerificationField(key, value) {
    st.examUi.form = Object.assign({}, st.examUi.form, { [key]: value });
  }
  function handleVerificationInput(target) {
    if (!target) return;
    if (target.id === 'examMobileNumber') setVerificationField('mobileNumber', target.value);
    if (target.id === 'examEmergencyContact') setVerificationField('emergencyContact', target.value);
    if (target.id === 'examCurrentLocation') setVerificationField('currentLocation', target.value);
    if (target.id === 'examIdConfirmationNumber') setVerificationField('idConfirmationNumber', target.value);
    if (target.id === 'examPhase2Code') setVerificationField('phase2VerificationCode', target.value);
    if (target.id === 'examRulesAccepted') { setVerificationField('rulesAccepted', target.checked); target.closest('.ev-consent-card')?.classList.toggle('is-checked', target.checked); }
    if (target.id === 'examTermsAccepted') { setVerificationField('termsAccepted', target.checked); target.closest('.ev-consent-card')?.classList.toggle('is-checked', target.checked); }
    if (target.id === 'examCamMicConsent') { setVerificationField('camMicConsent', target.checked); target.closest('.ev-consent-card')?.classList.toggle('is-checked', target.checked); }
    if (target.id === 'examDeclarationAccepted') setVerificationField('declarationAccepted', target.checked);
    if (target.id === 'examRegistrationConfirmed') { setVerificationField('registrationConfirmed', target.checked); target.closest('.ev-confirm-check')?.classList.toggle('is-checked', target.checked); }
    if (target.id === 'examPhase2Confirmed') setVerificationField('phase2Confirmed', target.checked);
    if (target.id === 'examImageUploadInput' || target.id === 'examImageCaptureInput') {
      const file = target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          st.examUi.imageData = String(reader.result || '');
          st.examUi.imageName = file.name || 'Verification image';
          renderExamVerificationBody();
          updateExamVerificationUi();
        };
        reader.readAsDataURL(file);
      }
      return;
    }
    renderExamVerificationFoot();
    renderExamStepper();
    syncVerificationFieldStyles();
  }
  function moveVerificationStep(nextStep) {
    stopVerificationCamera();
    const mode = st.examUi.mode || 'start';
    const maxStep = mode === 'register-phase2' ? 5 : 3;
    st.examUi.step = clamp(nextStep, 1, maxStep);
    updateExamVerificationUi();
  }
  function registerExam(code) {
    if (!code) return;
    st.examRegistration[code] = true;
    save(K.er, st.examRegistration);
    toast('Registration complete', 'The exam is now unlocked for verification.', 'success');
    renderExamCatalog();
    renderMyExams();
  }
  async function completeExamRegistration(code) {
    if (!code) return;
    const isPhase2 = (st.examUi.mode || 'start') === 'register-phase2';
    try {
      if (isPhase2) {
        const verificationData = {
          verificationCode: st.examUi.form.phase2VerificationCode,
          imageData: st.examUi.imageData
        };
        await apiRequest(`/student/exam/register-phase2/${encodeURIComponent(code)}`, {
          method: 'POST',
          body: JSON.stringify(verificationData)
        });
      } else {
        await apiRequest(`/student/exam/register/${encodeURIComponent(code)}`, {
          method: 'POST',
          body: JSON.stringify({ imageData: st.examUi.imageData })
        });
      }
    } catch (error) {
      console.error('Failed to register exam in backend:', error);
      toast('Registration failed', error?.message || 'Unable to register exam right now.', 'warn');
      return;
    }
    st.examRegistration[code] = true;
    save(K.er, st.examRegistration);
    markExamVerificationComplete(code);
    closeExamVerification();
    renderExamCatalog();
    renderMyExams();
    const phaseText = isPhase2 ? 'Phase 2 ' : '';
    toast(`${phaseText}Registration verified`, `The exam has been added to My Exams.`, 'success');
  }
  async function sendPhase2VerificationEmail(code, triggerBtn) {
    if (!code) return;
    try {
      setButtonBusy(triggerBtn, 'Sending email...');
      const response = await apiRequest(`/student/exam/phase2/send/${encodeURIComponent(code)}`, {
        method: 'POST'
      });
      const email = String(response?.email || '').trim();
      const maskedEmail = email ? email.replace(/(^.).*(@.*$)/, '$1***$2') : 'your registered email';
      toast('Verification email sent', `A phase 2 code was sent to ${maskedEmail}.`, 'success');
    } catch (error) {
      console.error('Failed to send phase 2 verification email:', error);
      toast('Email send failed', error?.message || 'Unable to send the phase 2 verification email right now.', 'warn');
    } finally {
      restoreButton(triggerBtn);
    }
  }
  async function ensureExamAttempt(code) {
    if (!code) return;
    const imgData = st.examUi.imageData || accessImageData || '';
    let attemptId = st.examAttemptIds[code] || null;
    if (attemptId && !imgData && await isActiveAttempt(attemptId)) return attemptId;
    if (attemptId) {
      delete st.examAttemptIds[code];
      save(K.ea, st.examAttemptIds);
    }
    const studentId = Number(st.currentUserId);
    const payload = {
      studentId: Number.isFinite(studentId) && studentId > 0 ? studentId : st.currentUserId,
      examCode: code
    };
    let started = null;
    const startPaths = [
      `/student/exam/start/${encodeURIComponent(code)}/${encodeURIComponent(payload.studentId)}`,
      '/exam/start'
    ];
    for (const path of startPaths) {
      try {
        started = await apiRequest(path, {
          method: 'POST',
          body: JSON.stringify({
            studentId: payload.studentId,
            examCode: code,
            imageData: imgData
          })
        });
        break;
      } catch (error) {
        started = null;
      }
    }
    if (started?.id != null) {
      attemptId = started.id;
      st.examAttemptIds[code] = started.id;
      save(K.ea, st.examAttemptIds);
    }
    return attemptId || null;
  }
  async function startVerifiedExam(code) {
    if (!code) return;
    let attemptId = null;
    try {
      attemptId = await ensureExamAttempt(code);
      if (!attemptId) {
        toast('Unable to enter exam', 'Exam session could not be created. Please try again.', 'warn');
        return;
      }
    } catch (error) {
      console.warn('Unable to start exam with backend.', error);
      toast('Unable to enter exam', error?.message || 'Exam start failed. Please try again.', 'warn');
      return;
    }
    st.examSessions[code] = Date.now();
    save(K.es, st.examSessions);
    markExamVerificationComplete(code);
    const exam = st.data.exams.find((item) => item.examCode === code);
    if (exam && attemptId != null) {
      exam.resumeAttemptId = attemptId;
    }
    closeExamVerification();
    renderExamCatalog();
    renderMyExams();
    if (exam && attemptId) {
      window.location.href = `exam/exam.html?code=${encodeURIComponent(code)}&attemptId=${encodeURIComponent(attemptId)}`;
    }
  }
  async function completeExamVerificationAndStart(code) {
    if (!code) return;
    try {
      await apiRequest(`/student/exam/register/${encodeURIComponent(code)}`, {
        method: 'POST',
        body: JSON.stringify({ imageData: st.examUi.imageData })
      });
      st.examRegistration[code] = true;
      save(K.er, st.examRegistration);
    } catch (error) {
      console.warn('Registration check failed, attempting to start anyway:', error);
    }
    await startVerifiedExam(code);
  }
  async function navigateToExamPage(code) {
    if (!code) {
      toast('Navigation failed', 'Exam code is missing. Please try again.', 'warn');
      return;
    }
    let attemptId = null;
    try {
      attemptId = await ensureExamAttempt(code);
    } catch (error) {
      console.warn('Unable to create exam attempt before navigation.', error);
      toast('Navigation failed', error?.message || 'Unable to create the exam attempt. Please try again.', 'warn');
      return;
    }
    if (!attemptId) {
      toast('Navigation failed', 'No active exam attempt found. Please verify and retry.', 'warn');
      return;
    }
    window.location.href = `exam/exam.html?code=${encodeURIComponent(code)}&attemptId=${encodeURIComponent(attemptId)}`;
  }
  function openSettingsModal() {
    const modal = $('settingsModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    const profileName = st.profile.fullName || 'Student';
    const profileDept = st.profile.department || 'Department';
    const avatarSrc = st.profile.profilePhoto ? `/api/profile/photo/${st.profile.profilePhoto}` : 'assets/core/img/default-avatar.png';
    const settingsName = $('settingsName');
    const settingsRole = $('settingsRole');
    const settingsAvatar = $('settingsAvatar');
    if (settingsName) settingsName.textContent = profileName;
    if (settingsRole) settingsRole.textContent = `${profileDept} Learner`;
    if (settingsAvatar) settingsAvatar.src = avatarSrc;
  }
  function closeSettingsModal() {
    const modal = $('settingsModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.setAttribute('aria-hidden', 'true');
    }
  }
  function setSection(sec) {
    if (sec === 'settings') {
      openSettingsModal();
      if (st.sec === 'settings') {
        st.sec = 'dashboard';
        $$('.section').forEach(s => s.classList.toggle('active', s.id === 'dashboard'));
      }
      return;
    }
    st.sec = sec;
    localStorage.setItem(K.sec, sec);
    $$('.section').forEach(s => s.classList.toggle('active', s.id === sec));
    $$('.nav-link[data-section]').forEach(b => b.classList.toggle('active', b.dataset.section === sec));
    updateTopPlaceholder();
    if (isMobile()) closeSidebar();
    if (!booting) refresh();
  }
  function openNotificationTarget(targetUrl) {
    const resolved = getCurrentStudentViewTarget(targetUrl);
    if (!resolved) return;

    const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const targetPath = resolved.pathname.replace(/\/+$/, '').toLowerCase();
    const sameStudentShell = targetPath.endsWith('/pages/student-ui.html') || targetPath === currentPath;
    if (!sameStudentShell) {
      window.location.href = resolved.href;
      return;
    }

    const querySection = normalizeSectionName(resolved.searchParams.get('section'));
    const hashSection = normalizeSectionName((resolved.hash || '').replace(/^#/, ''));
    const nextSection = querySection || hashSection;

    if (nextSection) {
      setSection(nextSection);
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('section', nextSection);
      nextUrl.hash = '';
      history.replaceState({}, '', nextUrl);
    }

    const detailParams = ['notificationId', 'attemptId', 'certificateId', 'examCode'];
    const hasDetail = detailParams.some((key) => resolved.searchParams.has(key));
    if (hasDetail) {
      const nextUrl = new URL(window.location.href);
      detailParams.forEach((key) => {
        const value = resolved.searchParams.get(key);
        if (value) nextUrl.searchParams.set(key, value);
      });
      history.replaceState({}, '', nextUrl);
    }

    if (!nextSection && !hasDetail) {
      const fallbackUrl = new URL(resolved.href);
      fallbackUrl.hash = '';
      window.location.href = fallbackUrl.href;
    }
  }
  function openSidebar() { el.sidebar.classList.add('open'); document.body.classList.add('sidebar-open'); }
  function closeSidebar() { el.sidebar.classList.remove('open'); document.body.classList.remove('sidebar-open'); updateSidebarToggle(); }
  function toggleSidebar() { if (isMobile()) (el.sidebar.classList.contains('open') ? closeSidebar() : openSidebar()); else el.sidebar.classList.toggle('collapsed'); updateSidebarToggle(); }
  function updateSidebarToggle() {
    if (!el.toggle) return;
    const isCollapsed = !isMobile() && el.sidebar.classList.contains('collapsed');
    const isOpen = isMobile() && el.sidebar.classList.contains('open');
    const icon = isMobile() ? (isOpen ? 'collapse' : 'menu') : (isCollapsed ? 'menu' : 'collapse');
    const text = isMobile() ? 'Menu' : (isCollapsed ? 'Expand' : 'Collapse');
    el.toggle.setAttribute('aria-label', `${text} sidebar`);
    el.toggle.querySelector('.svg-icon').innerHTML = ico[icon];
    const label = el.toggle.querySelector('.toggle-text');
    if (label) label.textContent = text;
  }
  function applyProfile() {
    save(K.p, st.profile);
    const profileName = st.profile.fullName || 'Student';
    const profileDept = st.profile.department || 'Department';
    const profileEmail = st.profile.email || 'student@sem.edu';
    const profileCollege = st.profile.collegeName || '-';
    const profileCompleted = Boolean(st.profile.profileCompleted || (st.profile.fullName && st.profile.email && st.profile.collegeName && st.profile.department && st.profile.rollNumber));
    const rawProfileDate = st.profile.dateOfBirth ? new Date(st.profile.dateOfBirth) : null;
    const profileDate = rawProfileDate && !Number.isNaN(rawProfileDate.getTime())
      ? rawProfileDate.toLocaleDateString([], { month: 'short', day: '2-digit', year: 'numeric' })
      : '-';
    const setProfileText = (id, value) => {
      const node = $(id);
      if (node) node.textContent = value || '-';
    };

    el.sidebarName.textContent = profileName;
    el.sidebarRole.textContent = `${profileDept} Learner`;

    // Top nav name & role
    el.topName.textContent = profileName;
    const tr = $('topRole');
    if (tr) tr.textContent = `${profileDept} Learner`;

    // Dropdown profile details
    const dn = $('dropdownName');
    if (dn) dn.textContent = profileName;
    const de = $('dropdownEmail');
    if (de) de.textContent = profileEmail;

    const photoSrc = (st.profile.profilePhoto && st.profile.profilePhoto.trim())
      ? st.profile.profilePhoto
      : avatar(st.profile.fullName);

    el.sidebarAvatar.src = photoSrc;
    el.topAvatar.src = photoSrc;

    const da = $('dropdownAvatar');
    if (da) da.src = photoSrc;

    setProfileText('studentProfileSubtitle', `${profileDept} Learner`);
    setProfileText('studentProfileCollege', profileCollege);
    setProfileText('studentProfileEmail', profileEmail);
    setProfileText('profileStatusChip', profileCompleted ? 'Active' : 'Pending');
    setProfileText('studentAccountRoll', st.profile.rollNumber);
    setProfileText('studentAccountStatus', 'Active');
    setProfileText('studentProfileComplete', profileCompleted ? 'Complete' : 'Pending');
    setProfileText('studentAccountYear', st.profile.year);
    setProfileText('studentAccountSection', st.profile.section);
    setProfileText('studentDetailName', profileName);
    setProfileText('studentDetailEmail', profileEmail);
    setProfileText('studentDetailPhone', st.profile.phone);
    setProfileText('studentDetailCollege', profileCollege);
    setProfileText('studentDetailDepartment', profileDept);
    setProfileText('studentDetailYear', st.profile.year);
    setProfileText('studentDetailRoll', st.profile.rollNumber);
    setProfileText('studentDetailSection', st.profile.section);
    setProfileText('studentDetailDob', profileDate);
    setProfileText('studentDetailGender', st.profile.gender);
    $('profileStatusChip')?.classList.toggle('is-pending', !profileCompleted);
    $('studentProfileComplete')?.classList.toggle('is-pending', !profileCompleted);

    fillProfileForm(el.profileForm);
    fillProfileForm(el.profileEditorForm);
    syncProfilePhotoPreview();
  }
  function applySettings() { save(K.s, st.settings); document.body.classList.toggle('student-compact', !!st.settings.compactDensity); document.body.classList.toggle('student-contrast', !!st.settings.highContrast); const t = $$('.toggle-row input[type="checkbox"]'); if (t[0]) t[0].checked = !!st.settings.emailAlerts; if (t[1]) t[1].checked = !!st.settings.examReminders; if (t[2]) t[2].checked = !!st.settings.compactDensity; if (t[3]) t[3].checked = !!st.settings.highContrast; }
  function resolveTheme(mode) { return 'light'; }
  function chartPalette() {
    const resolved = 'light';
    const dark = false;
    return {
      grid: 'rgba(148, 163, 184, 0.18)',
      line: '#3b82f6',
      lineFillStart: 'rgba(59, 130, 246, 0.28)',
      lineFillEnd: 'rgba(59, 130, 246, 0.02)',
      barTop: 'rgba(139, 92, 246, 0.92)',
      barBottom: 'rgba(59, 130, 246, 0.46)',
      text: '#0f172a'
    };
  }
  function applyTheme(mode = 'light') {
    st.theme = 'light';
    localStorage.setItem(K.t, 'light');
    const resolved = 'light';
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-mode', 'light');
    document.documentElement.style.colorScheme = resolved;
    if (el.themeButtons) el.themeButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.themeMode === 'light'));
    if (el.analyticsLineChart || el.analyticsBarChart || el.analyticsDonutChart || el.performanceTrendChart) {
      renderAnalyticsCharts();
    }
  }
  function renderCards() {
    const nameEl = $('dashWelcomeName');
    if (nameEl && st.profile?.fullName) {
      nameEl.textContent = st.profile.fullName.split(' ')[0];
    }

    const c = [
      ['Total Exams',        st.data.dash.totalExams,           'dashboard',    'blue',   '↑ 20%'],
      ['Attempted Exams',    st.data.dash.attemptedCount,       'exams',        'purple', '↑ 20%'],
      ['Average Score',      pct(st.data.dash.averageScore),    'analytics',    'green',  '↑ 8.5%'],
      ['Certificates Earned',st.data.dash.certificatesEarned,  'certificates', 'amber',  '↑ 100%']
    ];

    el.dashStatsGrid.innerHTML = c.map(([t, v, i, tn, trend]) => {
      const isUp = trend.startsWith('↑');
      const trendClass = isUp ? 'up' : 'down';
      return `
        <article class="stat-card stat-${tn}">
          <div class="stat-icon">${svg(i)}</div>
          <div class="stat-copy">
            <span class="stat-label">${t}</span>
            <strong class="stat-value">${v}</strong>
            <small class="stat-hint">
              All time
              <span class="stat-trend-delta ${trendClass}">${trend}</span>
            </small>
          </div>
        </article>
      `;
    }).join('');

    const a = st.data.analytics;
    if (el.analyticsCards) {
      el.analyticsCards.innerHTML = [
        ['Attempted Exams', a.attemptedExams, 'dashboard'],
        ['Average Score', pct(a.averageScore), 'analytics'],
        ['Highest Score', a.highestScore, 'star'],
        ['Lowest Score', a.lowestScore, 'results']
      ].map(([t, v, i]) => `
        <article class="stat-card">
          <div class="stat-icon">${svg(i)}</div>
          <div class="stat-copy">
            <span class="stat-label">${t}</span>
            <strong class="stat-value">${v}</strong>
          </div>
        </article>
      `).join('');
    }
  }
  function getAnalyticsRows() {
    const rows = Array.isArray(st.data.results) ? st.data.results : [];
    if (rows.length) return rows;
    return (st.data.dash.attempts || []).map((attempt) => ({
      score: Number(attempt.obtainedMarks || 0),
      percentage: Number(attempt.percentage || 0),
      passed: Number(attempt.percentage || 0) >= 40
    }));
  }
  function analyticsWindowDays(filterValue = 'all-exams') {
    const key = String(filterValue || '').toLowerCase();
    if (key === 'this-month') return 30;
    if (key === 'last-3-months') return 90;
    return Infinity;
  }
  function analyticsDateKey(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
  }
  function analyticsWindowRows(rows, filterValue = 'all-exams') {
    const windowDays = analyticsWindowDays(filterValue);
    if (!Number.isFinite(windowDays)) return rows.slice();
    const threshold = Date.now() - (windowDays * 24 * 60 * 60 * 1000);
    return rows.filter((row) => {
      const ts = new Date(row.submittedAt || row.evaluatedAt || row.updatedAt || row.createdAt || 0).getTime();
      return Number.isFinite(ts) && ts >= threshold;
    });
  }
  function analyticsTrendSeries(rows, filterValue = 'all-exams') {
    const filtered = analyticsWindowRows(rows, filterValue).slice().sort((a, b) => {
      const aTime = new Date(a.submittedAt || a.evaluatedAt || a.updatedAt || a.createdAt || 0).getTime();
      const bTime = new Date(b.submittedAt || b.evaluatedAt || b.updatedAt || b.createdAt || 0).getTime();
      return aTime - bTime;
    });
    const buckets = new Map();
    filtered.forEach((row) => {
      const key = analyticsDateKey(row.submittedAt || row.evaluatedAt || row.updatedAt || row.createdAt);
      if (!key) return;
      buckets.set(key, (buckets.get(key) || 0) + 1);
    });
    const keys = Array.from(buckets.keys()).sort();
    const compactKeys = keys.length > 5 ? keys.slice(-5) : keys;
    const labels = compactKeys.map((key) => {
      const d = new Date(`${key}T00:00:00`);
      return d.toLocaleDateString([], { month: 'short', day: '2-digit' });
    });
    const values = compactKeys.map((key) => buckets.get(key) || 0);
    return { labels, values, keys: compactKeys, filtered };
  }
  function analyticsPassSeries(rows, filterValue = 'all-exams') {
    const filtered = analyticsWindowRows(rows, filterValue);
    const passed = filtered.filter((row) => Boolean(row.passed) || Number(row.percentage || 0) >= 40).length;
    const failed = filtered.filter((row) => !((Boolean(row.passed) || Number(row.percentage || 0) >= 40)) && Number(row.percentage || 0) > 0).length;
    const unfinished = Math.max(filtered.length - passed - failed, 0);
    return {
      labels: ['Passed', 'Failed', 'Not Finished'],
      values: [passed, failed, unfinished],
      filtered
    };
  }
  function analyticsMixSeries(rows, filterValue = 'all-exams') {
    const filtered = analyticsWindowRows(rows, filterValue);
    const buckets = filtered.reduce((acc, row) => {
      const pctValue = Number(row.percentage || 0);
      if (pctValue >= 80) acc.high += 1;
      else if (pctValue >= 60) acc.good += 1;
      else if (pctValue >= 40) acc.mid += 1;
      else acc.poor += 1;
      return acc;
    }, { high: 0, good: 0, mid: 0, poor: 0 });
    return {
      parts: [
        { label: '80 - 100', value: buckets.high, color: '#7c3aed' },
        { label: '60 - 79', value: buckets.good, color: '#60a5fa' },
        { label: '40 - 59', value: buckets.mid, color: '#fbbf24' },
        { label: '0 - 39', value: buckets.poor, color: '#ff5f87' }
      ],
      buckets,
      filtered
    };
  }
  function analyticsMixLegendItems(series) {
    const total = Math.max(series.filtered.length, 1);
    return [
      { label: '80 - 100 (Excellent)', count: series.buckets.high, color: '#7c3aed' },
      { label: '60 - 79 (Good)', count: series.buckets.good, color: '#60a5fa' },
      { label: '40 - 59 (Average)', count: series.buckets.mid, color: '#fbbf24' },
      { label: '0 - 39 (Poor)', count: series.buckets.poor, color: '#ff5f87' }
    ].map((item) => {
      const percent = Math.round((item.count * 100) / total);
      return { ...item, percent };
    });
  }
  function computeAnalyticsSnapshot(rows = getAnalyticsRows()) {
    const sourceRows = Array.isArray(rows) ? rows : [];
    const attemptedExams = sourceRows.length;
    const percentages = sourceRows.map((row) => Number(row.percentage || 0));
    const averageScore = attemptedExams ? percentages.reduce((sum, value) => sum + value, 0) / attemptedExams : 0;
    const highestScore = percentages.length ? Math.max(...percentages) : 0;
    const lowestScore = percentages.length ? Math.min(...percentages) : 0;
    const passRate = attemptedExams ? (sourceRows.filter((row) => Boolean(row.passed) || Number(row.percentage || 0) >= 40).length * 100.0) / attemptedExams : 0;
    const trend = percentages.length ? percentages.slice(-8) : [0, 0, 0, 0];
    const scoreMix = sourceRows.reduce((acc, row) => {
      const pctValue = Number(row.percentage || 0);
      if (pctValue >= 80) acc.high += 1;
      else if (pctValue >= 50) acc.mid += 1;
      else acc.low += 1;
      return acc;
    }, { high: 0, mid: 0, low: 0 });
    return { attemptedExams, averageScore, highestScore, lowestScore, passRate, trend, scoreMix };
  }
  function normalizeAnalyticsSnapshot(source, rows = getAnalyticsRows()) {
    const computed = computeAnalyticsSnapshot(rows);
    const analytics = source && typeof source === 'object' ? source : {};
    const scoreMix = analytics.scoreMix && typeof analytics.scoreMix === 'object'
      ? analytics.scoreMix
      : computed.scoreMix;
    return {
      attemptedExams: Number(analytics.attemptedExams ?? computed.attemptedExams ?? 0),
      averageScore: Number(analytics.averageScore ?? computed.averageScore ?? 0),
      highestScore: Number(analytics.highestScore ?? computed.highestScore ?? 0),
      lowestScore: Number(analytics.lowestScore ?? computed.lowestScore ?? 0),
      passRate: Number(analytics.passRate ?? computed.passRate ?? 0),
      trend: Array.isArray(analytics.trend) ? analytics.trend : computed.trend,
      scoreMix: {
        high: Number(scoreMix.high ?? computed.scoreMix.high ?? 0),
        mid: Number(scoreMix.mid ?? computed.scoreMix.mid ?? 0),
        low: Number(scoreMix.low ?? computed.scoreMix.low ?? 0)
      }
    };
  }
  function renderAnalyticsCards() {
    const analytics = normalizeAnalyticsSnapshot(st.data.analytics, getAnalyticsRows());
    st.data.analytics = analytics;
    el.analyticsCards.innerHTML = [
      ['Attempted Exams', analytics.attemptedExams, 'dashboard', 'purple', 'Total exams attempted'],
      ['Average Score', pct(analytics.averageScore), 'analytics', 'blue', 'Average across all exams'],
      ['Highest Score', fmtScore(analytics.highestScore), 'star', 'green', 'Your best score'],
      ['Lowest Score', fmtScore(analytics.lowestScore), 'results', 'amber', 'Your lowest score']
    ].map(([t, v, i, tone, hint]) => `
      <article class="stat-card stat-${tone}">
        <div class="stat-icon">${svg(i)}</div>
        <div class="stat-copy">
          <span class="stat-label">${t}</span>
          <strong class="stat-value">${v}</strong>
          <small class="stat-hint">${hint}</small>
        </div>
      </article>`).join('');
  }
  function renderDashboardTable() {
    const q = st.q.trim().toLowerCase();
    const rows = st.data.dash.attempts.filter(r =>
      !q || [r.examCode, r.badge, r.status].some(v => String(v).toLowerCase().includes(q))
    );

    const displayRows = rows.slice(0, 5);

    el.recentAttemptsBody.innerHTML = displayRows.length ? displayRows.map(r => {
      const badgeClass = String(r.badge).toLowerCase();
      let displayDate = 'Recent';
      if (r.date && r.date !== 'Recent') {
        const d = new Date(r.date);
        if (!Number.isNaN(d.getTime())) {
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const day = d.getDate();
          const month = months[d.getMonth()];
          const year = d.getFullYear();
          let hours = d.getHours();
          const minutes = String(d.getMinutes()).padStart(2, '0');
          const ampm = hours >= 12 ? 'PM' : 'AM';
          hours = hours % 12;
          hours = hours ? hours : 12;
          displayDate = `${day} ${month} ${year} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
        }
      }
      return `
        <tr class="clickable-row" data-detail="attempt" data-code="${r.examCode}">
          <td><strong>${r.examCode}</strong></td>
          <td>${r.obtainedMarks}</td>
          <td>${r.totalMarks}</td>
          <td>${pct(r.percentage)}</td>
          <td><span class="dash-badge ${badgeClass}">${r.badge}</span></td>
          <td>
            <div class="dash-date-cell">
              ${svg('calendar')}
              <span>${displayDate}</span>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `
      <tr>
        <td colspan="6" class="empty-state">No recent attempts found.</td>
      </tr>
    `;

    const viewAllBtn = $('dashViewAllAttemptsBtn');
    if (viewAllBtn) {
      viewAllBtn.onclick = () => {
        const resultsLink = document.querySelector('.side-nav button[data-section="results"]');
        if (resultsLink) {
          resultsLink.click();
        }
      };
    }
  }
  function examEmptyState(title, description) {
    return `
      <div class="exam-empty-state">
        <strong>${title}</strong>
        <p>${description}</p>
      </div>`;
  }

  function examCardHtml(exam, view = 'catalog') {
    const access = examActionForView(exam, view);
    if (!access) return '';
    const state = examRuntimeState(exam);
    const result = state.result;
    const verificationCompleted = isExamVerificationComplete(exam.examCode);
    const verificationBadge = renderVerificationBadge(exam);
    const startAt = getExamDate(exam);
    const attemptUsed = Math.min(Number(exam.attemptsUsed || 0), Number(exam.maxAttempts || 0));
    const attemptMax = Math.max(Number(exam.maxAttempts || 0), 1);
    const attemptRemaining = calculateAttemptsRemaining(exam);
    const attemptPercent = clamp((attemptUsed / attemptMax) * 100, 0, 100);
    const topStatus = state.completed ? 'CLOSED' : verificationCompleted ? 'VERIFIED' : state.live ? 'LIVE' : state.resumeEligible ? 'RESUME' : state.verificationOpen ? 'AVAILABLE' : state.upcoming && !state.expired ? 'UPCOMING' : 'CLOSED';
    const topStatusTone = state.completed ? 'closed' : verificationCompleted ? 'success' : state.live ? 'available' : state.resumeEligible ? 'resume' : state.verificationOpen ? 'upcoming' : state.upcoming && !state.expired ? 'upcoming' : 'closed';
    const accessNote = state.live
      ? (verificationCompleted ? 'Verification completed. Exam is currently available.' : 'Exam is currently available.')
      : state.expired
        ? 'Exam is not accessible now.'
        : state.resumeEligible
          ? 'Saved session ready to continue.'
          : !state.registered && state.registrationOpen
            ? 'Registration open.'
            : !state.registered && state.upcoming
              ? 'Upcoming exam.'
              : state.verificationOpen
                ? (verificationCompleted ? 'Verification completed.' : 'Verification window open.')
                : 'Registration closed.';
    const footerTitle = state.completed ? 'Closed' : state.live ? 'Live' : state.resumeEligible ? 'Resume Session' : !state.registered && state.registrationOpen ? 'Register Now' : !state.registered && state.upcoming ? 'Upcoming' : 'Closed';
    const footerBody = state.completed
      ? 'This exam is currently closed.'
      : state.live
        ? (verificationCompleted ? 'Verification completed. Enter the exam workspace.' : 'This exam is live now.')
        : state.resumeEligible
          ? 'This exam can be resumed from the saved session.'
          : !state.registered && state.registrationOpen
            ? 'Registration is open for this exam window.'
            : !state.registered && state.upcoming
              ? 'This exam will open later.'
              : state.verificationOpen
                ? 'Verification is open for eligible candidates.'
                : 'This exam is currently closed.';
    const myExamMenu = view === 'my' ? `
      <div class="exam-card-menu">
        <button class="btn ghost exam-card-menu-btn" type="button" data-action="exam-card-menu-toggle" aria-expanded="false" aria-label="More exam actions">&#8942;</button>
        <div class="exam-card-menu-panel" role="menu" aria-label="Exam actions">
          <button class="exam-card-menu-item" type="button" data-action="exam-detail" data-code="${exam.examCode}" role="menuitem">Details</button>
          <button class="exam-card-menu-item" type="button" data-action="exam-instructions" data-code="${exam.examCode}" role="menuitem">Instructions</button>
        </div>
      </div>` : '';
    return `
      <article class="exam-card ${view === 'my' ? 'my-exam-card' : ''}" data-status="${exam.status}" data-exam-view="${view}" data-exam-code="${exam.examCode}" data-action="exam-detail" role="button" tabindex="0">
          <div class="exam-card-shell">
            
            <!-- Compact Header Structure -->
            <div class="exam-card-badges-row">
              <div class="badges-left">
                <span class="exam-status-chip ${topStatusTone}">${svg(state.completed ? 'lock' : state.live ? 'clock' : 'shield')} <span>${topStatus}</span></span>
                ${verificationBadge ? (
        verificationCompleted
          ? `<span class="exam-verify-badge is-ok">${svg('shield')} Verified</span>`
          : `<span class="exam-verify-badge is-pending">${svg('shield')} Verify ID</span>`
      ) : ''}
              </div>
              ${myExamMenu}
            </div>

            <div class="exam-card-title-block">
              <h3 class="exam-title">${escapeHtml(exam.title || 'Untitled Exam')}</h3>
              <p class="exam-subject">
                ${escapeHtml(exam.subject || 'Subject')}
                <code class="exam-code-inline">${escapeHtml(exam.examCode)}</code>
              </p>
            </div>

            <!-- Compact Meta Grid -->
            <div class="exam-meta-grid">
              <div class="exam-meta-box">
                <span class="exam-meta-label">Attempts</span>
                <strong class="exam-meta-value">${attemptUsed} / ${attemptMax}</strong>
              </div>
              <div class="exam-meta-box">
                <span class="exam-meta-label">Start Time</span>
                <strong class="exam-meta-value">${formatFullDateTime(startAt).replace(/, \d{4}/, '')}</strong>
              </div>
              <div class="exam-meta-box">
                <span class="exam-meta-label">End Time</span>
                <strong class="exam-meta-value">${formatFullDateTime(state.endAt).replace(/, \d{4}/, '')}</strong>
              </div>
            </div>

            <!-- Compact Footer Info & Actions -->
            <div class="exam-footer-row">
              <div class="exam-footer-state">
                ${svg(state.completed ? 'lock' : state.live ? 'clock' : 'shield')}
                <span>${footerTitle}</span>
              </div>
              <div class="exam-actions-shell ${view === 'my' ? 'exam-actions-shell--my' : 'exam-actions-shell--catalog'}">
                ${view !== 'my' ? `
                  <button class="btn ghost btn-sm" type="button" data-action="exam-detail" data-code="${exam.examCode}">Details</button>
                ` : ''}
                ${!access.disabled ? `
                  <button class="btn primary btn-sm" type="button" data-action="${access.action}" data-code="${exam.examCode}">${escapeHtml(access.label)}</button>
                ` : (view === 'my' ? `
                  <button class="btn ghost btn-sm" type="button" data-action="${access.action}" data-code="${exam.examCode}" disabled aria-disabled="true">${escapeHtml(access.label)}</button>
                ` : '')}
              </div>
            </div>

        </div>
      </article>`;
  }

  function renderExamCatalog() {
    const q = (el.examSearch.value.trim() || st.q).toLowerCase();
    const activeTab = el.examTabs.find((btn) => btn.classList.contains('active'))?.dataset.tab || 'all';
    renderStatusLegend();
    const visible = st.data.exams.filter((exam) => {
      const matchesQuery = !q || [exam.title, exam.examCode, exam.subject, exam.status, String(exam.durationMinutes), String(exam.totalMarks)].some((v) => String(v).toLowerCase().includes(q));
      const group = examCatalogGroup(exam);
      if (!group) return false;
      const matchesTab = activeTab === 'all' || group === activeTab;
      const filter = el.examFilter.value;
      const matchesFilter = filter === 'all' || filter === group;
      return matchesQuery && matchesTab && matchesFilter;
    });

    const groups = {
      unregistered: visible.filter((exam) => examCatalogGroup(exam) === 'unregistered'),
      upcoming: visible.filter((exam) => examCatalogGroup(exam) === 'upcoming'),
      closed: visible.filter((exam) => examCatalogGroup(exam) === 'closed')
    };

    el.unregisteredGrid.innerHTML = groups.unregistered.length ? groups.unregistered.slice().sort(sortExamStartAsc).map((exam) => examCardHtml(exam, 'catalog')).join('') : examEmptyState('No unregistered exams', 'Every exam in this category has already been registered or filtered out.');
    el.upcomingGrid.innerHTML = groups.upcoming.length ? groups.upcoming.slice().sort(sortExamStartAsc).map((exam) => examCardHtml(exam, 'catalog')).join('') : examEmptyState('No upcoming exams', 'Upcoming exam windows will appear here once they are scheduled.');
    el.closedGrid.innerHTML = groups.closed.length ? groups.closed.slice().sort(sortExamEndDesc).map((exam) => examCardHtml(exam, 'catalog')).join('') : examEmptyState('No closed exams', 'Completed or expired exams will appear here automatically.');

    const visibleCount = visible.length;
    el.summaryPill.textContent = `${visibleCount} visible ${visibleCount === 1 ? 'exam' : 'exams'}`;
    el.unregisteredCount.textContent = groups.unregistered.length;
    el.upcomingCount.textContent = groups.upcoming.length;
    el.closedCount.textContent = groups.closed.length;

    $$('.exam-group[data-group]', document).forEach((group) => {
      const groupType = group.dataset.group;
      group.classList.toggle('is-hidden', activeTab !== 'all' && activeTab !== groupType);
    });
  }

  function renderMyExams() {
    const q = (el.myExamSearch.value.trim() || st.q).toLowerCase();
    const activeTab = el.myExamTabs.find((btn) => btn.classList.contains('active'))?.dataset.myTab || 'all';
    const visible = st.data.exams.filter((exam) => {
      const group = myExamGroup(exam);
      if (!group) return false;
      const matchesQuery = !q || [exam.title, exam.examCode, exam.subject, String(exam.durationMinutes), String(exam.totalMarks), group].some((v) => String(v).toLowerCase().includes(q));
      const matchesTab = activeTab === 'all' || group === activeTab;
      const filter = el.myExamFilter.value;
      const matchesFilter = filter === 'all' || filter === group;
      return matchesQuery && matchesTab && matchesFilter;
    });

    const groups = {
      registered: visible.filter((exam) => myExamGroup(exam) === 'registered'),
      resume: visible.filter((exam) => myExamGroup(exam) === 'resume'),
      completed: visible.filter((exam) => myExamGroup(exam) === 'completed'),
      reexam: visible.filter((exam) => myExamGroup(exam) === 'reexam')
    };

    el.registeredGrid.innerHTML = groups.registered.length ? groups.registered.slice().sort(sortExamStartAsc).map((exam) => examCardHtml(exam, 'my')).join('') : examEmptyState('No registered exams', 'Register for an exam to see it here.');
    el.resumeMyGrid.innerHTML = groups.resume.length ? groups.resume.slice().sort(sortExamStartAsc).map((exam) => examCardHtml(exam, 'my')).join('') : examEmptyState('No resume sessions', 'Saved attempts will appear here when a session is in progress.');
    el.completedGrid.innerHTML = groups.completed.length ? groups.completed.slice().sort(sortExamEndDesc).map((exam) => examCardHtml(exam, 'my')).join('') : examEmptyState('No completed exams', 'Finished exams will appear here once the attempt limit is reached or the result is finalized.');
    el.reexamGrid.innerHTML = groups.reexam.length ? groups.reexam.slice().sort(sortExamEndDesc).map((exam) => examCardHtml(exam, 'my')).join('') : examEmptyState('No re-exam opportunities', 'Failed attempts eligible for retry will appear here.');

    const visibleCount = visible.length;
    el.myExamSummaryPill.textContent = `${visibleCount} visible ${visibleCount === 1 ? 'exam' : 'exams'}`;
    el.registeredCount.textContent = groups.registered.length;
    el.resumeMyCount.textContent = groups.resume.length;
    el.completedMyCount.textContent = groups.completed.length;
    el.reexamCount.textContent = groups.reexam.length;

    $$('.exam-group[data-my-group]', document).forEach((group) => {
      const groupType = group.dataset.myGroup;
      group.classList.toggle('is-hidden', activeTab !== 'all' && activeTab !== groupType);
    });
  }
  function renderResultsSummary() {
    const rows = st.data.results || [];
    const total = rows.length;
    const avg = total ? rows.reduce((sum, row) => sum + Number(row.percentage || 0), 0) / total : 0;
    const high = total ? Math.max(...rows.map((row) => Number(row.percentage || 0))) : 0;
    const pass = total ? (rows.filter((row) => row.passed).length / total) * 100 : 0;
    const cards = [
      ['Total Exams', total, 'dashboard', 'blue', 'Submitted result entries'],
      ['Average Percentage', pct(avg), 'analytics', 'purple', 'Across all completed attempts'],
      ['Highest Score', pct(high), 'star', 'green', 'Top score achieved'],
      ['Pass Rate', pct(pass), 'results', 'amber', 'Successful submissions']
    ];
    el.resultsSummaryGrid.innerHTML = cards.map(([label, value, icon, tone, hint]) => `
      <article class="summary-card summary-${tone}">
        <div class="summary-icon">${svg(icon)}</div>
        <div class="summary-copy">
          <span class="summary-label">${label}</span>
          <strong class="summary-value">${value}</strong>
          <small class="summary-hint">${hint}</small>
        </div>
      </article>
    `).join('');
  }
  function getFilteredResultsRows() {
    const q = (el.resultsSearch.value.trim() || st.q).toLowerCase();
    return st.data.results
      .slice()
      .sort(sortBySubmittedAtDesc)
      .filter((r) => (!q || [r.examCode, r.resultStatus, formatDate(r.submittedAt)].some((v) => String(v).toLowerCase().includes(q))) && resultsFilterValue(r));
  }
  function buildPaginationWindow(totalPages, currentPage) {
    if (totalPages <= 1) return [1];
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages = [1];
    const windowStart = Math.max(2, currentPage - 1);
    const windowEnd = Math.min(totalPages - 1, currentPage + 1);
    if (windowStart > 2) pages.push('ellipsis-start');
    for (let page = windowStart; page <= windowEnd; page += 1) pages.push(page);
    if (windowEnd < totalPages - 1) pages.push('ellipsis-end');
    pages.push(totalPages);
    return pages;
  }
  function renderResultsPagination(totalRows) {
    const pageSize = Math.max(1, Number(st.results.pageSize || 10));
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    st.results.page = clamp(Number(st.results.page || 1), 1, totalPages);
    const page = st.results.page;
    const start = totalRows ? ((page - 1) * pageSize) + 1 : 0;
    const end = totalRows ? Math.min(page * pageSize, totalRows) : 0;
    if (el.resultsPageInfo) {
      el.resultsPageInfo.textContent = `Showing ${start} to ${end} of ${totalRows} results`;
    }
    if (!el.resultsPagination) return;
    if (totalPages <= 1) {
      el.resultsPagination.innerHTML = '';
      return;
    }
    const items = buildPaginationWindow(totalPages, page);
    const pageButton = (label, targetPage, extraClass = '') => `
      <button type="button" class="results-page-btn ${extraClass}" data-results-page="${targetPage}" ${targetPage === page ? 'aria-current="page"' : ''}>${label}</button>
    `;
    el.resultsPagination.innerHTML = [
      pageButton('‹', Math.max(1, page - 1), `nav-btn ${page === 1 ? 'disabled' : ''}`),
      ...items.map((item) => (typeof item === 'number'
        ? pageButton(String(item), item, item === page ? 'active' : '')
        : '<span class="results-page-ellipsis">…</span>')),
      pageButton('›', Math.min(totalPages, page + 1), `nav-btn ${page === totalPages ? 'disabled' : ''}`)
    ].join('');
  }

  function resultsFilterValue(row) {
    const f = el.resultsFilter.value;
    if (f === 'all') return true;
    if (f === 'passed') return !!row.passed;
    if (f === 'failed') return !row.passed;
    if (f === 'highscore') return Number(row.percentage || 0) >= 90;
    if (f === 'recent') return true;
    return true;
  }
  function cycleResultsFilter() {
    if (!el.resultsFilter) return;
    const values = ['all', 'passed', 'failed', 'highscore', 'recent'];
    const current = values.indexOf(el.resultsFilter.value);
    const next = values[(current + 1) % values.length];
    el.resultsFilter.value = next;
    st.results.page = 1;
    renderResultsTable();
    toast('Filter updated', `Showing ${next === 'all' ? 'all results' : next.replace(/^\w/, (m) => m.toUpperCase())}.`, 'info');
  }
  function renderResultsTable() {
    const rows = getFilteredResultsRows();
    const pageSize = Math.max(1, Number(st.results.pageSize || 10));
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    st.results.page = clamp(Number(st.results.page || 1), 1, totalPages);
    const startIndex = (st.results.page - 1) * pageSize;
    const output = rows.slice(startIndex, startIndex + pageSize);
    el.resultsBody.innerHTML = output.length ? output.map((r) => {
      const isPass = r.passed || String(r.resultStatus || '').toUpperCase() === 'PASS';
      return `
      <tr class="result-row" data-detail="result" data-code="${r.id ?? r.attemptId ?? r.examCode}">
        <td><strong>${r.examCode}</strong></td>
        <td>${r.score}</td>
        <td>${pct(r.percentage)}</td>
        <td><span class="result-badge ${isPass ? 'pass' : 'fail'}">${isPass ? 'PASS' : 'FAIL'}</span></td>
        <td>${r.correctAnswers}</td>
        <td>${r.wrongAnswers}</td>
        <td>${r.unansweredQuestions}</td>
        <td>${formatDuration(r.timeTakenSeconds)}</td>
        <td>${formatDate(r.submittedAt)}</td>
        <td>
          <button class="result-action" type="button" data-action="result-view" data-code="${r.id ?? r.attemptId ?? r.examCode}">
            <span>View Details</span>
            <svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="chevron"><path d="m1 1 4 4 4-4"/></svg>
          </button>
        </td>
      </tr>`;
    }).join('') : `<tr class="empty-row"><td colspan="10" class="empty-state"><strong>No results match the selected filters.</strong><span>Try clearing the search or choose a different status.</span></td></tr>`;
    renderResultsPagination(rows.length);
  }
  const gradeOrder = { 'A+': 5, A: 4, 'B+': 3, B: 2, 'C+': 1, C: 0 };
  const certStatusLabel = (revoked) => (revoked ? 'REVOKED' : 'VERIFIED');
  const certStatusClass = (revoked) => (revoked ? 'fail' : 'pass');
  const certToneClass = (cert) => {
    if (cert?.revoked) return 'tone-revoked';
    const grade = String(cert?.grade || '').toUpperCase();
    if (grade === 'A+' || Number(cert?.score || 0) >= 90) return 'tone-green';
    if (grade === 'A' || Number(cert?.score || 0) >= 80) return 'tone-teal';
    if (grade === 'B+' || Number(cert?.score || 0) >= 70) return 'tone-purple';
    return 'tone-blue';
  };
  const latestCertificate = (rows) => rows.slice().sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime())[0];
  function renderCertificateSummary() {
    const rows = st.data.certs || [];
    const latest = latestCertificate(rows);
    const highest = rows.reduce((acc, c) => (gradeOrder[c.grade] > gradeOrder[acc.grade] ? c : acc), rows[0] || { grade: 'C' });
    const verifiedCount = rows.filter((c) => !c.revoked).length;
    const cards = [
      { label: 'Total Certificates', value: rows.length, icon: 'certificates', tone: 'blue', hint: 'Issued certificate records', valueClass: '' },
      { label: 'Highest Grade', value: highest?.grade || '-', icon: 'star', tone: 'purple', hint: latest ? latest.examTitle : 'No certificates yet', valueClass: '' },
      { label: 'Latest Certificate', value: latest ? latest.certificateId : '-', icon: 'dashboard', tone: 'green', hint: latest ? formatDate(latest.issuedAt) : 'Awaiting issue', valueClass: 'summary-value-code' },
      { label: 'Verified Certificates', value: verifiedCount, icon: 'results', tone: 'amber', hint: 'Currently active certificates', valueClass: '' }
    ];
    el.certificatesSummaryGrid.innerHTML = cards.map((card) => `
      <article class="summary-card summary-${card.tone}">
        <div class="summary-icon">${svg(card.icon)}</div>
        <div class="summary-copy">
          <span class="summary-label">${card.label}</span>
          <strong class="summary-value ${card.valueClass}">${card.value}</strong>
          <small class="summary-hint">${card.hint}</small>
        </div>
      </article>
    `).join('');
  }
  function renderCertificates() {
    const q = (el.certificatesSearch.value.trim() || st.q).toLowerCase();
    const f = el.certificatesFilter.value;
    const allRows = (st.data.certs || [])
      .slice()
      .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime())
      .filter((c) => {
        const matchesQuery = !q || [c.certificateId, c.examTitle, c.studentName, c.collegeName, c.department, c.rollNumber, c.examCode, c.grade].some((v) => String(v).toLowerCase().includes(q));
        if (!matchesQuery) return false;
        if (f === 'all') return true;
        if (f === 'verified') return !c.revoked;
        if (f === 'revoked') return !!c.revoked;
        if (f === 'highest') return gradeOrder[c.grade] >= gradeOrder['A+'] || c.score >= 90;
        if (f === 'recent') return true;
        return true;
      });
    const PAGE_SIZE = 8;
    if (!st._certPage) st._certPage = 1;
    const totalPages = Math.max(1, Math.ceil(allRows.length / PAGE_SIZE));
    if (st._certPage > totalPages) st._certPage = totalPages;
    const pageStart = (st._certPage - 1) * PAGE_SIZE;
    const output = allRows.slice(pageStart, pageStart + PAGE_SIZE);
    
    const certTopColor = (c) => {
      if (c.revoked) return '#ef4444';
      const grade = String(c.grade || '').toUpperCase();
      if (grade === 'A+' || Number(c.score || 0) >= 90) return '#10b981'; // Green
      if (grade === 'A' || Number(c.score || 0) >= 80) return '#3b82f6'; // Blue
      if (grade === 'B+' || Number(c.score || 0) >= 70) return '#8b5cf6'; // Purple
      if (grade === 'B' || Number(c.score || 0) >= 60) return '#f97316'; // Orange
      return '#eab308'; // Gold/Yellow
    };

    el.certificatesGrid.innerHTML = output.length ? output.map((c) => {
      const topColor = certTopColor(c);
      const isVerified = !c.revoked;
      const name = c.studentName || st.profile.fullName || 'Koram Yashwanth Reddy';
      
      return `
      <article class="certificate-card new-style" data-action="certificate-preview" data-code="${c.certificateId}">
        <div class="cert-card-preview-wrapper" style="--cert-theme: ${topColor};">
           <div class="cert-preview-inner">
             <div class="cert-preview-header">
               <span class="cert-preview-brand">SEM</span>
             </div>
             <div class="cert-preview-body">
               <span class="cert-preview-achievement">CERTIFICATE OF ACHIEVEMENT</span>
               <span class="cert-preview-certify">This is to certify that</span>
               <strong class="cert-preview-name">${name}</strong>
               <span class="cert-preview-certify">has successfully completed the exam</span>
               <strong class="cert-preview-exam">${c.examTitle}</strong>
             </div>
             <div class="cert-preview-footer">
               <div class="cert-preview-seal">
                 <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                   <circle cx="12" cy="12" r="10" fill="#ecfdf5"/>
                   <polyline points="8 12 11 15 16 9" />
                 </svg>
               </div>
             </div>
           </div>
           <!-- Hover Action Overlay -->
           <div class="cert-hover-overlay">
             <button class="cert-overlay-btn btn-preview" data-action="certificate-preview" data-code="${c.certificateId}" title="Preview Certificate" type="button">
               <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
             </button>
             <button class="cert-overlay-btn btn-download" data-action="certificate-download" data-code="${c.certificateId}" title="Download PDF" type="button">
               <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
             </button>
           </div>
        </div>

        <div class="cert-card-details">
          <div class="cert-details-main">
            <div class="cert-details-left">
              ${isVerified 
                ? `<span class="cert-status-badge verified"><span class="status-dot">●</span> Verified</span>`
                : `<span class="cert-status-badge revoked"><span class="status-dot">●</span> Revoked</span>`}
              <h3 class="cert-detail-title">${c.examTitle}</h3>
              <div class="cert-detail-id">${c.certificateId}</div>
            </div>
            <div class="cert-details-right">
              <span class="cert-grade-label">GRADE</span>
              <strong class="cert-grade-value">${c.grade}</strong>
            </div>
          </div>
          <div class="cert-card-footer">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            <span>Issued: ${formatDate(c.issuedAt)}</span>
          </div>
        </div>
      </article>`;
    }).join('') : `
      <div class="cert-empty-state">
        <div class="cert-empty-sparkle cert-empty-sparkle-1">✦</div>
        <div class="cert-empty-sparkle cert-empty-sparkle-2">✦</div>
        <div class="cert-empty-sparkle cert-empty-sparkle-3">✦</div>
        <div class="cert-empty-illustration">
          <svg width="90" height="90" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="18" y="12" width="84" height="72" rx="8" fill="#f0f0fa" stroke="#c7c9f7" stroke-width="2"/>
            <rect x="28" y="28" width="64" height="6" rx="3" fill="#d4d5f5"/>
            <rect x="28" y="42" width="48" height="4" rx="2" fill="#e8e8fc"/>
            <rect x="28" y="54" width="36" height="4" rx="2" fill="#e8e8fc"/>
            <path d="M42 84v22l18-9 18 9V84" fill="#f0f0fa" stroke="#c7c9f7" stroke-width="2" stroke-linejoin="round"/>
            <circle cx="60" cy="78" r="12" fill="#fff" stroke="#c7c9f7" stroke-width="2"/>
            <polyline points="55 78 59 82 66 74" stroke="#6366f1" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          </svg>
        </div>
        <h3 class="cert-empty-title">No certificates found</h3>
        <p class="cert-empty-desc">Use a broader search or a different filter to reveal issued certificates.</p>
        <button class="cert-clear-btn" type="button" onclick="document.getElementById('certificatesSearch').value='';document.getElementById('certificatesFilter').value='all';document.getElementById('certificatesSearch').dispatchEvent(new Event('input'))">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16l-6 7v5l-4 2v-7z"/></svg>
          Clear Filters
        </button>
      </div>
    `;
    const countEl = $('certCountLabel');
    if (countEl) countEl.textContent = `Showing ${allRows.length} of ${(st.data.certs || []).length} certificates`;
    const prevBtn = $('certPrevBtn');
    const nextBtn = $('certNextBtn');
    const pageNums = $('certPageNums');
    if (prevBtn) prevBtn.disabled = st._certPage <= 1;
    if (nextBtn) nextBtn.disabled = st._certPage >= totalPages;
    if (pageNums) {
      const pages = [];
      for (let i = 1; i <= totalPages; i++) { pages.push(`<button class="cert-page-num${i === st._certPage ? ' active' : ''}" data-cert-page="${i}" type="button">${i}</button>`); }
      pageNums.innerHTML = pages.join('');
      pageNums.querySelectorAll('[data-cert-page]').forEach(btn => { btn.addEventListener('click', () => { st._certPage = Number(btn.dataset.certPage); renderCertificates(); }); });
    }
    if (prevBtn && !prevBtn._bound) { prevBtn._bound = true; prevBtn.addEventListener('click', () => { if (st._certPage > 1) { st._certPage--; renderCertificates(); } }); }
    if (nextBtn && !nextBtn._bound) { nextBtn._bound = true; nextBtn.addEventListener('click', () => { if (st._certPage < totalPages) { st._certPage++; renderCertificates(); } }); }
  }
  function applySearch(rows, query = '') {
    const q = String(query || '').trim().toLowerCase();
    return rows.filter((row) => !q || row.studentName.toLowerCase().includes(q));
  }

  function applySort(rows, sortKey = 'rank') {
    return rows.slice().sort((a, b) => {
      if (sortKey === 'score') return b.score - a.score || a.rank - b.rank || a.studentName.localeCompare(b.studentName);
      if (sortKey === 'percentage') return b.percentage - a.percentage || a.rank - b.rank || a.studentName.localeCompare(b.studentName);
      return a.rank - b.rank || b.score - a.score || a.studentName.localeCompare(b.studentName);
    });
  }

  function leaderboardRowsForMode() {
    return normalizeLeaderboardRows(activeLeaderboardRows()).map((row) => ({ ...row }));
  }
  function leaderboardDisplayName(row) {
    return escapeHtml(row?.studentName || 'Student');
  }
  function leaderboardDisplayId(row) {
    const id = String(row?.studentId || '').trim();
    return id ? `ID: ${escapeHtml(id)}` : 'ID: -';
  }
  function leaderboardToneClass(tone) {
    return ({ top: 'success', excellent: 'success', good: 'warning', needs: 'neutral' }[String(tone || '').toLowerCase()] || 'neutral');
  }

  function renderSummary(rows) {
    const total = rows.length;
    const top = rows.reduce((acc, row) => (row.percentage > (acc?.percentage ?? -Infinity) ? row : acc), rows[0] || null);
    const avg = total ? rows.reduce((sum, row) => sum + Number(row.percentage || 0), 0) / total : 0;
    const cards = [
      { label: 'Top Score', value: top ? pct(top.percentage) : '-', icon: 'star', tone: 'purple', hint: top ? `${top.studentName} (${top.studentId})` : 'No students yet' },
      { label: 'Total Participants', value: total, icon: 'dashboard', tone: 'blue', hint: `${st.leaderboard.mode === 'global' ? 'Global' : 'Exam'} cohort` },
      { label: 'Average Score', value: pct(avg), icon: 'analytics', tone: 'green', hint: 'Average across current filter' }
    ];
    el.leaderboardSummaryGrid.innerHTML = cards.map((card) => `
      <article class="summary-card summary-${card.tone}">
        <div class="summary-icon">${svg(card.icon)}</div>
        <div class="summary-copy">
          <span class="summary-label">${card.label}</span>
          <strong class="summary-value">${card.value}</strong>
          <small class="summary-hint">${card.hint}</small>
        </div>
      </article>
    `).join('');
  }

  function highlightUser(rows) {
    const user = rows.find((row) => row.studentId === st.currentUserId) || leaderboardRowsForMode().find((row) => row.studentId === st.currentUserId) || null;
    if (!user) {
      el.yourRankCard.innerHTML = `<div class="rank-spotlight-empty"><strong>Your Rank</strong><span>No rank found in the current leaderboard view.</span></div>`;
      return null;
    }
    const badgeInfo = leaderboardBadge(user.percentage);
    el.yourRankCard.innerHTML = `
      <div class="rank-spotlight-header">
        <div>
          <span class="rank-kicker">Your Rank</span>
          <h3>#${user.rank} ${leaderboardDisplayName(user)}</h3>
          <p class="rank-student-id">${leaderboardDisplayId(user)}</p>
          <p>${st.leaderboard.mode === 'global' ? 'Global leaderboard' : 'Exam leaderboard'} position for the active dataset.</p>
        </div>
        <span class="rank-chip ${badgeInfo.tone}">${badgeInfo.label}</span>
      </div>
      <div class="rank-spotlight-stats">
        <div class="rank-stat"><span>Score</span><strong style="font-weight: 500;">${fmtScore(user.score)}</strong></div>
        <div class="rank-stat"><span>Percentage</span><strong style="font-weight: 500;">${pct(user.percentage)}</strong></div>
        <div class="rank-stat"><span>Mode</span><strong style="font-weight: 500;">${st.leaderboard.mode === 'global' ? 'Global' : 'Exam'}</strong></div>
      </div>
    `;
    return user;
  }

  function renderPodium(rows) {
    const top3 = rows.slice(0, 3);
    el.podiumGrid.innerHTML = '';

    // We want physical order: Rank 2 on Left, Rank 1 in Center, Rank 3 on Right
    // So indices in top3: [1, 0, 2]
    const podiumOrder = [1, 0, 2];

    podiumOrder.forEach(idx => {
        const c = top3[idx];
        if (!c) return;

        const rank = idx + 1;
        const current = c.studentId === st.currentUserId;
        let rankClass = 'first podium-gold';
        let badgeText = 'TOP PERFORMER';
        let badgeTone = 'blue-badge';
        let containerStyle = 'order: 2; height: 320px; border: 2px solid rgba(59, 130, 246, 0.6); box-shadow: 0 18px 38px rgba(59, 130, 246, 0.14);';
        let avatarBg = 'linear-gradient(135deg, #3b82f6, #1d4ed8)';
        let scoreBgStyle = 'background: rgba(59, 130, 246, 0.08); color: #2563eb;';

        if (rank === 2) {
            rankClass = 'second podium-silver';
            badgeText = 'EXCELLENT';
            badgeTone = 'purple-badge';
            containerStyle = 'order: 1; height: 280px;';
            avatarBg = 'linear-gradient(135deg, #a78bfa, #7c3aed)';
            scoreBgStyle = 'background: rgba(139, 92, 246, 0.08); color: #7c3aed;';
        } else if (rank === 3) {
            rankClass = 'third podium-bronze';
            badgeText = 'GREAT';
            badgeTone = 'cyan-badge';
            containerStyle = 'order: 3; height: 260px;';
            avatarBg = 'linear-gradient(135deg, #67e8f9, #0891b2)';
            scoreBgStyle = 'background: rgba(6, 182, 212, 0.08); color: #0891b2;';
        }

        const card = document.createElement('div');
        card.className = `podium-card ${rankClass} ${current ? 'is-current-user' : ''}`;
        card.style = `
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            background: var(--bg-card);
            border: 1px solid var(--border-subtle);
            border-radius: 20px;
            padding: 24px 16px;
            text-align: center;
            position: relative;
            width: 210px;
            box-shadow: var(--shadow-card);
            transition: all 0.3s ease;
            ${containerStyle}
        `;

        card.innerHTML = `
            <div class="rank-badge-podium" style="width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 500; background: ${rank === 1 ? '#2563eb' : (rank === 2 ? '#6b7280' : '#b45309')}; color: #fff; font-size: 13px; position: absolute; top: -16px; left: 50%; transform: translateX(-50%); box-shadow: 0 4px 10px rgba(0,0,0,0.15);">${rank}</div>
            <div class="podium-avatar-initials" style="width: 64px; height: 64px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 500; color: #fff; background: ${avatarBg}; margin-bottom: 12px; box-shadow: 0 6px 12px rgba(0,0,0,0.1);">${initials(c.studentName)}</div>
            <h3 style="margin-bottom: 2px; font-size: 15px; font-weight: 700; color: var(--text-primary); text-overflow: ellipsis; white-space: nowrap; overflow: hidden; width: 100%;">${leaderboardDisplayName(c)}</h3>
            <div style="font-size: 11px; color: var(--text-tertiary); margin-bottom: 14px;">${leaderboardDisplayId(c)}</div>
            <div style="padding: 6px 16px; border-radius: 12px; font-size: 22px; font-weight: 500; line-height: 1; margin-bottom: 12px; ${scoreBgStyle}">${c.percentage.toFixed(1)}%<div style="font-size: 9px; font-weight: 500; text-transform: uppercase; margin-top: 2px; letter-spacing: 0.05em; opacity: 0.85;">Score</div></div>
            <div class="status-badge ${badgeTone}" style="font-size: 9px; padding: 4px 10px; border-radius: 20px; font-weight: 500; letter-spacing: 0.05em; text-transform: uppercase; ${rank === 1 ? 'background: #2563eb; color: #fff;' : 'background: rgba(0,0,0,0.05); color: var(--text-secondary);'}">${current ? 'YOU' : badgeText}</div>
        `;
        el.podiumGrid.appendChild(card);
    });
    if (top3.length === 0) {
      el.podiumGrid.innerHTML = `<div class="leaderboard-empty" style="width: 100%; text-align: center; padding: 32px; color: var(--text-tertiary);">No podium data available.</div>`;
    }
  }

  function renderTable(rows) {
    el.leaderboardBody.innerHTML = rows.length ? rows.map((row, index) => {
      const rank = index + 1;
      const current = row.studentId === st.currentUserId;
      const badgeInfo = leaderboardBadge(row.percentage);
      let rankCol = `<span class="rank-text" style="font-weight: 500; color: var(--text-tertiary)">#${rank}</span>`;
      if (rank === 1) rankCol = `<span class="rank-text" style="font-weight: 500; color: #2563eb">#1</span>`;
      else if (rank === 2) rankCol = `<span class="rank-text" style="font-weight: 500; color: #6b7280">#2</span>`;
      else if (rank === 3) rankCol = `<span class="rank-text" style="font-weight: 500; color: #b45309">#3</span>`;

      return `
        <tr class="clickable-row leaderboard-row ${current ? 'is-current-user' : ''}" data-detail="leader" data-code="${row.studentId}">
          <td style="vertical-align: middle;">${rankCol}</td>
          <td style="vertical-align: middle;">
            <div class="leaderboard-student" style="display: flex; align-items: center; gap: 12px;">
              <span class="avatar-initials" style="width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 500; color: #fff; background: linear-gradient(135deg, #4f46e5, #06b6d4); flex-shrink:0;">${initials(row.studentName)}</span>
              <div style="display: flex; flex-direction: column;">
                <strong style="font-weight: 500; color: var(--text-primary); font-size: 13.5px">${leaderboardDisplayName(row)}</strong>
                <small class="leaderboard-student-id" style="font-size: 10px; color: var(--text-tertiary);">${leaderboardDisplayId(row)}</small>
                ${current ? '<span class="leaderboard-me-tag" style="background:#2563eb; color:#fff; font-size: 9px; padding: 2px 6px; border-radius: 4px; font-weight: 500; display: inline-block; align-self: flex-start; margin-top:2px;">You</span>' : ''}
              </div>
            </div>
          </td>
          <td style="font-family: monospace; font-weight: 500; font-size: 13px; text-align: center; vertical-align: middle;">${Number(row.score).toFixed(1)}</td>
          <td style="font-weight: 500; color: #2563eb; text-align: center; vertical-align: middle;">${row.percentage.toFixed(1)}%</td>
          <td style="vertical-align: middle;">
            <div class="leaderboard-performance" style="display: flex; flex-direction: column; gap: 4px; min-width: 140px;">
              <div class="leaderboard-progress" style="width: 100%; height: 6px; background: rgba(0,0,0,0.06); border-radius: 3px; overflow: hidden;">
                <span style="width:${clamp(row.percentage, 0, 100)}%; height: 100%; background: #2563eb; border-radius: 3px; display: block;"></span>
              </div>
              <div class="leaderboard-performance-row" style="display: flex; align-items: center; justify-content: space-between;">
                <span class="performance-badge ${badgeInfo.tone}">${badgeInfo.label}</span>
              </div>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="5" class="empty-state"><strong>No students found.</strong><span>Try clearing the search or refreshing the leaderboard.</span></td></tr>`;
  }

  function refreshData() {
    const mode = st.leaderboard.mode;
    st.data.leaderboard[mode] = normalizeLeaderboardRows(st.data.leaderboard[mode] || []);
    renderLeaderboard();
  }

  function populateLeaderboardExamFilter() {
    if (!el.leaderboardExamFilter) return;
    const exams = st.data.exams || [];
    if (!exams.length) {
      el.leaderboardExamFilter.innerHTML = '<option value="">No exams available</option>';
      return;
    }
    el.leaderboardExamFilter.innerHTML = exams.map((e) => `
      <option value="${e.examCode}">${e.title || e.examCode}</option>
    `).join('');
    if (!st.leaderboard.examCode && exams.length) {
      st.leaderboard.examCode = exams[0].examCode;
    }
    el.leaderboardExamFilter.value = st.leaderboard.examCode || '';
  }

  async function fetchLeaderboard() {
    const mode = st.leaderboard.mode || 'global';
    let path = '/leaderboard/global';
    if (mode === 'exam') {
      const examCode = st.leaderboard.examCode;
      if (!examCode) {
        st.data.leaderboard.exam = [];
        renderLeaderboard();
        return;
      }
      path = `/leaderboard/exam/${encodeURIComponent(examCode)}`;
    }
    try {
      const data = await apiRequest(path);
      st.data.leaderboard[mode] = normalizeLeaderboardRows(data);
    } catch (err) {
      console.error(`Failed to fetch ${mode} leaderboard:`, err);
      st.data.leaderboard[mode] = [];
    }
    renderLeaderboard();
  }

  function renderLeaderboard() {
    const baseRows = leaderboardRowsForMode();
    const searched = applySearch(baseRows, el.leaderboardSearch?.value ?? st.leaderboard.q);
    const sorted = applySort(searched, el.leaderboardSort?.value || st.leaderboard.sort);
    st.leaderboard.q = el.leaderboardSearch?.value || '';
    st.leaderboard.sort = el.leaderboardSort?.value || 'rank';
    $$('#leaderboardModeToggle .segmented-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.leaderboardMode === st.leaderboard.mode));
    renderSummary(sorted);
    highlightUser(sorted);
    renderPodium(sorted);
    renderTable(sorted);
  }
  function renderAnalyticsCharts() {
    const rows = getAnalyticsRows();
    const trendFilter = st.analytics.trendFilter || 'this-month';
    const passFilter = st.analytics.passFilter || 'all-exams';
    const mixFilter = st.analytics.mixFilter || 'all-exams';
    if (el.analyticsTrendFilter && el.analyticsTrendFilter.value !== trendFilter) el.analyticsTrendFilter.value = trendFilter;
    if (el.analyticsPassFilter && el.analyticsPassFilter.value !== passFilter) el.analyticsPassFilter.value = passFilter;
    if (el.analyticsMixFilter && el.analyticsMixFilter.value !== mixFilter) el.analyticsMixFilter.value = mixFilter;
    const trendSeries = analyticsTrendSeries(rows, trendFilter);
    const passSeries = analyticsPassSeries(rows, passFilter);
    const mixSeries = analyticsMixSeries(rows, mixFilter);
    const mixLegend = analyticsMixLegendItems(mixSeries);
    const latestAttempt = trendSeries.filtered.length ? trendSeries.filtered.slice().sort((a, b) => new Date(b.submittedAt || b.evaluatedAt || b.updatedAt || b.createdAt || 0).getTime() - new Date(a.submittedAt || a.evaluatedAt || a.updatedAt || a.createdAt || 0).getTime())[0] : null;
    const passTotal = Math.max(passSeries.filtered.length, 1);
    const passRate = clamp((passSeries.values[0] * 100) / passTotal, 0, 100);
    const mixTotal = Math.max(mixSeries.filtered.length, 1);
    const highPct = clamp((mixSeries.buckets.high * 100) / mixTotal, 0, 100);
    drawLine($('performanceTrendChart'), st.data.dash.trend.length ? st.data.dash.trend : trendSeries.values);
    drawLine($('analyticsLineChart'), trendSeries.values, trendSeries.labels);
    drawBars($('analyticsBarChart'), passSeries.values, passSeries.labels);
    drawDonut($('analyticsDonutChart'), mixSeries.parts);
    const mixLegendEl = $('analyticsMixLegend');
    const attemptFoot = $('analyticsAttemptFoot');
    const passFoot = $('analyticsPassFoot');
    const mixFoot = $('analyticsMixFoot');
    const peakIndex = trendSeries.values.length ? trendSeries.values.reduce((best, value, index, arr) => (value > arr[best] ? index : best), 0) : -1;
    const peakKey = trendSeries.keys?.[peakIndex];
    const peakDate = peakKey ? formatDate(`${peakKey}T00:00:00`) : 'May 15, 2026';
    if (attemptFoot) attemptFoot.querySelector('p').innerHTML = `You attempted the most exams on <strong>${peakDate}</strong>`;
    if (passFoot) passFoot.querySelector('p').innerHTML = `<strong>Pass Rate</strong> <span>${pct(passRate)} of students passed</span>`;
    if (mixFoot) mixFoot.querySelector('p').innerHTML = `<strong>${pct(highPct)}</strong> <span>of students scored between 80 - 100</span>`;
    if (mixLegendEl) {
      mixLegendEl.innerHTML = mixLegend.map((item) => `
        <div class="chart-legend-item">
          <span class="chart-legend-copy">
            <span class="chart-legend-dot" style="background:${item.color}"></span>
            <strong>${item.label}</strong>
          </span>
          <span>${item.percent}% (${item.count})</span>
        </div>
      `).join('');
    }
    const updatedEl = $('analyticsLastUpdated');
    if (updatedEl) {
      const latestSource = rows.slice().sort((a, b) => new Date(b.submittedAt || b.evaluatedAt || b.updatedAt || b.createdAt || 0).getTime() - new Date(a.submittedAt || a.evaluatedAt || a.updatedAt || a.createdAt || 0).getTime())[0];
      updatedEl.textContent = latestSource ? formatFullDateTime(latestSource.submittedAt || latestSource.evaluatedAt || latestSource.updatedAt || latestSource.createdAt) : 'May 29, 2026 03:22 PM';
    }
    if (el.chartPlaceholder) el.chartPlaceholder.classList.add('hidden');
  }
  function renderAllTables() { renderDashboardTable(); renderResultsSummary(); renderResultsTable(); renderLeaderboard(); renderCertificateSummary(); renderCertificates(); renderExamCatalog(); renderMyExams(); }
  function setLoadingState() {
    const examSkeleton = () => `
      <article class="exam-loading-card skeleton">
        <div class="loading-top">
          <div class="loading-title">
            <div class="line title skeleton"></div>
            <div class="line sub skeleton"></div>
          </div>
          <div class="line code skeleton"></div>
        </div>
        <div class="loading-grid">
          <div class="loading-box skeleton"></div>
          <div class="loading-box skeleton"></div>
          <div class="loading-box skeleton"></div>
          <div class="loading-box skeleton"></div>
        </div>
        <div class="loading-stack">
          <div class="line sub skeleton"></div>
          <div class="line sub skeleton"></div>
        </div>
        <div class="loading-track skeleton"></div>
        <div class="loading-track skeleton" style="width: 72%;"></div>
        <div class="loading-actions">
          <div class="loading-btn skeleton"></div>
        </div>
      </article>`;

    el.dashStatsGrid.innerHTML = '<div class="card stat-skel skeleton"></div>'.repeat(4);
    el.recentAttemptsBody.innerHTML = '<tr><td colspan="5"><div class="card-skeleton"><div class="line large skeleton"></div><div class="line medium skeleton"></div><div class="line short skeleton"></div></div></td></tr>';
    el.unregisteredGrid.innerHTML = examSkeleton().repeat(3);
    el.upcomingGrid.innerHTML = examSkeleton().repeat(2);
    el.closedGrid.innerHTML = examSkeleton();
    el.registeredGrid.innerHTML = examSkeleton().repeat(3);
    el.resumeMyGrid.innerHTML = examSkeleton();
    el.completedGrid.innerHTML = examSkeleton();
    el.reexamGrid.innerHTML = examSkeleton();
    el.resultsSummaryGrid.innerHTML = '<article class="summary-card skeleton"></article>'.repeat(4);
    el.resultsBody.innerHTML = '<tr><td colspan="10"><div class="card-skeleton"><div class="line large skeleton"></div><div class="line medium skeleton"></div></div></td></tr>';
    el.certificatesSummaryGrid.innerHTML = '<article class="summary-card skeleton"></article>'.repeat(4);
    el.certificatesGrid.innerHTML = '<article class="card loading-panel skeleton"></article>'.repeat(3);
    el.leaderboardSummaryGrid.innerHTML = '<article class="summary-card skeleton"></article>'.repeat(3);
    el.yourRankCard.innerHTML = '<div class="rank-spotlight-skeleton skeleton"></div>';
    el.podiumGrid.innerHTML = '<article class="card loading-panel skeleton podium-skeleton"></article>'.repeat(3);
    el.leaderboardBody.innerHTML = '<tr><td colspan="5"><div class="card-skeleton"><div class="line large skeleton"></div></div></td></tr>';
    el.analyticsCards.innerHTML = '<div class="card stat-skel skeleton"></div>'.repeat(4);
  }
  function drawLine(canvas, data, labels = []) {
    if (!canvas) return;
    const palette = chartPalette();
    const ctx = canvas.getContext('2d');
    const dpr = devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect();
    const w = Math.max(r.width, 280);
    const h = Math.max(r.height, 220);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const pad = { top: 24, right: 20, bottom: 42, left: 30 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const safeData = (data && data.length ? data : [0]).map((value) => Number(value || 0));
    const max = Math.max(...safeData, 1);
    const min = Math.min(...safeData, 0);
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const y = pad.top + (plotH / 3) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
    }
    const points = safeData.map((v, i) => {
      const x = pad.left + (i * plotW) / Math.max(safeData.length - 1, 1);
      const y = pad.top + plotH * (1 - ((v - min) / ((max - min) || 1)));
      return { x, y };
    });
    if (points.length) {
      ctx.beginPath();
      points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 3;
      ctx.stroke();
      const fill = ctx.createLinearGradient(0, pad.top, 0, h - pad.bottom);
      fill.addColorStop(0, palette.lineFillStart);
      fill.addColorStop(1, palette.lineFillEnd);
      ctx.lineTo(points[points.length - 1].x, h - pad.bottom);
      ctx.lineTo(points[0].x, h - pad.bottom);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.fillStyle = palette.line;
      points.forEach((point) => {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (labels.length) {
      ctx.fillStyle = palette.text;
      ctx.font = '500 10px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      labels.forEach((label, index) => {
        if (!label) return;
        const x = pad.left + (index * plotW) / Math.max(labels.length - 1, 1);
        ctx.fillText(label, x, h - pad.bottom + 10);
      });
    }
  }
  function drawBars(canvas, data, labels = []) {
    if (!canvas) return;
    const palette = chartPalette();
    const ctx = canvas.getContext('2d');
    const dpr = devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect();
    const w = Math.max(r.width, 280);
    const h = Math.max(r.height, 220);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const pad = { top: 20, right: 18, bottom: 48, left: 24 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const safeData = (data && data.length ? data : [0]).map((value) => Number(value || 0));
    const gap = 20;
    const bw = (plotW - gap * (safeData.length - 1)) / Math.max(safeData.length, 1);
    const max = Math.max(...safeData, 1);
    safeData.forEach((value, index) => {
      const barH = plotH * (value / max);
      const x = pad.left + index * (bw + gap);
      const y = pad.top + (plotH - barH);
      const gradient = ctx.createLinearGradient(0, y, 0, pad.top + plotH);
      gradient.addColorStop(0, palette.barTop);
      gradient.addColorStop(1, palette.barBottom);
      ctx.fillStyle = gradient;
      ctx.fillRect(x, y, bw, barH);
      ctx.fillStyle = palette.text;
      ctx.font = '700 11px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(value), x + bw / 2, y - 8);
      if (labels[index]) {
        ctx.font = '500 10px Inter, Segoe UI, sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillText(labels[index], x + bw / 2, h - pad.bottom + 10);
      }
    });
  }
  function drawDonut(canvas, parts) { if (!canvas) return; const palette = chartPalette(); const ctx = canvas.getContext('2d'); const dpr = devicePixelRatio || 1; const r = canvas.getBoundingClientRect(); const w = Math.max(r.width, 280), h = Math.max(r.height, 220); canvas.width = w * dpr; canvas.height = h * dpr; ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h); const total = Math.max(parts.reduce((s, p) => s + p.value, 0), 1); let a = -Math.PI / 2; const cx = w / 2, cy = h / 2 + 6, rr = Math.min(w, h) / 4; parts.forEach((p) => { const ang = (p.value / total) * Math.PI * 2; ctx.beginPath(); ctx.arc(cx, cy, rr, a, a + ang); ctx.lineWidth = 22; ctx.strokeStyle = p.color; ctx.stroke(); a += ang; }); ctx.fillStyle = palette.text; ctx.font = '700 16px Inter, Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Score Mix', cx, cy); ctx.font = '500 12px Inter, Segoe UI, sans-serif'; ctx.fillText('Distribution', cx, cy + 18); }
  function refresh() {
    renderNotifications();
    renderSchedule();
    renderProctoringStatus();
    renderHelpSupport();
    if (st.sec === 'dashboard') renderDashboardTable();
    if (st.sec === 'exams') renderExamCatalog();
    if (st.sec === 'my-exams') renderMyExams();
    if (st.sec === 'results') { renderResultsSummary(); renderResultsTable(); }
    if (st.sec === 'certificates') { renderCertificateSummary(); renderCertificates(); }
    if (st.sec === 'leaderboard') renderLeaderboard();
    if (st.sec === 'analytics') {
      renderAnalyticsCards();
      renderAnalyticsCharts();
    }
  }
  function notificationTone(type) {
    return ({ exam: 'warning', result: 'success', certificate: 'neutral', cheating: 'danger', system: 'neutral' }[type] || 'neutral');
  }
  function formatRelativeTime(value) {
    const d = new Date(value);
    const diff = Date.now() - d.getTime();
    if (Number.isNaN(d.getTime())) return '-';
    const mins = Math.max(Math.floor(diff / 60000), 0);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return formatDate(value);
  }
  function notificationType(value) {
    const raw = String(value || 'system').toLowerCase();
    if (raw.includes('cert')) return 'certificate';
    if (raw.includes('result')) return 'result';
    if (raw.includes('exam')) return 'exam';
    if (raw.includes('cheat') || raw.includes('proctor') || raw.includes('warning')) return 'cheating';
    return 'system';
  }
  function normalizeNotification(item = {}) {
    const timestamp = item.timestamp || item.createdAt || item.readAt || Date.now();
    const unread = item.unread !== false && item.read !== true;
    return {
      id: item.id ?? `notif-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      type: notificationType(item.type || item.category),
      title: item.title || item.message || 'Notification',
      message: item.message || item.desc || '',
      unread,
      read: !unread,
      timestamp,
      source: item.source || 'System',
      severity: item.severity || 'info',
      targetUrl: item.targetUrl || '',
      readAt: item.readAt || null
    };
  }
  function mergeNotifications(...groups) {
    const map = new Map();
    groups.flat().filter(Boolean).map(normalizeNotification).forEach((item) => {
      const key = String(item.id);
      const existing = map.get(key);
      map.set(key, existing ? { ...existing, ...item } : item);
    });
    return Array.from(map.values()).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }
  function persistNotifications(list) {
    st.data.notifications = Array.isArray(list) ? list : [];
    save(K.nn, st.data.notifications);
  }
  async function refreshNotifications(silent = false) {
    const cached = loadArray(K.nn, []);
    try {
      const response = await apiRequest('/student/notifications', { method: 'GET', silent: true });
      const remote = Array.isArray(response)
        ? response
        : Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.notifications)
            ? response.notifications
            : [];
      const merged = mergeNotifications(cached, remote);
      persistNotifications(merged);
      renderNotifications();
      return merged;
    } catch (error) {
      if (!silent) {
        console.warn('Student notifications refresh failed, using cached feed.', error);
      }
      persistNotifications(mergeNotifications(cached));
      renderNotifications();
      return st.data.notifications;
    }
  }
  async function refreshNotificationCount() {
    try {
      const response = await apiRequest('/student/notifications/count', { method: 'GET', silent: true });
      const count = Number(response?.count ?? response?.data?.count ?? response ?? 0);
      if (Number.isFinite(count) && count >= 0) {
        if (el.notifCount) el.notifCount.textContent = String(count);
        if (el.notifNavCount) el.notifNavCount.textContent = String(count);
        if (el.notifyDropCount) el.notifyDropCount.textContent = String(count);
        if (el.unreadNotificationCount) el.unreadNotificationCount.textContent = String(count);
      }
    } catch (_) {
      // Count is already reflected by the current feed.
    }
  }
  async function markNotificationRead(id) {
    const item = (st.data.notifications || []).find((n) => String(n.id) === String(id));
    if (!item) return;
    item.unread = false;
    item.read = true;
    item.readAt = new Date().toISOString();
    persistNotifications(st.data.notifications);
    renderNotifications();
    try {
      const response = await apiRequest(`/student/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', silent: true });
      const updated = response?.data || response;
      if (updated && typeof updated === 'object') {
        const merged = mergeNotifications(st.data.notifications.map((n) => String(n.id) === String(id) ? { ...n, ...updated, unread: false } : n));
        persistNotifications(merged);
        renderNotifications();
      }
      await refreshNotificationCount();
    } catch (error) {
      console.warn('Failed to mark student notification as read on the server.', error);
    }
  }
  async function markAllNotificationsRead() {
    const updated = (st.data.notifications || []).map((item) => ({ ...item, unread: false, read: true, readAt: item.readAt || new Date().toISOString() }));
    persistNotifications(updated);
    renderNotifications();
    try {
      await apiRequest('/student/notifications/read-all', { method: 'POST', silent: true });
      await refreshNotificationCount();
    } catch (error) {
      console.warn('Failed to mark all student notifications read on the server.', error);
    }
  }
  async function clearNotifications() {
    persistNotifications([]);
    renderNotifications();
    try {
      await apiRequest('/student/notifications/clear', { method: 'DELETE', silent: true });
      await refreshNotificationCount();
    } catch (error) {
      console.warn('Failed to clear student notifications on the server.', error);
    }
  }
  function pushNotification(payload) {
    const item = normalizeNotification(payload);
    const existing = (st.data.notifications || []).filter((entry) => String(entry.id) !== String(item.id));
    persistNotifications([item, ...existing].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
    renderNotifications();
    refreshNotificationCount().catch(() => { });
    if (item.title) {
      toast(item.title, item.message || 'New notification received.', item.severity === 'success' ? 'success' : item.severity === 'danger' ? 'warn' : 'info');
    }
  }
  function connectNotificationStream() {
    if (!st.currentUserId) return;
    if (window.SockJS && window.Stomp && !window.__studentNotifSocket) {
      try {
        const socket = new window.SockJS('/ws');
        const stomp = window.Stomp.over(socket);
        stomp.debug = null;
        stomp.connect({}, () => {
          window.__studentNotifSocket = { socket, stomp };
          stomp.subscribe(`/topic/student/${st.currentUserId}`, (frame) => {
            try {
              const payload = JSON.parse(frame.body);
              pushNotification(payload);
            } catch (error) {
              console.warn('Failed to parse student notification payload.', error);
            }
          });
        }, (error) => {
          console.warn('Student notification stream unavailable:', error);
        });
      } catch (error) {
        console.warn('Failed to connect student notification stream:', error);
      }
      return;
    }
    // Notification poller disabled by request
  }
  function renderNotifications() {
    const filter = el.notificationTypeFilter?.value || 'all';
    const list = (st.data.notifications || []).slice().sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const visible = filter === 'all' ? list : list.filter((item) => item.type === filter);
    const unreadCount = list.filter((item) => item.unread !== false && item.read !== true).length;
    const topItems = list.slice(0, 3);
    const renderItem = (item, compact = false) => `
      <button class="notification-card ${(item.unread !== false && item.read !== true) ? 'unread' : 'read'} ${notificationTone(item.type)}" type="button" data-notification-id="${item.id}" data-target-url="${escapeHtml(item.targetUrl || '')}">
        <span class="notification-dot ${item.type}"></span>
        <span class="notification-content">
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.message)}</span>
          <small>${formatRelativeTime(item.timestamp)}</small>
        </span>
        ${compact ? svg('chevron') : '<span class="notification-pill">Open</span>'}
      </button>`;
    el.notifCount.textContent = String(unreadCount);
    if (el.notifNavCount) el.notifNavCount.textContent = String(unreadCount);
    if (el.notifyDropCount) el.notifyDropCount.textContent = String(unreadCount);
    if (el.unreadNotificationCount) el.unreadNotificationCount.textContent = String(unreadCount);
    if (el.notifyList) {
      el.notifyList.innerHTML = topItems.length ? topItems.map((item) => renderItem(item, true)).join('') : '<div class="empty-state-lite"><strong>No notifications</strong><p>You are fully caught up.</p></div>';
      $$('.notification-card', el.notifyList).forEach((btn) => btn.addEventListener('click', () => {
        const target = btn.dataset.targetUrl || '';
        markNotificationRead(btn.dataset.notificationId);
        toast('Notification opened', btn.querySelector('strong')?.textContent || 'Notification', 'info');
        if (target) {
          setTimeout(() => { openNotificationTarget(target); }, 150);
        }
        el.notifyDrop.classList.remove('open');
      }));
    }
    if (el.notificationStream) {
      el.notificationStream.innerHTML = visible.length ? visible.map((item) => renderItem(item, false)).join('') : '<div class="empty-state-lite"><strong>No notifications</strong><p>Try a different filter or wait for new updates.</p></div>';
      $$('.notification-card', el.notificationStream).forEach((btn) => btn.addEventListener('click', () => {
        const target = btn.dataset.targetUrl || '';
        markNotificationRead(btn.dataset.notificationId);
        toast('Notification marked read', btn.querySelector('strong')?.textContent || 'Notification', 'success');
        if (target) {
          setTimeout(() => { openNotificationTarget(target); }, 150);
        }
      }));
    }
  }
  function renderSchedule() {
    if (!el.scheduleList || !el.scheduleTimeline) return;
    const filter = el.scheduleDateFilter?.value || 'all';
    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const allItems = st.data.exams.map((exam) => ({ exam, state: examRuntimeState(exam) }));

    // Stats Calculations
    const todayCount = allItems.filter(({ state }) => state.startAt.toDateString() === now.toDateString()).length;
    const liveCount = allItems.filter(({ state }) => state.live).length;
    const upcomingItems = allItems.filter(({ state }) => state.upcoming && !state.live);
    const upcomingCount = upcomingItems.length;
    const totalCount = st.data.exams.length;

    // Update KPI UI
    if (el.kpiTodayCount) el.kpiTodayCount.textContent = todayCount;
    if (el.kpiTodayDesc) el.kpiTodayDesc.textContent = todayCount === 1 ? '1 exam scheduled today' : todayCount > 0 ? `${todayCount} exams scheduled today` : 'No exams scheduled today';

    if (el.kpiUpcomingCount) el.kpiUpcomingCount.textContent = upcomingCount;
    if (el.kpiUpcomingDesc) {
      if (upcomingCount > 0) {
        // Find nearest upcoming
        const sortedUpcoming = upcomingItems.sort((a, b) => a.state.startAt - b.state.startAt);
        const nearest = sortedUpcoming[0].state;
        const diffMs = nearest.startAt - now;
        const diffMins = Math.ceil(diffMs / 60000);
        if (diffMins < 60) {
          el.kpiUpcomingDesc.textContent = `Next exam in ${diffMins} mins`;
        } else {
          const diffHrs = Math.floor(diffMins / 60);
          if (diffHrs < 24) {
            el.kpiUpcomingDesc.textContent = `Next exam in ${diffHrs} ${diffHrs === 1 ? 'hour' : 'hours'}`;
          } else {
            const diffDays = Math.floor(diffHrs / 24);
            el.kpiUpcomingDesc.textContent = `Next exam in ${diffDays} ${diffDays === 1 ? 'day' : 'days'}`;
          }
        }
      } else {
        el.kpiUpcomingDesc.textContent = 'No upcoming exams';
      }
    }

    if (el.kpiLiveCount) el.kpiLiveCount.textContent = liveCount;
    if (el.kpiLiveDesc) el.kpiLiveDesc.textContent = liveCount === 1 ? '1 exam in progress' : liveCount > 0 ? `${liveCount} exams in progress` : 'No exams in progress';

    if (el.kpiTotalCount) el.kpiTotalCount.textContent = totalCount;
    if (el.kpiTotalDesc) el.kpiTotalDesc.textContent = 'Across all subjects';

    if (el.scheduleTodayBadge) {
      el.scheduleTodayBadge.textContent = todayCount === 1 ? '1 Exam Today' : `${todayCount} Exams Today`;
    }

    // Filtered items for display
    const items = allItems
      .filter(({ state }) => state.upcoming || state.live)
      .filter(({ state }) => {
        const start = state.startAt;
        if (filter === 'today') return start.toDateString() === now.toDateString();
        if (filter === 'week') return state.live || (start >= now && start <= soon);
        return true;
      })
      .sort((a, b) => a.state.startAt - b.state.startAt);

    const scheduleRow = ({ exam, state }) => {
      const live = state.live;
      return `
        <article class="schedule-card ${live ? 'live' : 'upcoming'} ${state.startAt.toDateString() === now.toDateString() ? 'today' : ''}">
          <div class="schedule-card-top">
            <div>
              <strong>${escapeHtml(exam.title)}</strong>
              <span>${escapeHtml(exam.examCode)} - ${escapeHtml(exam.subject)}</span>
            </div>
            <span class="tag ${live ? 'success' : 'neutral'}">${live ? 'LIVE' : 'UPCOMING'}</span>
          </div>
          <div class="schedule-meta">
            <span>${formatFullDateTime(state.startAt)}</span>
            <span>${formatFullDateTime(state.endAt)}</span>
            ${exam.location ? `<span>${escapeHtml(exam.location)}</span>` : '<span>Virtual room</span>'}
          </div>
          <div class="schedule-foot">
            <span class="schedule-countdown">${live ? (() => { const remaining = calculateTimeRemaining(exam); return remaining.minutes > 0 ? `Ends in ${remaining.minutes} min` : `Ends in ${remaining.seconds}s`; })() : `Starts in ${state.minutesUntil} min`}</span>
          </div>
        </article>`;
    };

    const timelineRow = ({ exam, state }, index) => {
      const formattedTime = new Date(state.startAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      return `
        <div class="timeline-row-item ${state.live ? 'live' : 'upcoming'}">
          <div class="timeline-col-left">
            <span class="timeline-dot"></span>
            <span class="timeline-time">${formattedTime}</span>
          </div>
          <div class="timeline-content-card">
            <div class="timeline-exam-info">
              <strong class="timeline-exam-title">${escapeHtml(exam.title)}</strong>
              <div class="timeline-exam-meta">
                <span class="timeline-exam-code">${escapeHtml(exam.examCode)}</span>
                <span class="tag ${state.live ? 'success' : 'info'}">${state.live ? 'LIVE' : 'UPCOMING'}</span>
              </div>
            </div>
            <div class="timeline-action-area">
              <span class="timeline-index-label">#${String(index + 1).padStart(2, '0')}</span>
              <span class="timeline-arrow-btn">${ico.chevron ? `<span class="svg-icon" data-icon="chevron"></span>` : '&gt;'}</span>
            </div>
          </div>
        </div>`;
    };

    // Render Today list on the left
    const todayItems = items.filter(({ state }) => state.startAt.toDateString() === now.toDateString());
    if (todayItems.length) {
      el.scheduleList.innerHTML = todayItems.map(scheduleRow).join('');
    } else {
      // Render beautiful empty state matching the illustration in mock
      el.scheduleList.innerHTML = `
        <div class="schedule-empty-state">
          <div class="empty-state-illustration">
            <svg viewBox="0 0 200 200" width="160" height="160" fill="none">
              <!-- Background Glow/Shadow -->
              <ellipse cx="100" cy="145" rx="70" ry="15" fill="rgba(124, 58, 237, 0.05)" />
              <ellipse cx="100" cy="145" rx="40" ry="8" fill="rgba(124, 58, 237, 0.08)" />
              
              <!-- Calendar Base -->
              <rect x="55" y="60" width="90" height="90" rx="16" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="3" />
              <path d="M55 85h90" stroke="#E2E8F0" stroke-width="3" />
              
              <!-- Calendar Binder Rings -->
              <rect x="68" y="48" width="8" height="20" rx="4" fill="#6366F1" />
              <rect x="96" y="48" width="8" height="20" rx="4" fill="#6366F1" />
              <rect x="124" y="48" width="8" height="20" rx="4" fill="#6366F1" />
              
              <!-- Checkmark Circle -->
              <circle cx="115" cy="125" r="22" fill="#4F46E5" />
              <path d="M107 125l5 5 10-10" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
              
              <!-- Calendar Grid Accents -->
              <rect x="68" y="100" width="12" height="8" rx="2" fill="#E2E8F0" />
              <rect x="88" y="100" width="12" height="8" rx="2" fill="#E2E8F0" />
              <rect x="68" y="116" width="12" height="8" rx="2" fill="#E2E8F0" />
              <rect x="88" y="116" width="12" height="8" rx="2" fill="#E2E8F0" />
            </svg>
          </div>
          <h3 class="empty-state-title">No Exams Scheduled Today</h3>
          <p class="empty-state-subtitle">Enjoy your day and keep learning!</p>
        </div>`;
    }

    // Render Timeline on the right
    el.scheduleTimeline.innerHTML = items.length ? items.map(timelineRow).join('') : `
      <div class="timeline-empty-state">
        <strong class="empty-state-title">No Timeline Data</strong>
        <p class="empty-state-subtitle">There are no live or upcoming exam windows right now.</p>
      </div>`;

    // Hydrate icons in the newly added content
    hydrateIcons(el.scheduleList);
    hydrateIcons(el.scheduleTimeline);
  }
  function updateStatusIndicators() {
    const status = st.data.proctoring || {};
    if (!el.proctoringStatusGrid || !el.proctoringSummaryPanel) return;

    // Status items: Camera, Microphone, Fullscreen, Face Detection
    const items = [
      ['Camera', status.cameraEnabled ?? true, 'camera', 'Live video feed detected', 'No camera feed detected'],
      ['Microphone', status.micEnabled ?? true, 'brain', 'Audio input detected', 'No microphone feed detected'],
      ['Fullscreen', status.fullscreenActive ?? true, 'lock', 'Fullscreen mode enabled', 'Fullscreen mode disabled'],
      ['Face Detection', status.faceDetected ?? true, 'face-scan', 'Face verified successfully', 'No face detected']
    ];

    el.proctoringStatusGrid.innerHTML = items.map(([label, on, icon, onDesc, offDesc]) => `
      <div class="proctoring-status-tile ${on ? 'active' : 'inactive'}">
        <div class="proctoring-status-tile-header">
          <div class="proctoring-tile-icon-circle ${on ? 'active' : 'inactive'}">
            <span class="svg-icon" data-icon="${icon}"></span>
          </div>
          <span class="proctoring-indicator-dot ${on ? 'active' : 'inactive'}"></span>
        </div>
        <div class="proctoring-tile-info">
          <span class="proctoring-tile-label">${label}</span>
          <span class="proctoring-tile-state ${on ? 'active' : 'inactive'}">${on ? 'Active' : 'Inactive'}</span>
          <span class="proctoring-tile-desc">${on ? onDesc : offDesc}</span>
        </div>
      </div>
    `).join('');

    // Bottom health status banner
    if (el.proctoringStatusBanner) {
      el.proctoringStatusBanner.innerHTML = `
        <div class="proctoring-health-banner">
          <div class="proctoring-health-icon">
            <span class="svg-icon" data-icon="shield"></span>
          </div>
          <div class="proctoring-health-text">
            <strong>All monitoring systems are active and functioning properly.</strong>
            <p>You are being monitored to ensure exam integrity.</p>
          </div>
        </div>`;
    }

    // Right Column: Summary stats cards and Proctoring Enabled Banner
    el.proctoringSummaryPanel.innerHTML = `
      <div class="proctoring-summary-cards-grid">
        <div class="proctoring-summary-card summary-card-blue">
          <div class="summary-card-header">
            <div class="summary-card-icon-circle bg-circle-blue">
              <span class="svg-icon" data-icon="shield"></span>
            </div>
            <div class="summary-card-labels">
              <span class="summary-card-kicker">AI MONITORING</span>
              <strong class="summary-card-val">${status.aiMonitoringActive ? 'Enabled' : 'Disabled'}</strong>
            </div>
          </div>
          <div class="summary-card-status">
            <span class="summary-status-check text-green">✓ Active</span>
          </div>
        </div>

        <div class="proctoring-summary-card summary-card-orange">
          <div class="summary-card-header">
            <div class="summary-card-icon-circle bg-circle-orange">
              <span class="svg-icon" data-icon="flag"></span>
            </div>
            <div class="summary-card-labels">
              <span class="summary-card-kicker">VIOLATIONS</span>
              <strong class="summary-card-val">${status.violationsCount || 0}</strong>
            </div>
          </div>
          <div class="summary-card-status">
            <span class="summary-status-check text-green">✓ No issues detected</span>
          </div>
        </div>

        <div class="proctoring-summary-card summary-card-blue-scan">
          <div class="summary-card-header">
            <div class="summary-card-icon-circle bg-circle-blue-scan">
              <span class="svg-icon" data-icon="face-scan"></span>
            </div>
            <div class="summary-card-labels">
              <span class="summary-card-kicker">FACE MATCH</span>
              <strong class="summary-card-val">${status.faceDetected ? 'Verified' : 'Pending'}</strong>
            </div>
          </div>
          <div class="summary-card-status">
            <span class="summary-status-check text-green">✓ Match: 98.7%</span>
          </div>
        </div>

        <div class="proctoring-summary-card summary-card-purple">
          <div class="summary-card-header">
            <div class="summary-card-icon-circle bg-circle-purple">
              <span class="svg-icon" data-icon="lock"></span>
            </div>
            <div class="summary-card-labels">
              <span class="summary-card-kicker">SESSION</span>
              <strong class="summary-card-val">Secure</strong>
            </div>
          </div>
          <div class="summary-card-status">
            <span class="summary-status-check text-green">✓ Encrypted</span>
          </div>
        </div>
      </div>

      <div class="proctoring-enabled-banner">
        <div class="enabled-banner-left">
          <div class="enabled-banner-icon-circle">
            <span class="svg-icon" data-icon="shield"></span>
          </div>
          <div class="enabled-banner-info">
            <strong>Proctoring Enabled</strong>
            <p>Identity and environment controls are monitored continuously.</p>
          </div>
        </div>
        <div class="enabled-banner-illustration">
          <svg viewBox="0 0 100 80" width="60" height="50" fill="none">
            <!-- Mock Monitor illustration -->
            <rect x="10" y="10" width="80" height="50" rx="6" fill="#F8FAFC" stroke="#10B981" stroke-width="2" />
            <rect x="15" y="15" width="70" height="40" rx="3" fill="#E2E8F0" />
            <line x1="35" y1="65" x2="65" y2="65" stroke="#10B981" stroke-width="3" stroke-linecap="round" />
            <path d="M45 60h10" stroke="#10B981" stroke-width="3" />
            
            <!-- Shield with check on screen -->
            <circle cx="50" cy="35" r="12" fill="#10B981" />
            <path d="m46 35 3 3 5-5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
      </div>
    `;

    // Hydrate all new SVGs
    hydrateIcons(el.proctoringStatusGrid);
    if (el.proctoringStatusBanner) hydrateIcons(el.proctoringStatusBanner);
    hydrateIcons(el.proctoringSummaryPanel);
  }
  function renderProctoringStatus() {
    updateStatusIndicators();
  }
  function toggleAccordion(btn) {
    const item = btn.closest('.faq-item');
    if (!item) return;
    const open = item.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  }
  function renderHelpSupport() {
    if (el.faqAccordion) {
      const query = (el.faqSearch?.value || '').toLowerCase().trim();
      const filtered = st.data.supportFaq.filter(item =>
        (item.question || '').toLowerCase().includes(query) ||
        (item.answer || '').toLowerCase().includes(query)
      );

      if (filtered.length) {
        el.faqAccordion.innerHTML = filtered.map((item, idx) => `
          <article class="faq-item ${idx === 0 ? 'open' : ''}">
            <button class="faq-question" type="button" aria-expanded="${idx === 0 ? 'true' : 'false'}">
              <span class="faq-index-circle">${idx + 1}</span>
              <span class="faq-question-text">${escapeHtml(item.question)}</span>
              <span class="faq-chevron-icon">${svg('chevron')}</span>
            </button>
            <div class="faq-answer-container">
              <div class="faq-answer">${escapeHtml(item.answer)}</div>
            </div>
          </article>
        `).join('');
        $$('.faq-question', el.faqAccordion).forEach((btn) => btn.addEventListener('click', () => toggleAccordion(btn)));
      } else {
        el.faqAccordion.innerHTML = '<div class="empty-state-lite"><p>No matching FAQs found.</p></div>';
      }
    }
    const activeTab = $$('.support-tabs-grid .support-tab-card', document).find((btn) => btn.classList.contains('active'))?.dataset.supportTab || 'faq';
    $$('.support-tabs-grid .support-tab-card').forEach((btn) => btn.classList.toggle('active', btn.dataset.supportTab === activeTab));
    $$('.support-panel', document).forEach((panel) => panel.classList.toggle('active', panel.dataset.supportPanel === activeTab));
  }
  function setSupportTab(tab) {
    $$('.support-tabs-grid .support-tab-card').forEach((btn) => btn.classList.toggle('active', btn.dataset.supportTab === tab));
    $$('.support-panel', document).forEach((panel) => panel.classList.toggle('active', panel.dataset.supportPanel === tab));
    if (tab === 'tickets') {
      renderMyTickets();
    }
  }
  function certificatePreviewMarkup(c) {
    const issued = formatDate(c.issuedAt);
    const gradeDisplay = `${c.grade || 'A'} (${fmtScore(c.score)}%)`;
    return `
      <div class="cert-preview-doc">

        <!-- Bottom-left navy corner decoration -->
        <div class="cert-corner-decor">
          <svg viewBox="0 0 260 260" fill="none" xmlns="http://www.w3.org/2000/svg" width="260" height="260">
            <defs>
              <linearGradient id="navyGrad" x1="0" y1="260" x2="260" y2="0">
                <stop offset="0%" stop-color="#1a1a4e"/>
                <stop offset="100%" stop-color="#3b3db5"/>
              </linearGradient>
            </defs>
            <path d="M0 260 L0 80 Q0 10 60 10 L180 0 Q220 0 240 30 L260 80 Q260 180 180 230 Z" fill="url(#navyGrad)" opacity="0.92"/>
            <!-- wave lines -->
            <path d="M20 200 Q80 160 140 190 T260 160" stroke="rgba(255,255,255,0.12)" stroke-width="1.5" fill="none"/>
            <path d="M10 230 Q70 190 130 215 T260 195" stroke="rgba(255,255,255,0.08)" stroke-width="1.5" fill="none"/>
            <path d="M0 250 Q50 220 110 240 T240 225" stroke="rgba(255,255,255,0.06)" stroke-width="1.5" fill="none"/>
          </svg>
        </div>

        <!-- TOP BAR: Logo left, Cert ID right -->
        <div class="cert-topbar">
          <div class="cert-brand">
            <div class="cert-brand-icon">
              <svg width="28" height="28" viewBox="0 0 48 48" fill="none" stroke="#3b3db5" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M24 4 L44 14 V24 C44 35 34 43 24 46 C14 43 4 35 4 24 V14 Z"/>
                <path d="M17 25 L22 30 L31 20"/>
              </svg>
            </div>
            <div>
              <div class="cert-brand-name">SEM</div>
              <div class="cert-brand-sub">SMART EXAM MONITOR</div>
            </div>
          </div>
          <div class="cert-id-block">
            <div class="cert-id-label">CERTIFICATE ID</div>
            <div class="cert-id-value">${escapeHtml(c.certificateId)}</div>
          </div>
        </div>

        <!-- DIVIDER -->
        <div class="cert-top-divider"></div>

        <!-- MAIN TITLE -->
        <div class="cert-title-block">
          <div class="cert-heading">C E R T I F I C A T E</div>
          <div class="cert-subheading">
            <span class="cert-subheading-line"></span>
            <span class="cert-subheading-text">OF EXAM COMPLETION</span>
            <span class="cert-subheading-line"></span>
          </div>
        </div>

        <!-- RECIPIENT -->
        <div class="cert-body">
          <p class="cert-certify-text">THIS IS TO CERTIFY THAT</p>
          <h2 class="cert-student-name">${escapeHtml(c.studentName || 'Student Name')}</h2>
          <div class="cert-name-underline"></div>

          <p class="cert-completed-text">has successfully completed the examination</p>
          <p class="cert-subject-title">${escapeHtml(c.examTitle || c.examCode || 'Online Examination')}</p>

          <div class="cert-meta-row">
            <div class="cert-meta-item">
              <div class="cert-meta-label">CONDUCTED ON</div>
              <div class="cert-meta-value">${escapeHtml(issued)}</div>
            </div>
            <div class="cert-meta-divider"></div>
            <div class="cert-meta-item">
              <div class="cert-meta-label">GRADE</div>
              <div class="cert-meta-value">${escapeHtml(gradeDisplay)}</div>
            </div>
          </div>
        </div>

        <!-- FOOTER: Seal + Signature -->
        <div class="cert-footer">
          <div class="cert-footer-seal">
            <div class="cert-seal-icon">
              <svg width="54" height="54" viewBox="0 0 60 60" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M30 3 L36 10 L45 8 L45 17 L54 22 L50 30 L54 38 L45 43 L45 52 L36 50 L30 57 L24 50 L15 52 L15 43 L6 38 L10 30 L6 22 L15 17 L15 8 L24 10 Z" stroke="#3b3db5" stroke-width="1.8" fill="none"/>
                <circle cx="30" cy="30" r="10" stroke="#3b3db5" stroke-width="1.5" fill="none"/>
                <path d="M25 30 L29 34 L36 26" stroke="#3b3db5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
              </svg>
            </div>
            <div class="cert-seal-text">EXCELLENCE IN LEARNING</div>
          </div>

          <div class="cert-footer-sig">
            <div class="cert-sig-lines">
              <svg width="110" height="42" viewBox="0 0 110 42" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8 28 Q18 10 28 22 Q36 30 46 14 Q52 6 62 18 Q70 26 80 16 Q90 8 100 20" stroke="#1a1a4e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
                <line x1="8" y1="38" x2="102" y2="38" stroke="#1a1a4e" stroke-width="1.2" opacity="0.4"/>
              </svg>
            </div>
            <div class="cert-sig-label">AUTHORIZED SIGNATURE</div>
          </div>
        </div>

      </div>`;
  }
  function validateSupportForm(form) {
    const data = new FormData(form);
    const required = Array.from(form.querySelectorAll('[required]'));
    let valid = true;
    required.forEach((field) => {
      const value = String(data.get(field.name) || '').trim();
      const error = form.querySelector(`[data-error-for="${field.name}"]`);
      if (!value) {
        valid = false;
        if (error) {
          error.textContent = 'This field is required.';
          error.style.display = 'block';
        }
      } else if (error) {
        error.textContent = '';
        error.style.display = 'none';
      }
    });
    return valid;
  }
  function loadTickets() {
    const stored = localStorage.getItem('sem_support_tickets');
    if (stored) {
      return JSON.parse(stored);
    }
    // Default high-fidelity demo tickets
    const demo = [
      {
        id: 'TK-1002',
        subject: 'Exam session disconnected abruptly',
        category: 'technical',
        priority: 'high',
        status: 'Resolved',
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(), // 2 days ago
        messages: [
          { sender: 'student', name: 'Koram Yashwanth Reddy', message: 'My exam ended suddenly while answering question 14. Can I resume it?', time: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString() },
          { sender: 'admin', name: 'System Administrator', message: 'Hello Koram, we checked your logs and found a temporary network dropout. We have reset your attempt status so you can resume directly from question 14. Let us know if you face further issues.', time: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 47 * 60 * 1000).toISOString() },
          { sender: 'student', name: 'Koram Yashwanth Reddy', message: 'Thank you, it worked perfectly! I was able to complete the exam.', time: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000).toISOString() }
        ]
      },
      {
        id: 'TK-1049',
        subject: 'Certificate grade correction request',
        category: 'certificate',
        priority: 'medium',
        status: 'In Progress',
        createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(), // 4 hours ago
        messages: [
          { sender: 'student', name: 'Koram Yashwanth Reddy', message: 'My certificate lists my grade as A instead of A+. Can you verify it?', time: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString() },
          { sender: 'admin', name: 'Support Agent', message: 'We are currently reviewing your score card and will update your certificate details shortly.', time: new Date(Date.now() - 2.5 * 60 * 60 * 1000).toISOString() }
        ]
      }
    ];
    localStorage.setItem('sem_support_tickets', JSON.stringify(demo));
    return demo;
  }

  function renderMyTickets() {
    const ticketsList = $('ticketsList');
    const countBadge = $('ticketsCountBadge');
    if (!ticketsList) return;
    
    const tickets = loadTickets();
    if (countBadge) {
      countBadge.textContent = `${tickets.length} Tickets`;
    }
    
    if (tickets.length === 0) {
      ticketsList.innerHTML = `
        <div class="tickets-empty" style="text-align: center; padding: 48px 24px; color: var(--text-tertiary);">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="margin-bottom: 12px; opacity: 0.5;">
            <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
            <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
          </svg>
          <h4 style="margin: 0 0 4px 0; font-size: 15px; color: var(--text-primary);">No Support Tickets Yet</h4>
          <p style="margin: 0; font-size: 13px;">Any queries you submit will be displayed here.</p>
        </div>
      `;
      return;
    }
    
    ticketsList.innerHTML = tickets.map((t) => {
      let statusClass = 'info';
      if (t.status === 'Resolved') statusClass = 'success';
      if (t.status === 'In Progress') statusClass = 'warning';
      
      const lastMessage = t.messages[t.messages.length - 1];
      const dateStr = formatDate(t.createdAt);
      
      return `
        <div class="ticket-card-row" data-ticket-id="${t.id}">
          <div class="ticket-info-block">
            <div class="ticket-meta-row">
              <span class="ticket-id-tag">${t.id}</span>
              <span class="tag ${statusClass} ticket-status-tag">${t.status}</span>
              <span class="ticket-category-tag">${t.category.toUpperCase()}</span>
            </div>
            <h4 class="ticket-subject-title">${escapeHtml(t.subject)}</h4>
            <p class="ticket-latest-message">${escapeHtml(lastMessage.message)}</p>
          </div>
          <div class="ticket-action-block">
            <span class="ticket-time-stamp">${dateStr}</span>
            <button class="btn ghost small view-ticket-btn" data-action="view-ticket" data-code="${t.id}" type="button">
              View Details
            </button>
          </div>
        </div>
      `;
    }).join('');
    
    // Add click event listeners directly inside list elements
    $$('[data-action="view-ticket"]', ticketsList).forEach(btn => {
      btn.addEventListener('click', (e) => {
         e.stopPropagation();
         openTicketDetailModal(btn.dataset.code);
      });
    });
    
    // Also make the whole row clickable
    $$('.ticket-card-row', ticketsList).forEach(row => {
      row.addEventListener('click', () => {
         openTicketDetailModal(row.dataset.ticketId);
      });
    });
  }

  function openTicketDetailModal(ticketId) {
    const tickets = loadTickets();
    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;
    renderTicketDetailModal(ticket);
  }

  function renderTicketDetailModal(ticket) {
    const isResolved = ticket.status === 'Resolved';
    const dateStr = formatDate(ticket.createdAt);
    
    let statusBadge = `<span class="tag info">${ticket.status}</span>`;
    if (ticket.status === 'Resolved') statusBadge = `<span class="tag success">${ticket.status}</span>`;
    if (ticket.status === 'In Progress') statusBadge = `<span class="tag warning">${ticket.status}</span>`;
    
    const messageThreadHtml = ticket.messages.map(m => {
      const isStudent = m.sender === 'student';
      const senderName = isStudent ? 'You' : m.name;
      const msgTime = new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      
      return `
        <div class="ticket-chat-message ${isStudent ? 'student' : 'admin'}">
          <div class="chat-msg-header">
            <strong>${senderName}</strong>
            <small>${msgTime}</small>
          </div>
          <div class="chat-msg-bubble">
            <p>${escapeHtml(m.message)}</p>
          </div>
        </div>
      `;
    }).join('');
    
    const modalBody = `
      <div class="ticket-modal-detail-wrapper">
        <div class="ticket-modal-meta">
          <div class="meta-item"><strong>Ticket ID:</strong> <span>${ticket.id}</span></div>
          <div class="meta-item"><strong>Status:</strong> ${statusBadge}</div>
          <div class="meta-item"><strong>Category:</strong> <span>${ticket.category.toUpperCase()}</span></div>
          <div class="meta-item"><strong>Created:</strong> <span>${dateStr}</span></div>
        </div>
        
        <div class="ticket-chat-thread-container" id="ticketChatThread">
          ${messageThreadHtml}
        </div>
        
        ${isResolved 
          ? `<div class="ticket-resolved-notice">This ticket has been resolved. If you still have questions, please submit a new ticket.</div>`
          : `
            <form class="ticket-chat-reply-form" id="ticketReplyForm">
              <input type="text" placeholder="Type your message here..." required id="ticketReplyInput" class="form-field-input" autocomplete="off">
              <button class="btn primary small" type="submit">
                Send
              </button>
            </form>
          `
        }
      </div>
    `;
    
    modal({
      kicker: 'Support Ticket',
      title: ticket.subject,
      body: modalBody,
      foot: `<button class="btn ghost" data-close-modal type="button">Close</button>`
    });
    
    // Scroll to bottom of chat thread
    const chatThread = $('ticketChatThread');
    if (chatThread) {
      chatThread.scrollTop = chatThread.scrollHeight;
    }
    
    // Handle reply submit
    const replyForm = $('ticketReplyForm');
    if (replyForm) {
      replyForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const replyInput = $('ticketReplyInput');
        const replyText = replyInput.value.trim();
        if (!replyText) return;
        
        const tickets = loadTickets();
        const currentTicket = tickets.find(t => t.id === ticket.id);
        if (currentTicket) {
          currentTicket.messages.push({
            sender: 'student',
            name: st.profile.fullName || 'Koram Yashwanth Reddy',
            message: replyText,
            time: new Date().toISOString()
          });
          
          if (currentTicket.status === 'Open') {
            currentTicket.status = 'In Progress';
          }
          
          localStorage.setItem('sem_support_tickets', JSON.stringify(tickets));
          
          renderTicketDetailModal(currentTicket);
          renderMyTickets();
          
          simulateAdminReply(currentTicket.id, replyText);
        }
      });
    }
  }

  function simulateAdminReply(ticketId, replyText) {
    setTimeout(() => {
      const tickets = loadTickets();
      const currentTicket = tickets.find(t => t.id === ticketId);
      if (!currentTicket || currentTicket.status === 'Resolved') return;
      
      currentTicket.messages.push({
        sender: 'admin',
        name: 'Support Agent',
        message: `We have received your update regarding: "${replyText}". A support agent is investigating and will update this ticket shortly.`,
        time: new Date().toISOString()
      });
      
      localStorage.setItem('sem_support_tickets', JSON.stringify(tickets));
      
      const openKicker = $('detailModalKicker');
      const openTitle = $('detailModalTitle');
      if (openKicker && openKicker.textContent === 'Support Ticket' && openTitle && openTitle.textContent === currentTicket.subject) {
        renderTicketDetailModal(currentTicket);
      }
      renderMyTickets();
    }, 1800);
  }

  function submitSupportForm(form, label) {
    if (!validateSupportForm(form)) {
      toast('Validation required', 'Please complete all required fields before submitting.', 'warn');
      return;
    }
    
    const formData = new FormData(form);
    const subject = formData.get('subject') || 'No Subject';
    const category = formData.get('issueType') || (label === 'Issue report' ? 'technical' : 'general');
    const description = formData.get('description') || '';
    const priority = formData.get('priority') || 'medium';
    
    const tickets = loadTickets();
    const newTicket = {
      id: `TK-${Math.floor(1000 + Math.random() * 9000)}`,
      subject: subject,
      category: category,
      priority: priority,
      status: 'Open',
      createdAt: new Date().toISOString(),
      messages: [
        { sender: 'student', name: st.profile.fullName || 'Koram Yashwanth Reddy', message: description, time: new Date().toISOString() }
      ]
    };
    
    tickets.unshift(newTicket);
    localStorage.setItem('sem_support_tickets', JSON.stringify(tickets));
    
    form.reset();
    toast(`${label} submitted`, 'Your request has been logged successfully. Track it under My Tickets.', 'success');
    setSupportTab('tickets');
  }

  function openRaiseTicketModal(defaultType = 'support') {
    const isSupport = defaultType === 'support';
    
    const bodyHtml = `
      <form id="modalRaiseTicketForm" class="support-form proctoring-style-form" style="display: flex; flex-direction: column; gap: 16px; width: 100%;">
        <div class="form-row-two-col" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
          <div class="form-field-card" style="display: flex; flex-direction: column; gap: 4px;">
            <label class="form-field-label" style="font-size: 10px; font-weight: 800; color: var(--text-tertiary);">SUBJECT</label>
            <input name="subject" type="text" placeholder="Short summary" required class="form-field-input" style="width: 100%; height: 40px; border-radius: 8px; border: 1px solid var(--border-subtle); padding: 0 12px; background: var(--bg-card); color: var(--text-primary); font-size: 13px;">
          </div>
          <div class="form-field-card" style="display: flex; flex-direction: column; gap: 4px;">
            <label class="form-field-label" style="font-size: 10px; font-weight: 800; color: var(--text-tertiary);">TICKET TYPE</label>
            <select name="issueType" class="form-field-select" required style="width: 100%; height: 40px; border-radius: 8px; border: 1px solid var(--border-subtle); padding: 0 12px; background: var(--bg-card); color: var(--text-primary); cursor: pointer; font-size: 13px;">
              <option value="technical" ${isSupport ? '' : 'selected'}>Technical Issue</option>
              <option value="exam" ${isSupport ? 'selected' : ''}>Exam Query</option>
              <option value="account">Account Access</option>
              <option value="certificate">Certificate Correction</option>
              <option value="general">General Support</option>
            </select>
          </div>
        </div>

        <div class="form-row-two-col" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
          <div class="form-field-card" style="display: flex; flex-direction: column; gap: 4px;">
            <label class="form-field-label" style="font-size: 10px; font-weight: 800; color: var(--text-tertiary);">PRIORITY</label>
            <select name="priority" class="form-field-select" required style="width: 100%; height: 40px; border-radius: 8px; border: 1px solid var(--border-subtle); padding: 0 12px; background: var(--bg-card); color: var(--text-primary); cursor: pointer; font-size: 13px;">
              <option value="low">Low</option>
              <option value="medium" selected>Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div class="form-field-card" style="display: flex; flex-direction: column; gap: 4px;">
            <label class="form-field-label" style="font-size: 10px; font-weight: 800; color: var(--text-tertiary);">ATTACHMENT (OPTIONAL)</label>
            <input name="attachment" type="file" class="form-field-file" style="font-size: 12px; margin-top: 6px; width: 100%; color: var(--text-secondary);">
          </div>
        </div>

        <div class="form-field-card full-width" style="display: flex; flex-direction: column; gap: 4px;">
          <label class="form-field-label" style="font-size: 10px; font-weight: 800; color: var(--text-tertiary);">DESCRIPTION</label>
          <textarea name="description" rows="4" placeholder="Explain your query in detail..." required class="form-field-textarea" style="width: 100%; border-radius: 8px; border: 1px solid var(--border-subtle); padding: 10px 12px; background: var(--bg-card); color: var(--text-primary); font-family: inherit; font-size: 13.5px; resize: none;"></textarea>
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 8px;">
          <button class="btn ghost" data-close-modal type="button">Cancel</button>
          <button class="btn primary" type="submit">Submit Ticket</button>
        </div>
      </form>
    `;

    modal({
      kicker: 'Support Portal',
      title: isSupport ? 'Raise a Support Ticket' : 'Report System Issue',
      body: bodyHtml,
      foot: ''
    });

    const form = $('modalRaiseTicketForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submitModalTicketForm(form, isSupport ? 'Support request' : 'Issue report');
      });
    }
  }

  function submitModalTicketForm(form, label) {
    const formData = new FormData(form);
    const subject = formData.get('subject') || 'No Subject';
    const category = formData.get('issueType') || 'general';
    const description = formData.get('description') || '';
    const priority = formData.get('priority') || 'medium';
    
    const tickets = loadTickets();
    const newTicket = {
      id: `TK-${Math.floor(1000 + Math.random() * 9000)}`,
      subject: subject,
      category: category,
      priority: priority,
      status: 'Open',
      createdAt: new Date().toISOString(),
      messages: [
        { sender: 'student', name: st.profile.fullName || 'Koram Yashwanth Reddy', message: description, time: new Date().toISOString() }
      ]
    };
    
    tickets.unshift(newTicket);
    localStorage.setItem('sem_support_tickets', JSON.stringify(tickets));
    
    closeModal();
    toast(`${label} submitted`, 'Your request has been logged successfully. Track it under My Tickets.', 'success');
    setSupportTab('tickets');
  }

  function handleSidebarNavigation() {
    $$('.nav-link[data-section]').forEach((btn) => btn.addEventListener('click', () => setSection(btn.dataset.section)));
    $$('[data-section-jump]').forEach((btn) => btn.addEventListener('click', () => setSection(btn.dataset.sectionJump)));
  }
  function openDetail(type, code) {
    if (type === 'attempt') {
      const r = st.data.dash.attempts.find((x) => x.examCode === code);
      if (!r) return;
      modal({ kicker: 'Recent Attempt', title: r.examCode, body: `<div class="detail-grid"><div><span>Obtained Marks</span><strong>${r.obtainedMarks}</strong></div><div><span>Total Marks</span><strong>${r.totalMarks}</strong></div><div><span>Percentage</span><strong>${pct(r.percentage)}</strong></div><div><span>Badge</span><strong>${r.badge}</strong></div><div><span>Duration</span><strong>${r.duration}</strong></div><div><span>Status</span><strong>${r.status}</strong></div></div>`, foot: '<button class="btn ghost" data-close-modal type="button">Close</button>' });
      return;
    }
    if (type === 'result') {
      const r = st.data.results.find((x) => String(x.id ?? '') === String(code))
        || st.data.results.find((x) => String(x.attemptId ?? '') === String(code))
        || bestResultForExam(code);
      if (!r) return;
      const totalQuestions = toNumber(r.totalQuestions);
      const correctAnswers = toNumber(r.correctAnswers);
      const wrongAnswers = toNumber(r.wrongAnswers);
      const unansweredQuestions = toNumber(r.unansweredQuestions, Math.max(totalQuestions - correctAnswers - wrongAnswers, 0));
      const easyCorrect = toNumber(r.easyCorrect);
      const mediumCorrect = toNumber(r.mediumCorrect);
      const hardCorrect = toNumber(r.hardCorrect ?? r.difficultCorrect);
      const easyWrong = toNumber(r.easyWrong);
      const mediumWrong = toNumber(r.mediumWrong);
      const hardWrong = toNumber(r.hardWrong ?? r.difficultWrong);
      const totalAnswered = correctAnswers + wrongAnswers + unansweredQuestions;
      modal({
        kicker: 'RESULT DETAILS',
        title: `${r.examCode} - ${r.resultStatus}`,
        titleIcon: '',
        body: `
          <div class="exam-ready-modal-body">
            <!-- Upper Info Card -->
            <div class="exam-ready-info-card">
              <div class="info-card-header">
                <span class="exam-ready-code-tag">${escapeHtml(r.examCode)}</span>
                <span class="exam-ready-status-badge ${r.passed ? 'pass' : 'fail'}">${r.passed ? 'PASS' : 'FAIL'}</span>
              </div>
              <h4 class="info-card-title">${escapeHtml(r.resultStatus)}</h4>
              <p class="info-card-meta-text">Score ${r.score}/${r.totalQuestions} | Percentage ${pct(r.percentage)} | Submitted ${formatDate(r.submittedAt)}</p>
            </div>

            <!-- Two Columns -->
            <div class="result-columns-grid">
              <div class="result-column-card border-blue">
                <h5 class="result-column-title">Answer Breakdown</h5>
                <div class="result-card-inner-grid">
                  <div class="result-inner-tile">
                    <span class="tile-label">TOTAL QUESTIONS</span>
                    <strong class="tile-value">${totalQuestions}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">CORRECT ANSWERS</span>
                    <strong class="tile-value">${correctAnswers}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">WRONG ANSWERS</span>
                    <strong class="tile-value">${wrongAnswers}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">UNANSWERED</span>
                    <strong class="tile-value">${unansweredQuestions}</strong>
                  </div>
                </div>
              </div>

              <div class="result-column-card border-purple">
                <h5 class="result-column-title">Difficulty Split</h5>
                <div class="result-card-inner-grid grid-col-3">
                  <div class="result-inner-tile">
                    <span class="tile-label">EASY CORRECT</span>
                    <strong class="tile-value">${easyCorrect}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">MEDIUM CORRECT</span>
                    <strong class="tile-value">${mediumCorrect}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">HARD CORRECT</span>
                    <strong class="tile-value">${hardCorrect}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">EASY WRONG</span>
                    <strong class="tile-value">${easyWrong}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">MEDIUM WRONG</span>
                    <strong class="tile-value">${mediumWrong}</strong>
                  </div>
                  <div class="result-inner-tile">
                    <span class="tile-label">HARD WRONG</span>
                    <strong class="tile-value">${hardWrong}</strong>
                  </div>
                </div>
              </div>
            </div>

            <!-- Submission Summary Banner -->
            <div class="result-summary-banner-card">
              <strong>Submission Summary</strong>
              <p>${totalAnswered}/${totalQuestions} questions were answered, with ${correctAnswers} correct and ${wrongAnswers} incorrect responses.</p>
            </div>
          </div>
        `,
        foot: '<button class="btn-modal-ghost" data-close-modal type="button">Close</button>'
      });
      return;
    }
    if (type === 'leader') {
      const rows = leaderboardRowsForMode();
      const r = rows.find((x) => x.studentId === code) || st.data.leaderboard.global.find((x) => x.studentId === code) || st.data.leaderboard.exam.find((x) => x.studentId === code);
      if (!r) return;
      const info = leaderboardBadge(r.percentage);
      const performanceCopy = `${leaderboardDisplayName(r)} is currently ranked #${r.rank}.`;
      modal({
        kicker: 'LEADERBOARD STUDENT',
        title: `${leaderboardDisplayName(r)} (#${r.studentId})`,
        titleIcon: '',
        body: `
          <div class="exam-ready-modal-body">
            <div class="leaderboard-modal-main-card">
              <div class="leaderboard-modal-hero-row">
                <div class="leaderboard-modal-hero-left">
                  <div class="leaderboard-modal-kicker-row">
                    <span class="leaderboard-modal-kicker-icon svg-icon" data-icon="leaderboard"></span>
                    <span>LEADERBOARD &middot; STUDENT</span>
                  </div>
                  <h4 class="leaderboard-hero-title">${leaderboardDisplayName(r)} (#${r.studentId})</h4>
                  <p class="leaderboard-hero-desc">${performanceCopy}</p>
                </div>
                <div class="leaderboard-modal-illustration-wrap">
                  <svg viewBox="0 0 320 220" class="leaderboard-modal-graphic" role="img" aria-label="">
                    <defs>
                      <linearGradient id="lbTrophyGold" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#facc15"/>
                        <stop offset="100%" stop-color="#f59e0b"/>
                      </linearGradient>
                      <linearGradient id="lbTrophyBlue" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#4f6dfc"/>
                        <stop offset="100%" stop-color="#2563eb"/>
                      </linearGradient>
                    </defs>
                    <circle cx="160" cy="92" r="64" fill="rgba(59,130,246,0.08)"/>
                    <path d="M88 78c-2 0-4 2-4 4 0 22 14 43 35 51l3-9c-14-6-24-20-25-36h8c0-9-7-10-17-10zm144 0c10 0 17 1 17 10h8c-1 16-11 30-25 36l3 9c21-8 35-29 35-51 0-2-2-4-4-4-10 0-17 1-17 10h-17z" fill="#93c5fd" opacity="0.65"/>
                    <rect x="114" y="148" width="92" height="22" rx="5" fill="url(#lbTrophyBlue)"/>
                    <rect x="100" y="170" width="120" height="16" rx="4" fill="#4f46e5"/>
                    <rect x="126" y="146" width="68" height="10" rx="4" fill="#1e3a8a"/>
                    <path d="M134 74h52v30c0 12-10 22-22 22h-8c-12 0-22-10-22-22V74z" fill="url(#lbTrophyGold)"/>
                    <path d="M126 82h-14c-8 0-14 6-14 14s6 14 14 14h14" fill="none" stroke="#f59e0b" stroke-width="8" stroke-linecap="round"/>
                    <path d="M194 82h14c8 0 14 6 14 14s-6 14-14 14h-14" fill="none" stroke="#f59e0b" stroke-width="8" stroke-linecap="round"/>
                    <circle cx="160" cy="94" r="11" fill="#fff7ed"/>
                    <path d="M160 84l2.6 5.2 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.2-4.1 5.8-.8z" fill="#fbbf24"/>
                  </svg>
                </div>
              </div>
              
              <div class="leaderboard-modal-badge-container">
                <span class="leaderboard-center-badge badge-${leaderboardToneClass(info.tone)}">${info.label}</span>
              </div>
              
              <!-- 2x3 Grid -->
              <div class="leaderboard-stats-card-grid">
                <div class="lb-stat-tile">
                  <span class="svg-icon lb-stat-icon" data-icon="star"></span>
                  <div class="lb-stat-info">
                    <span class="lb-stat-label">RANK</span>
                    <strong class="lb-stat-val">#${r.rank}</strong>
                  </div>
                </div>
                <div class="lb-stat-tile">
                  <span class="svg-icon lb-stat-icon" data-icon="user-outline"></span>
                  <div class="lb-stat-info">
                    <span class="lb-stat-label">STUDENT</span>
                    <strong class="lb-stat-val">${leaderboardDisplayName(r)}</strong>
                  </div>
                </div>
                <div class="lb-stat-tile">
                  <span class="svg-icon lb-stat-icon" data-icon="dashboard"></span>
                  <div class="lb-stat-info">
                    <span class="lb-stat-label">STUDENT ID</span>
                    <strong class="lb-stat-val">ID: ${leaderboardDisplayId(r)}</strong>
                  </div>
                </div>
                <div class="lb-stat-tile">
                  <span class="svg-icon lb-stat-icon" data-icon="results"></span>
                  <div class="lb-stat-info">
                    <span class="lb-stat-label">SCORE</span>
                    <strong class="lb-stat-val">${fmtScore(r.score)}</strong>
                  </div>
                </div>
                <div class="lb-stat-tile">
                  <span class="svg-icon lb-stat-icon" data-icon="analytics"></span>
                  <div class="lb-stat-info">
                    <span class="lb-stat-label">PERCENTAGE</span>
                    <strong class="lb-stat-val">${pct(r.percentage)}</strong>
                  </div>
                </div>
                <div class="lb-stat-tile">
                  <span class="svg-icon lb-stat-icon" data-icon="leaderboard"></span>
                  <div class="lb-stat-info">
                    <span class="lb-stat-label">MODE</span>
                    <strong class="lb-stat-val">${st.leaderboard?.mode === 'exam' ? 'Exam Specific' : 'Global'}</strong>
                  </div>
                </div>
              </div>
              
              <!-- Bottom Banner -->
              <div class="leaderboard-bottom-banner">
                <div class="lb-banner-left">
                  <span class="svg-icon" data-icon="analytics"></span>
                  <span class="lb-banner-text"><strong>PERFORMANCE</strong> ${leaderboardDisplayName(r)} is currently ranked #${r.rank}.</span>
                </div>
                <span class="leaderboard-banner-badge badge-${leaderboardToneClass(info.tone)}">${info.label}</span>
              </div>
            </div>
          </div>
        `,
        foot: '<button class="btn-modal-ghost" data-close-modal type="button">Close</button>'
      });
      hydrateIcons(el.detailModalBody);
      return;
    }
    if (type === 'certificate') {
      const c = st.data.certs.find((x) => x.certificateId === code);
      if (!c) return;
      modal({
        kicker: 'Certificate Preview',
        title: `${c.certificateId} - ${c.examTitle}`,
        body: `
          <div class="certificate-preview-shell">
            <div class="certificate-preview-frame">
              ${certificatePreviewMarkup(c)}
            </div>
            <div class="result-modal-grid certificate-preview-grid">
              <div class="result-modal-panel">
                <h5>Student Info</h5>
                <div class="detail-grid certificate-preview-detail-grid">
                  <div class="detail-item metric-card"><span>Student Name</span><strong>${c.studentName}</strong></div>
                  <div class="detail-item metric-card"><span>College</span><strong>${c.collegeName}</strong></div>
                  <div class="detail-item metric-card"><span>Department</span><strong>${c.department}</strong></div>
                  <div class="detail-item metric-card"><span>Roll Number</span><strong>${c.rollNumber}</strong></div>
                </div>
              </div>
              <div class="result-modal-panel">
                <h5>Certificate Info</h5>
                <div class="detail-grid certificate-preview-detail-grid">
                  <div class="detail-item metric-card"><span>Score</span><strong>${fmtScore(c.score)}%</strong></div>
                  <div class="detail-item metric-card"><span>Grade</span><strong>${c.grade}</strong></div>
                  <div class="detail-item metric-card"><span>Issued Date</span><strong>${formatDate(c.issuedAt)}</strong></div>
                  <div class="detail-item metric-card"><span>Status</span><strong>${c.revoked ? 'REVOKED' : 'VERIFIED'}</strong></div>
                </div>
              </div>
            </div>
            <div class="result-modal-note">
              <strong>Verification Status</strong>
              <p>${c.revoked ? 'This certificate has been revoked and cannot be downloaded.' : 'This certificate is currently verified and available for download.'}</p>
            </div>
          </div>
        `,
        foot: `
          <button class="btn ghost" data-close-modal type="button">Close</button>
          <button class="btn primary" data-action="certificate-download" data-code="${c.certificateId}" type="button">Download</button>`
      });
    }
  }
  async function action(type, code, view = '') {
    if (type === 'exam-instructions') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      const instructions = (e.instructions || []).map((item) => `<li>${item}</li>`).join('');
      const resumeInfo = e.status === 'resume' ? `
        <div class="instruction-note">
          <strong>Resume session</strong>
          <p>Your in-progress attempt is saved and can continue from the last checkpoint.</p>
        </div>` : '';
      modal({
        kicker: 'Exam Instructions',
        title: `${e.examCode} - ${e.title}`,
        body: `
          <div class="instruction-hero">
            <div>
              <span class="code-badge">${e.examCode}</span>
              <h4>${e.subject}</h4>
              <p>Duration ${e.durationMinutes} min | Total Marks ${e.totalMarks} | Passing Marks ${e.passingMarks}</p>
            </div>
            <span class="status-badge ${statusClass[e.status] || 'closed'}">${statusLabel[e.status] || 'CLOSED'}</span>
          </div>
          <div class="instruction-layout">
            <div class="instruction-panel">
              <h5>Rules</h5>
              <ul class="instruction-list">${instructions}</ul>
            </div>
            <div class="instruction-panel">
              <h5>Exam Snapshot</h5>
              <div class="detail-grid">
                <div class="detail-item"><span>Attempts</span><strong>${e.maxAttempts}</strong></div>
                <div class="detail-item"><span>Negative Marks</span><strong>${e.negativeMarks}</strong></div>
                <div class="detail-item"><span>Easy</span><strong>${e.easyQuestionCount}</strong></div>
                <div class="detail-item"><span>Medium</span><strong>${e.mediumQuestionCount}</strong></div>
                <div class="detail-item"><span>Hard</span><strong>${e.difficultQuestionCount}</strong></div>
                <div class="detail-item"><span>Window</span><strong>${e.startTime}</strong></div>
              </div>
            </div>
          </div>
          ${resumeInfo}
        `,
        foot: '<button class="btn ghost" data-close-modal type="button">Close</button>'
      });
      return;
    }
    if (type === 'exam-detail') {
      const e = st.data.exams.find(x => x.examCode === code);
      if (!e) return;
      openExamDetailModal(e);
      return;
    }
    if (type === 'exam-access') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      if (!canEnterExamNow(e)) {
        toast('Exam not live yet', `You can enter ${e.examCode} at ${formatExamDateTime(e)}.`, 'warn');
        return;
      }
      openExamAccess(e);
      return;
    }
    if (type === 'exam-start') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      openExamVerification(e, 'start');
      toast('Verification started', 'Complete the secure pre-exam checks to continue.', 'info');
      return;
    }
    if (type === 'exam-reexam-ready') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      openReexamReadyModal(e);
      return;
    }
    if (type === 'exam-register') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      openExamVerification(e, 'register');
      toast('Registration verification started', 'Complete the secure checks to unlock this exam.', 'info');
      return;
    }
    if (type === 'exam-register-phase2') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      openExamVerification(e, 'register-phase2');
      toast('Phase 2 registration started', 'Additional verification required. Complete the secure checks.', 'warning');
      return;
    }
    if (type === 'exam-enter') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      if (!canEnterExamNow(e)) {
        toast('Exam not live yet', `You can enter ${e.examCode} at ${formatExamDateTime(e)}.`, 'warn');
        return;
      }
      if (!st.examAttemptIds[code]) {
        if (e.verificationRequired) {
          openExamVerification(e, 'start');
          toast('Verification required', 'Complete identity verification to enter the exam.', 'info');
        } else {
          startVerifiedExam(code).catch((error) => {
            console.error('Failed to prepare exam entry:', error);
            toast('Unable to enter exam', error?.message || 'Please try again.', 'warn');
          });
        }
        return;
      }
      openExamAccess(e);
      return;
    }
    if (type === 'exam-enter-confirm') {
      const e = st.data.exams.find((x) => x.examCode === code);
      if (!e) return;
      if (!canEnterExamNow(e)) {
        toast('Exam not live yet', `You can enter ${e.examCode} at ${formatExamDateTime(e)}.`, 'warn');
        return;
      }
      closeModal();
      const state = examRuntimeState(e);
      if (state.reexamEligible) {
        if (e.verificationRequired) {
          openExamVerification(e, 'start');
          toast('Verification required', 'Complete identity verification to start your re-exam.', 'info');
        } else {
          startVerifiedExam(code).catch((error) => {
            console.error('Failed to start re-exam:', error);
            toast('Start failed', error?.message || 'Please try again.', 'warn');
          });
        }
      } else {
        navigateToExamPage(code).catch((error) => {
          console.error('Failed to navigate to exam page:', error);
          toast('Navigation failed', error?.message || 'Please try again.', 'warn');
        });
      }
      return;
    }
    if (type === 'result-view') {
      openDetail('result', code);
      return;
    }
    if (type === 'certificate-preview') {
      openDetail('certificate', code);
      return;
    }
    if (type === 'certificate-download') {
      const c = st.data.certs.find(x => x.certificateId === code);
      if (!c) return;
      try {
        const response = await API.request(
          `/api/certificate/download/${encodeURIComponent(code)}`,
          {
            method: 'GET',
            headers: { Accept: 'application/pdf' },
            raw: true
          }
        );
        if (!response.ok) {
          const text = await response.text().catch(() => '');
          throw new Error(text || `Unable to download certificate PDF (${response.status})`);
        }

        const blob = await response.blob();
        if (!blob || !blob.size) {
          throw new Error('Empty certificate PDF received');
        }

        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = `${c.certificateId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        toast('Download started', `${code} has been downloaded as PDF.`, 'success');
      } catch (error) {
        toast('Download failed', error.message || 'Unable to download certificate PDF.', 'error');
      }
      return;
    }
    if (type === 'certificate-verify') {
      const c = st.data.certs.find((x) => x.certificateId === code);
      if (!c) return;
      if (!c.revoked) {
        toast('Certificate verified', `${code} is already verified.`, 'info');
      } else {
        c.revoked = false;
        c.qrCodeData = `${c.certificateId}|${c.examCode}|${c.grade}|Verified`;
        renderCertificateSummary();
        renderCertificates();
        toast('Certificate verified', `${code} has been restored locally.`, 'success');
      }
      return;
    }
    if (type === 'exam-schedule') {
      toast('Scheduled exam', `${code} is not live yet. Review the instructions and return at the start time.`, 'info');
    }
  }
  function runActionWithFeedback(btn) {
    if (!btn || isBusy(btn) || btn.disabled) return;
    const actionType = btn.dataset.action;
    if (!actionType) return;
    const code = btn.dataset.code || '';
    if (actionType === 'exam-detail' && btn.closest('.exam-card')) {
      Promise.resolve(action(actionType, code, btn.dataset.view || ''))
        .catch((error) => {
          console.error('Action failed:', error);
          toast('Action failed', error?.message || 'Please try again.', 'warn');
        });
      return;
    }
    const delay = actionType === 'certificate-download' ? 650 : actionType === 'exam-start' ? 520 : actionType === 'exam-instructions' ? 420 : 360;
    const text = actionLoadingText(actionType, code, btn);
    setButtonBusy(btn, text);
    setTimeout(() => {
      Promise.resolve(action(actionType, code, btn.dataset.view || ''))
        .catch((error) => {
          console.error('Action failed:', error);
          toast('Action failed', error?.message || 'Please try again.', 'warn');
        })
        .finally(() => {
          restoreButton(btn);
        });
    }, delay);
  }
  function runButtonFeedback(btn, text, fn, delay = 420) {
    if (!btn || isBusy(btn) || btn.disabled) return;
    setButtonBusy(btn, text);
    setTimeout(async () => {
      try {
        await Promise.resolve(fn?.());
      } catch (error) {
        console.error('Button action failed:', error);
        toast('Action failed', error?.message || 'Please try again.', 'warn');
      } finally {
        restoreButton(btn);
      }
    }, delay);
  }
  const PROFILE_FIELD_MAP = {
    fullName: 'fullName',
    email: 'email',
    phone: 'phone',
    collegeName: 'collegeName',
    department: 'department',
    year: 'year',
    rollNumber: 'rollNumber',
    section: 'section',
    gender: 'gender',
    dateOfBirth: 'dateOfBirth'
  };
  function fillProfileForm(formEl, profile = st.profile) {
    if (!formEl) return;
    Object.entries(PROFILE_FIELD_MAP).forEach(([fieldName, profileKey]) => {
      const input = formEl.querySelector(`[name="${fieldName}"]`);
      if (input) input.value = profile[profileKey] || '';
    });
  }
  function syncProfilePhotoPreview() {
    const photoSrc = (st.profile.profilePhoto && st.profile.profilePhoto.trim())
      ? st.profile.profilePhoto
      : avatar(st.profile.fullName);
    const draftSrc = (st.profileEditorPhotoDraft && st.profileEditorPhotoDraft.trim())
      ? st.profileEditorPhotoDraft
      : photoSrc;
    const title = st.profile.fullName || 'Student Profile';
    if (el.profilePhotoPreview) {
      el.profilePhotoPreview.src = photoSrc;
      el.profilePhotoPreview.alt = `${st.profile.fullName || 'Student'} photo`;
    }
    if (el.profileEditorPhotoPreview) {
      el.profileEditorPhotoPreview.src = draftSrc;
      el.profileEditorPhotoPreview.alt = `${st.profile.fullName || 'Student'} photo`;
    }
    if (el.profilePhotoName) el.profilePhotoName.textContent = title;
    if (el.profileEditorPhotoName) el.profileEditorPhotoName.textContent = 'Your Profile Photo';
  }
  function openProfileEditor() {
    st.profileEditorPhotoDraft = st.profile.profilePhoto || '';
    fillProfileForm(el.profileEditorForm);
    syncProfilePhotoPreview();
    el.profileEditorModal?.classList.remove('hidden');
    el.profileEditorModal?.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      el.profileEditorForm?.querySelector('input:not([readonly])')?.focus();
    }, 40);
    toast('Profile editor opened', 'Update your details in the popup form.', 'info');
  }
  function closeProfileEditor() {
    if (!el.profileEditorModal) return;
    st.profileEditorPhotoDraft = '';
    el.profileEditorModal.classList.add('hidden');
    el.profileEditorModal.setAttribute('aria-hidden', 'true');
  }
  async function saveProfile(formEl = el.profileEditorForm || el.profileForm) {
    const sourceForm = formEl || el.profileEditorForm || el.profileForm;
    if (!sourceForm) throw new Error('Profile form is not ready');
    const f = new FormData(sourceForm);
    const payload = {
      fullName: String(f.get('fullName') || '').trim(),
      email: String(f.get('email') || st.profile.email || '').trim(),
      phone: String(f.get('phone') || '').trim(),
      collegeName: String(f.get('collegeName') || '').trim(),
      department: String(f.get('department') || '').trim(),
      year: String(f.get('year') || '').trim(),
      rollNumber: String(f.get('rollNumber') || '').trim(),
      section: String(f.get('section') || '').trim(),
      gender: String(f.get('gender') || '').trim(),
      dateOfBirth: String(f.get('dateOfBirth') || '').trim(),
      profilePhoto: st.profileEditorPhotoDraft || st.profile.profilePhoto || ''
    };
    if (!payload.fullName || !payload.collegeName || !payload.department || !payload.rollNumber) {
      throw new Error('Full name, college, department, and ID are required');
    }

    let saved = null;
    try {
      saved = await apiRequest('/student/profile', { method: 'PUT', body: JSON.stringify(payload) });
    } catch (_) {
      saved = await apiRequest('/student/profile', { method: 'POST', body: JSON.stringify(payload) });
    }

    st.profile = {
      ...st.profile,
      fullName: saved?.fullName || payload.fullName,
      email: saved?.email || payload.email,
      phone: saved?.phone || payload.phone,
      collegeName: saved?.collegeName || payload.collegeName,
      department: saved?.department || payload.department,
      year: saved?.year || payload.year,
      rollNumber: saved?.rollNumber || payload.rollNumber,
      section: saved?.section || payload.section,
      gender: saved?.gender || payload.gender,
      dateOfBirth: saved?.dateOfBirth || payload.dateOfBirth,
      profilePhoto: saved?.profilePhoto || payload.profilePhoto || st.profile.profilePhoto || '',
      profileCompleted: Boolean(saved?.profileCompleted ?? st.profile.profileCompleted)
    };
    st.profileEditorPhotoDraft = '';
    applyProfile();
    closeProfileEditor();
    toast('Profile saved', 'Student profile has been synced to the server.', 'success');
  }
  function goLogout() { toast('Logging out', 'Returning to login gateway.', 'info'); setTimeout(() => { location.href = 'login.html'; }, 180); }
  function updateClock() {
    const d = new Date();
    el.liveClock.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  function wire() {
    el.toggle.addEventListener('click', toggleSidebar);
    document.getElementById('mobile-sidebar-toggle')?.addEventListener('click', toggleSidebar);
    el.logout.addEventListener('click', goLogout);
    el.profileLogout.addEventListener('click', goLogout);
    el.topSettingsBtn?.addEventListener('click', () => {
      setSection('settings');
    });
    $('settingsModalCloseBtn')?.addEventListener('click', closeSettingsModal);
    const settingsModal = $('settingsModal');
    settingsModal?.addEventListener('click', (e) => {
      if (e.target === settingsModal) closeSettingsModal();
    });
    $$('[data-settings-tab]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const tab = e.currentTarget.dataset.settingsTab;
        $$('[data-settings-tab]').forEach(b => b.classList.toggle('active', b.dataset.settingsTab === tab));
        $$('[data-settings-panel]').forEach(p => p.classList.toggle('active', p.dataset.settingsPanel === tab));
        const title = $('settingsTabTitle');
        if (title) title.textContent = e.currentTarget.querySelector('span:not(.svg-icon)').textContent;
      });
    });
    el.refreshDashboard?.addEventListener('click', (e) => {
      runButtonFeedback(e.currentTarget, 'Refreshing...', async () => {
        try {
          await hydrateFromBackend();
          renderCards();
          renderAnalyticsCards();
          renderAllTables();
          renderAnalyticsCharts();
          toast('Dashboard Refreshed', 'Dashboard stats and charts are up to date.', 'success');
        } catch (err) {
          console.error('Failed to refresh dashboard data:', err);
          toast('Refresh Failed', 'Could not fetch updated data.', 'danger');
        }
      }, 420);
    });

    const dpl = $('ddProfileLink');
    if (dpl) {
      dpl.addEventListener('click', () => {
        el.profileMenu.classList.remove('open');
        el.profileMenuBtn.setAttribute('aria-expanded', 'false');
        setSection('profile');
      });
    }

    const dsl = $('ddSettingsLink');
    if (dsl) {
      dsl.addEventListener('click', () => {
        el.profileMenu.classList.remove('open');
        el.profileMenuBtn.setAttribute('aria-expanded', 'false');
        setSection('settings');
      });
    }

    el.profileMenuBtn.addEventListener('click', () => {
      const open = el.profileMenu.classList.toggle('open');
      el.profileMenuBtn.setAttribute('aria-expanded', String(open));
    });
    el.notifBtn.addEventListener('click', () => {
      el.notifyDrop.classList.remove('open');
      setSection('notifications');
    });
    el.detailModalClose.addEventListener('click', closeModal);
    el.detailModal.addEventListener('click', (e) => { if (e.target === el.detailModal) closeModal(); });
    handleSidebarNavigation();
    if (el.notificationTypeFilter) {
      el.notificationTypeFilter.addEventListener('change', renderNotifications);
    }
    if (el.markAllReadBtn) {
      el.markAllReadBtn.addEventListener('click', () => {
        runButtonFeedback(el.markAllReadBtn, 'Marking read...', async () => {
          await markAllNotificationsRead();
          toast('Notifications updated', 'All notifications were marked as read.', 'success');
        }, 360);
      });
    }
    if (el.clearNotificationsBtn) {
      el.clearNotificationsBtn.addEventListener('click', () => {
        runButtonFeedback(el.clearNotificationsBtn, 'Clearing...', async () => {
          await clearNotifications();
          toast('Notifications cleared', 'The notification stream has been emptied.', 'info');
        }, 360);
      });
    }
    if (el.scheduleDateFilter) {
      el.scheduleDateFilter.addEventListener('change', renderSchedule);
    }
    if (el.btnTimelineMore) {
      el.btnTimelineMore.addEventListener('click', () => setSection('exams'));
    }
    $$('.support-tabs-grid .support-tab-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.supportTab;
        if (tab === 'contact') {
          openRaiseTicketModal('support');
        } else if (tab === 'report') {
          openRaiseTicketModal('issue');
        } else {
          setSupportTab(tab);
        }
      });
    });
    if (el.faqSearch) {
      el.faqSearch.addEventListener('input', () => renderHelpSupport());
    }
    if (el.btnSupportBannerAction) {
      el.btnSupportBannerAction.addEventListener('click', () => openRaiseTicketModal('support'));
    }
    $('dashboardActionBtn')?.addEventListener('click', (e) => runButtonFeedback(e.currentTarget, 'Opening analytics...', () => setSection('analytics'), 420));
    $('attemptsResetBtn').addEventListener('click', (e) => {
      runButtonFeedback(e.currentTarget, 'Resetting...', () => {
        syncSearchInputs('');
        localStorage.removeItem(K.q);
        updateTopPlaceholder();
        renderDashboardTable();
        toast('Filters reset', 'Recent attempts cleared from search.', 'info');
      }, 420);
    });
    el.topSearch.addEventListener('input', (e) => {
      syncSearchInputs(e.target.value);
      st.results.page = 1;
      st._certPage = 1;
      renderTopSearchResults();
      refresh();
    });
    el.topSearch.addEventListener('focus', renderTopSearchResults);
    el.topSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        selectTopSearchResult(0);
      }
      if (e.key === 'Escape') el.topSearchResults?.classList.add('hidden');
    });
    el.topSearchResults?.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('[data-search-index]');
      if (!btn) return;
      e.preventDefault();
      selectTopSearchResult(Number(btn.dataset.searchIndex || 0));
    });
    el.examFilter.addEventListener('change', renderExamCatalog);
    el.examSearch.addEventListener('input', renderExamCatalog);
    el.examTabs.forEach((btn) => btn.addEventListener('click', () => {
      el.examTabs.forEach((tab) => tab.classList.toggle('active', tab === btn));
      renderExamCatalog();
    }));
    el.myExamFilter.addEventListener('change', renderMyExams);
    el.myExamSearch.addEventListener('input', renderMyExams);
    el.myExamTabs.forEach((btn) => btn.addEventListener('click', () => {
      el.myExamTabs.forEach((tab) => tab.classList.toggle('active', tab === btn));
      renderMyExams();
    }));
    $('resultsFilter').addEventListener('change', () => { st.results.page = 1; renderResultsTable(); });
    $('resultsSearch').addEventListener('input', () => { st.results.page = 1; renderResultsTable(); });
    $('resultsFilterBtn')?.addEventListener('click', cycleResultsFilter);
    $('resultsResetBtn').addEventListener('click', (e) => {
      runButtonFeedback(e.currentTarget, 'Resetting...', () => {
        $('resultsFilter').value = 'all';
        syncSearchInputs('');
        st.results.page = 1;
        renderResultsTable();
        toast('Results reset', 'Result filters cleared.', 'info');
      }, 420);
    });
    $('resultsPagination')?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-results-page]');
      if (!btn || btn.classList.contains('disabled')) return;
      const nextPage = Number(btn.dataset.resultsPage || 1);
      if (!Number.isFinite(nextPage) || nextPage === st.results.page) return;
      st.results.page = nextPage;
      renderResultsTable();
    });
    $('certificatesFilter').addEventListener('change', () => { st._certPage = 1; renderCertificateSummary(); renderCertificates(); });
    $('certificatesSearch').addEventListener('input', () => { st._certPage = 1; renderCertificateSummary(); renderCertificates(); });
    $('certificatesResetBtn').addEventListener('click', (e) => {
      runButtonFeedback(e.currentTarget, 'Resetting...', () => {
        $('certificatesFilter').value = 'all';
        syncSearchInputs('');
        st._certPage = 1;
        renderCertificateSummary();
        renderCertificates();
        toast('Certificates reset', 'Certificate filters cleared.', 'info');
      }, 420);
    });
    el.leaderboardModeButtons.forEach((btn) => btn.addEventListener('click', async () => {
      st.leaderboard.mode = btn.dataset.leaderboardMode || 'global';
      if (st.leaderboard.mode === 'exam') {
        el.leaderboardExamFilter?.classList.remove('hidden');
        populateLeaderboardExamFilter();
      } else {
        el.leaderboardExamFilter?.classList.add('hidden');
      }
      await fetchLeaderboard();
    }));
    el.leaderboardExamFilter?.addEventListener('change', async (e) => {
      st.leaderboard.examCode = e.target.value;
      await fetchLeaderboard();
    });
    $('leaderboardSearch').addEventListener('input', renderLeaderboard);
    $('leaderboardSort').addEventListener('change', renderLeaderboard);
    el.analyticsTrendFilter?.addEventListener('change', (e) => {
      st.analytics.trendFilter = e.target.value || 'this-month';
      renderAnalyticsCharts();
    });
    el.analyticsPassFilter?.addEventListener('change', (e) => {
      st.analytics.passFilter = e.target.value || 'all-exams';
      renderAnalyticsCharts();
    });
    el.analyticsMixFilter?.addEventListener('change', (e) => {
      st.analytics.mixFilter = e.target.value || 'all-exams';
      renderAnalyticsCharts();
    });
    el.editProfileBtn?.addEventListener('click', (e) => runButtonFeedback(e.currentTarget, 'Opening editor...', () => openProfileEditor(), 360));
    el.profileEditorClose?.addEventListener('click', closeProfileEditor);
    el.profileEditorCancel?.addEventListener('click', closeProfileEditor);
    el.profileEditorModal?.addEventListener('click', (e) => {
      if (e.target === el.profileEditorModal) closeProfileEditor();
    });
    el.profileEditorSave?.addEventListener('click', (e) => runButtonFeedback(e.currentTarget, 'Saving profile...', () => saveProfile(el.profileEditorForm), 520));
    el.profileEditorForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      runButtonFeedback(el.profileEditorSave, 'Saving profile...', () => saveProfile(el.profileEditorForm), 520);
    });
    el.profileEditorPhotoUploadBtn?.addEventListener('click', () => el.profileEditorPhotoInput?.click());
    el.profileEditorPhotoInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        st.profileEditorPhotoDraft = String(reader.result || '');
        syncProfilePhotoPreview();
        fillProfileForm(el.profileEditorForm);
      };
      reader.readAsDataURL(file);
    });
    el.profileEditorPhotoRemoveBtn?.addEventListener('click', () => {
      st.profileEditorPhotoDraft = '';
      if (el.profileEditorPhotoInput) el.profileEditorPhotoInput.value = '';
      syncProfilePhotoPreview();
    });
    if (el.examVerificationClose) {
      el.examVerificationClose.addEventListener('click', closeExamVerification);
    }
    if (el.examVerificationModal) {
      el.examVerificationModal.addEventListener('click', (e) => {
        if (e.target === el.examVerificationModal) {
          closeExamVerification();
          return;
        }
        const nav = e.target.closest('[data-verification-nav]');
        if (nav) {
          const step = nav.dataset.verificationNav;
          if (step === 'close') {
            closeExamVerification();
            return;
          }
          if (step === 'back') {
            moveVerificationStep(st.examUi.step - 1);
            return;
          }
          if (step === 'next') {
            const mode = st.examUi.mode || 'start';
            const isPhase2 = mode === 'register-phase2';
            const cur = st.examUi.step;
            // Validation guards
            if (cur === 1 && !isStep1Valid()) return toast('Incomplete', 'Fill all fields and accept all consents to continue.', 'warn');
            if (cur === 2 && !isStep2Valid()) return toast('Photo required', 'Capture your photo before continuing.', 'warn');
            if (cur === 3 && !isStep3Valid()) return toast('Confirmation required', 'Check the confirmation box before registering.', 'warn');
            if (cur === 4 && isPhase2 && !isStep4Valid()) return toast('Code required', 'Enter a valid 6-digit Phase 2 verification code.', 'warn');
            if (cur === 5 && isPhase2 && !isStep5Valid()) return toast('Final confirmation required', 'Confirm the Phase 2 registration before submitting.', 'warn');
            // Step 3 = final step for register / start modes
            if (cur === 3 && !isPhase2) {
              const exam = getActiveVerificationExam();
              if (!exam) return;
              if (mode === 'start') {
                completeExamVerificationAndStart(exam.examCode).catch((error) => {
                  console.error('Failed to start verified exam:', error);
                  toast('Start failed', error?.message || 'Unable to start exam right now.', 'warn');
                });
              } else {
                completeExamRegistration(exam.examCode).catch((error) => {
                  console.error('Failed to complete exam registration:', error);
                  toast('Registration failed', error?.message || 'Unable to register exam right now.', 'warn');
                });
              }
              return;
            }
            // Step 5 = final step for phase2
            if (cur === 5 && isPhase2) {
              const exam = getActiveVerificationExam();
              if (!exam) return;
              completeExamRegistration(exam.examCode).catch((error) => {
                console.error('Failed to complete exam registration:', error);
                toast('Registration failed', error?.message || 'Unable to register exam right now.', 'warn');
              });
              return;
            }
            // Otherwise advance
            moveVerificationStep(cur + 1);
            return;
          }
        }
        const upload = e.target.closest('[data-verification-action]');
        if (upload) {
          const action = upload.dataset.verificationAction;
          if (action === 'upload') $('examImageUploadInput')?.click();
          if (action === 'capture') $('examImageCaptureInput')?.click();
          if (action === 'capture-photo') captureVerificationPhoto();
          if (action === 'retake-photo') retakeVerificationPhoto();
          if (action === 'send-phase2-email') {
            const exam = getActiveVerificationExam();
            if (!exam) {
              toast('Exam not found', 'Unable to find the active exam for phase 2 email.', 'warn');
              return;
            }
            sendPhase2VerificationEmail(exam.examCode, upload);
          }
        }
      });

      el.examVerificationModal.addEventListener('input', (e) => handleVerificationInput(e.target));
      el.examVerificationModal.addEventListener('change', (e) => handleVerificationInput(e.target));
    }
    $$('.toggle-row input[type="checkbox"]').forEach((i, idx) => i.addEventListener('change', () => { const map = ['emailAlerts', 'examReminders', 'compactDensity', 'highContrast']; st.settings[map[idx]] = i.checked; applySettings(); toast('Settings saved', 'Your preferences were updated.', 'success'); refresh(); }));
    el.themeButtons.forEach((b) => b.addEventListener('click', () => applyTheme(b.dataset.themeMode)));
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-action]');
      if (a) {
        e.preventDefault();
        if (a.dataset.action === 'exam-card-menu-toggle') {
          toggleExamCardMenu(a);
          return;
        }
        if (a.dataset.action === 'exam-detail' || a.dataset.action === 'exam-instructions') {
          closeExamCardMenus();
        }
        runActionWithFeedback(a);
        return;
      }
      const r = e.target.closest('[data-detail]');
      if (r) openDetail(r.dataset.detail, r.dataset.code);
      if (e.target.matches('[data-close-modal]')) closeModal();
      if (!el.profileDd.contains(e.target)) { el.profileMenu.classList.remove('open'); el.profileMenuBtn.setAttribute('aria-expanded', 'false'); }
      if (!el.notifBtn.contains(e.target) && !el.notifyDrop.contains(e.target)) el.notifyDrop.classList.remove('open');
      if (!e.target.closest('.top-search-shell')) el.topSearchResults?.classList.add('hidden');
      if (!e.target.closest('.exam-card-menu')) closeExamCardMenus();
      if (!el.sidebar.contains(e.target) && !el.toggle.contains(e.target) && isMobile()) closeSidebar();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); closeExamVerification(); closeProfileEditor(); closeExamCardMenus(); el.profileMenu.classList.remove('open'); el.notifyDrop.classList.remove('open'); closeSidebar(); } });
    window.addEventListener('resize', () => { if (isMobile()) el.sidebar.classList.remove('collapsed'); renderAnalyticsCharts(); renderExamCatalog(); renderMyExams(); renderNotifications(); renderSchedule(); renderProctoringStatus(); if (st.sec === 'leaderboard') renderLeaderboard(); updateSidebarToggle(); });
    themeQuery.addEventListener?.('change', () => { if (st.theme === 'system') applyTheme('system'); });
  }
  function updateTopPlaceholder() {
    const map = {
      dashboard: 'Search exams, results, certificates...',
      exams: 'Search exam catalog...',
      'my-exams': 'Search registered exams...',
      results: 'Search results by exam code...',
      certificates: 'Search certificates...',
      leaderboard: 'Search student name...',
      analytics: 'Search metrics...',
      profile: 'Search profile fields...',
      settings: 'Search settings...',
      notifications: 'Search notifications...',
      schedule: 'Search schedules...',
      proctoring: 'Search proctoring status...',
      'help-support': 'Search support topics...'
    };
    el.topSearch.placeholder = map[st.sec] || map.dashboard;
    syncSearchInputs(st.q);
    renderTopSearchResults();
  }
  async function init() {
    bind();
    hydrateIcons();
    const startupUrl = new URL(window.location.href);
    const startupSection = normalizeSectionName(startupUrl.searchParams.get('section') || (startupUrl.hash || '').replace(/^#/, ''));
    if (startupSection) {
      st.sec = startupSection;
      localStorage.setItem(K.sec, startupSection);
    }
    try {
      await hydrateFromBackend();
    } catch (error) {
      console.warn('Student backend bootstrap failed. Falling back to local data.', error);
    }
    await refreshNotifications(true);
    connectNotificationStream();
    if (el.detailModalClose) el.detailModalClose.innerHTML = '<span aria-hidden="true">×</span>';
    updateTopPlaceholder();
    applyTheme(st.theme);
    applyProfile();
    applySettings();
    hydrateExamSchedule();
    $$('input', el.profileForm).forEach(i => i.setAttribute('readonly', 'readonly'));
    setLoadingState();
    renderExamCatalog();
    renderMyExams();
    wire();
    setSection(st.sec);
    updateSidebarToggle();
    updateClock();
    renderNotifications();
    renderSchedule();
    renderProctoringStatus();
    renderHelpSupport();
    setInterval(updateClock, 1000);
    setTimeout(() => { booting = false; document.getElementById('loaderOverlay')?.classList.add('hidden'); setTimeout(() => document.getElementById('loaderOverlay')?.remove(), 600); renderCards(); renderAnalyticsCards(); renderAllTables(); renderAnalyticsCharts(); toast('Student UI ready', 'Enterprise dashboard shell has loaded.', 'success'); refresh(); document.getElementById('loaderOverlay')?.classList.remove('active'); }, 450);
  }
  document.addEventListener('DOMContentLoaded', () => { init().catch((error) => console.error('Student UI init failed:', error)); });
  window.studentUI = { renderCards, renderChart: renderAnalyticsCharts, renderTable: renderAllTables, renderLeaderboard };
})();
