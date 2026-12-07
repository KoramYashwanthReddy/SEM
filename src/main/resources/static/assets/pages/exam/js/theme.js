// theme.js - Handle Theme Switching

const themes = ['light', 'dark', 'system'];
let currentThemeIndex = 0; // start with light

const getSystemTheme = () => 'light';

function initTheme() {
  currentThemeIndex = 0;
  applyTheme();

  const themeToggleUrl = document.getElementById('theme-toggle');
  if (themeToggleUrl) {
    themeToggleUrl.style.display = 'none'; // hide the toggle
  }
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', 'light');
  localStorage.setItem('exam-theme', 'light');
}

function toggleTheme() {
  // disabled
}

// Simple Toast system scoped here for utility
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerText = message;
  
  container.appendChild(toast);
  
  // animate in
  setTimeout(() => toast.classList.add('active'), 10);
  
  // hide and remove
  setTimeout(() => {
    toast.classList.remove('active');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Watch system theme change
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (themes[currentThemeIndex] === 'system') {
    applyTheme();
  }
});

// Initialize early
initTheme();
