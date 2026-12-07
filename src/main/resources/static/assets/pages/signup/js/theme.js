const Theme = (() => {
  const buttons = document.querySelectorAll('.theme-btn');
  const root = document.documentElement;

  function setTheme(theme) {
    root.setAttribute('data-theme', 'light');
    buttons.forEach(btn => btn.classList.toggle('active', btn.dataset.theme === 'light'));
    localStorage.setItem('sem-theme', 'light');
  }

  function init() {
    setTheme('light');
    buttons.forEach(btn => {
      btn.style.display = 'none';
    });
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', Theme.init);
